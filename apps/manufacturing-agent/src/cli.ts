#!/usr/bin/env node
import { AGENT_PROVIDERS } from '@aura/contracts';
import { loadAgentConfig } from './config.js';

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
  --toolchain         Probe local hardware tools without touching a board (exit 0 iff supported)
  --preflight         Run non-destructive 10-point bench readiness check
  --list-providers    List supported execution plane providers
  --help              Show this help text
`;

export function runCli(argv: readonly string[], env: Record<string, string | undefined> = process.env): CliResult {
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
    return {
      exitCode: 1,
      output: 'Toolchain probe not yet wired (clean-room scaffold). Fails closed with exit code 1.',
    };
  }

  if (argv.includes('--preflight')) {
    return {
      exitCode: 1,
      output: 'Preflight check not yet wired (clean-room scaffold). Fails closed with exit code 1.',
    };
  }

  try {
    const config = loadAgentConfig(env);
    return {
      exitCode: 1,
      output: `Agent "${config.agentId}" (${config.provider}) validated configuration for ${config.apiUrl}, but job execution loop is scheduled for Phase 4.`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { exitCode: 1, output: message };
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  (process.argv[1].endsWith('/cli.js') || process.argv[1].endsWith('/cli.ts'));

if (isDirectExecution) {
  const result = runCli(process.argv.slice(2));
  if (result.output) {
    const stream = result.exitCode === 0 ? process.stdout : process.stderr;
    stream.write(`${result.output}\n`);
  }
  process.exitCode = result.exitCode;
}
