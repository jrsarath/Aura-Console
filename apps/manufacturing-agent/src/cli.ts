#!/usr/bin/env node
import os from 'node:os';
import path from 'node:path';
import { AGENT_PROVIDERS } from '@aura/contracts';
import { loadAgentConfig } from './config.js';
import { JobRunner } from './jobRunner.js';
import { runPreflight } from './preflight.js';
import { cleanupOldJobDirectoriesDetailed } from './storage/jobDir.js';
import { probeToolchain } from './toolchain/probe.js';

export interface CliResult {
  exitCode: number;
  output: string;
}

const HELP_TEXT = `Aura Manufacturing Agent (Execution Plane — Spec §7)

Usage:
  aura-manufacturing-agent [options]

Modes:
  (default)           Daemon mode: poll control plane for waiting provisioning jobs
  --once              Claim and execute at most one waiting job, then exit 0
  --job=<id>          Claim and execute a specific job ID, then exit 0
  --dry-run           Validate job specification without claiming or touching hardware (requires --job=<id>)
  --toolchain         Probe local hardware tools without touching a board (exit 0 iff supported)
  --preflight         Run non-destructive bench readiness check
  --cleanup           Dry-run cleanup of expired bench artifacts (pass --apply and optional --days=N)
  --list-providers    List supported execution plane providers
  --help              Show this help text
`;

function parseFlagValue(argv: readonly string[], prefix: string): string | undefined {
  const hit = argv.find((arg) => arg.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : undefined;
}

export async function runCli(
  argv: readonly string[],
  env: Record<string, string | undefined> = process.env,
): Promise<CliResult> {
  if (argv.includes('--help') || argv.includes('-h')) {
    return { exitCode: 0, output: HELP_TEXT };
  }

  if (argv.includes('--list-providers')) {
    return {
      exitCode: 0,
      output: AGENT_PROVIDERS.join('\n'),
    };
  }

  if (argv.includes('--toolchain')) {
    const result = await probeToolchain();
    return {
      exitCode: result.supported ? 0 : 1,
      output: JSON.stringify(result, null, 2),
    };
  }

  if (argv.includes('--preflight')) {
    const result = await runPreflight(env);
    return {
      exitCode: result.ok ? 0 : 1,
      output: JSON.stringify(result, null, 2),
    };
  }

  if (argv.includes('--cleanup')) {
    const apply = argv.includes('--apply');
    const daysRaw = parseFlagValue(argv, '--days=');
    const retentionDays = daysRaw
      ? Number.parseInt(daysRaw, 10)
      : Number.parseInt(env.MANUFACTURING_ARTIFACT_RETENTION_DAYS ?? '90', 10);
    const activeSet = new Set(
      (env.AURA_AGENT_ACTIVE_JOB_IDS ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    );
    const artifactRoot = path.join(os.homedir(), '.aura-manufacturing-agent', 'artifacts');
    const summary = await cleanupOldJobDirectoriesDetailed(artifactRoot, {
      retentionDays: Number.isFinite(retentionDays) ? retentionDays : 90,
      apply,
      activeJobIds: activeSet,
    });
    return {
      exitCode: 0,
      output: JSON.stringify(summary, null, 2),
    };
  }

  let config;
  try {
    config = loadAgentConfig(env);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { exitCode: 1, output: message };
  }

  const runner = new JobRunner({ config, env });
  const jobId = parseFlagValue(argv, '--job=');

  if (argv.includes('--dry-run')) {
    if (!jobId) {
      return { exitCode: 1, output: 'CONFIGURATION_INVALID: --dry-run requires --job=<id>' };
    }
    try {
      const outcome = await runner.runDryRun(jobId);
      return {
        exitCode: outcome.status === 'dry_run' ? 0 : 1,
        output: JSON.stringify(outcome, null, 2),
      };
    } catch (error) {
      return {
        exitCode: 1,
        output: error instanceof Error ? error.message : String(error),
      };
    }
  }

  if (argv.includes('--once') || jobId) {
    try {
      const outcome = await runner.runOnce(jobId);
      return {
        exitCode: outcome.status === 'failed' ? 1 : 0,
        output: JSON.stringify(outcome, null, 2),
      };
    } catch (error) {
      return {
        exitCode: 1,
        output: error instanceof Error ? error.message : String(error),
      };
    }
  }

  // Daemon mode with graceful SIGINT / SIGTERM shutdown
  let stopping = false;
  const onSignal = () => {
    stopping = true;
  };
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);

  try {
    while (!stopping) {
      try {
        const outcome = await runner.runOnce();
        if (outcome.executed) {
          process.stdout.write(`${JSON.stringify(outcome)}\n`);
          continue;
        }
      } catch (err) {
        process.stderr.write(
          `${JSON.stringify({ level: 'error', message: err instanceof Error ? err.message : String(err) })}\n`,
        );
      }

      if (!stopping) {
        await new Promise((resolve) => setTimeout(resolve, config.pollIntervalMs));
      }
    }
    return { exitCode: 0, output: 'Manufacturing agent stopped gracefully' };
  } finally {
    process.off('SIGINT', onSignal);
    process.off('SIGTERM', onSignal);
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  (process.argv[1].endsWith('/cli.js') || process.argv[1].endsWith('/cli.ts'));

if (isDirectExecution) {
  runCli(process.argv.slice(2))
    .then((result) => {
      if (result.output) {
        const stream = result.exitCode === 0 ? process.stdout : process.stderr;
        stream.write(`${result.output}\n`);
      }
      process.exitCode = result.exitCode;
    })
    .catch((err) => {
      process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
      process.exitCode = 1;
    });
}
