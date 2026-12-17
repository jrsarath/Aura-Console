import os from 'node:os';
import path from 'node:path';
import type { AgentProvider, AgentReportableErrorCode, ProvisioningJobDto } from '@aura/contracts';
import { AgentApiClient } from './api-client.js';
import type { AgentConfig } from './config.js';
import { defaultExecFile, type ExecFileFn } from './exec/safe-exec.js';
import { createProviderRegistry } from './providers/registry.js';
import { ProviderFailureError, type ProvisioningProvider } from './providers/types.js';
import { validateJobSpecification } from './spec-validator.js';
import { cleanupOldJobDirectories, createJobDirectory } from './storage/job-dir.js';
import { deriveTargetId, TargetBusyError, TargetLock } from './target-lock.js';

export interface JobRunnerOptions {
  config: AgentConfig;
  client?: AgentApiClient;
  targetLock?: TargetLock;
  execFile?: ExecFileFn;
  artifactBaseDir?: string;
  providers?: Record<AgentProvider, ProvisioningProvider>;
  env?: Record<string, string | undefined>;
}

export interface JobRunOutcome {
  executed: boolean;
  jobId?: string;
  status?: 'succeeded' | 'failed' | 'dry_run';
  errorCode?: string;
  message?: string;
  job?: ProvisioningJobDto;
}

export class JobRunner {
  private readonly config: AgentConfig;
  private readonly client: AgentApiClient;
  private readonly targetLock: TargetLock;
  private readonly execFile: ExecFileFn;
  private readonly artifactBaseDir: string;
  private readonly providers: Record<AgentProvider, ProvisioningProvider>;
  private readonly env: Record<string, string | undefined>;

  constructor(options: JobRunnerOptions) {
    this.config = options.config;
    this.client = options.client ?? new AgentApiClient(options.config.apiUrl, options.config.agentToken);
    this.targetLock = options.targetLock ?? new TargetLock();
    this.execFile = options.execFile ?? defaultExecFile;
    this.artifactBaseDir =
      options.artifactBaseDir ??
      path.join(os.homedir(), '.aura-manufacturing-agent', 'artifacts');
    this.providers = options.providers ?? createProviderRegistry();
    this.env = options.env ?? process.env;
  }

  /** ★19 Non-destructive dry-run: fetches read-only plan and validates specification firewall. */
  async runDryRun(jobId: string): Promise<JobRunOutcome> {
    const plan = await this.client.getPlan(jobId);
    validateJobSpecification(plan.specification);
    const providerId = (plan.specification.profile.provisioningProvider ??
      this.config.provider) as AgentProvider;
    const credProfile = plan.specification.profile.espMatter?.credentialProfile ?? 'development';
    if (providerId === 'esp-matter' && credProfile === 'production') {
      return {
        executed: false,
        jobId: plan.job.id,
        status: 'failed',
        errorCode: 'CONFIGURATION_INVALID',
        message: 'Dry-run detected production credentialProfile which is not yet supported on bench',
      };
    }
    return {
      executed: true,
      jobId: plan.job.id,
      status: 'dry_run',
      message: `Dry-run validated job ${plan.job.id} for device ${plan.specification.publicDeviceId} (provider=${providerId})`,
      job: plan.job,
    };
  }

  async runOnce(explicitJobId?: string): Promise<JobRunOutcome> {
    await cleanupOldJobDirectories(this.artifactBaseDir, this.config.artifactRetentionDays).catch(
      () => 0,
    );

    const claimed = explicitJobId
      ? await this.client.claimById(explicitJobId)
      : await this.client.claimNext(this.config.provider);

    if (!claimed) {
      return { executed: false, message: 'No waiting provisioning jobs available' };
    }

    const { job, specification } = claimed;
    const provider = this.providers[this.config.provider];
    const { targetId, connectionLabel } = deriveTargetId(
      this.config.agentId,
      this.config.serialPort ?? `${this.config.provider}-target`,
    );

    try {
      validateJobSpecification(specification);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid provisioning specification';
      await this.client.reportFailure(job.id, {
        errorCode: 'CONFIGURATION_INVALID',
        message,
        provider: provider.id,
      });
      return {
        executed: true,
        jobId: job.id,
        status: 'failed',
        errorCode: 'CONFIGURATION_INVALID',
        message,
      };
    }

    let lockAcquired = false;
    try {
      this.targetLock.acquire(targetId, job.id);
      lockAcquired = true;

      await this.client.start(job.id);
      const jobDir = await createJobDirectory(this.artifactBaseDir, job.id);

      const result = await provider.run({
        config: this.config,
        specification,
        jobDir,
        targetId,
        connectionLabel,
        execFile: this.execFile,
        env: this.env,
      });

      await this.client.reportResult(job.id, {
        provider: result.provider,
        hardwareIdentity: result.hardwareIdentity,
        manufacturing: result.manufacturing,
        summary: result.summary,
      });

      return {
        executed: true,
        jobId: job.id,
        status: 'succeeded',
        message: `Provisioned ${specification.publicDeviceId} via ${result.provider}`,
        job,
      };
    } catch (err) {
      let errorCode: AgentReportableErrorCode = 'PROVISIONING_TOOL_FAILED';
      const message = err instanceof Error ? err.message : 'Provisioning failed';
      let diagnostics: string | undefined;
      let manufacturing: Record<string, unknown> | undefined;

      if (err instanceof TargetBusyError) {
        errorCode = 'TARGET_BUSY';
      } else if (err instanceof ProviderFailureError) {
        errorCode = err.errorCode;
        diagnostics = err.diagnostics;
        manufacturing = err.manufacturing as Record<string, unknown> | undefined;
      }

      await this.client.reportFailure(job.id, {
        errorCode,
        message,
        ...(diagnostics ? { diagnostics } : {}),
        provider: provider.id,
        ...(manufacturing ? { manufacturing } : {}),
      });

      return {
        executed: true,
        jobId: job.id,
        status: 'failed',
        errorCode,
        message,
      };
    } finally {
      if (lockAcquired) {
        this.targetLock.release(targetId, job.id);
      }
    }
  }
}
