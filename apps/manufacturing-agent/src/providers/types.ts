import type {
  AgentProvider,
  AgentReportableErrorCode,
  CredentialProfile,
  ManufacturingArtifactRefDto,
  ManufacturingCustodyType,
  ManufacturingVerificationStepDto,
  ProvisioningSpecificationDto,
  VerificationLadderStatus,
} from '@aura/contracts';
import type { AgentConfig } from '../config.js';
import type { ExecFileFn } from '../exec/safe-exec.js';

export interface ProviderExecutionContext {
  config: AgentConfig;
  specification: ProvisioningSpecificationDto;
  jobDir: string;
  targetId: string;
  connectionLabel: string;
  execFile: ExecFileFn;
  env: Record<string, string | undefined>;
}

export interface ProviderSuccessResult {
  provider: AgentProvider;
  hardwareIdentity: {
    macAddress: string | null;
    efuseId: string | null;
  };
  manufacturing: {
    credentialProfile: CredentialProfile;
    toolVersion?: string | null;
    vendorId?: number | null;
    productId?: number | null;
    deviceType?: number | null;
    manufacturingPartitionLabel?: string | null;
    credentialReference?: string | null;
    commissioningDataReference?: string | null;
    artifactReference?: string | null;
    attestation?: { kind: 'development' | 'none'; reference: string } | null;
    custody: ManufacturingCustodyType;
    verification: {
      status: VerificationLadderStatus;
      method: string;
      detail?: string;
      steps: ManufacturingVerificationStepDto[];
    };
    toolchain?: Record<string, unknown> | null;
    target: {
      agentId: string;
      targetId: string;
      connectionType: string;
      connectionLabel: string;
    };
    artifacts: ManufacturingArtifactRefDto[];
    preWriteIdentity?: { macAddress: string | null; efuseId: string | null } | null;
    postWriteIdentity?: { macAddress: string | null; efuseId: string | null } | null;
  };
  summary: Record<string, unknown>;
}

export class ProviderFailureError extends Error {
  public readonly errorCode: AgentReportableErrorCode;
  public readonly diagnostics?: string;
  public readonly manufacturing?: Partial<ProviderSuccessResult['manufacturing']> & {
    credentialProfile: CredentialProfile;
  };

  constructor(
    errorCode: AgentReportableErrorCode,
    message: string,
    options?: {
      diagnostics?: string;
      manufacturing?: Partial<ProviderSuccessResult['manufacturing']> & {
        credentialProfile: CredentialProfile;
      };
    },
  ) {
    super(message);
    this.name = 'ProviderFailureError';
    this.errorCode = errorCode;
    this.diagnostics = options?.diagnostics;
    this.manufacturing = options?.manufacturing;
  }
}

export interface ProvisioningProvider {
  readonly id: AgentProvider;
  readonly connectionType: string;
  run(ctx: ProviderExecutionContext): Promise<ProviderSuccessResult>;
}
