import { execFile as nodeExecFile } from 'node:child_process';
import type { AgentReportableErrorCode } from '@aura/contracts';

const MAX_OUTPUT_CHARS = 2000;

export interface SafeExecResult {
  stdout: string;
  stderr: string;
}

export interface SafeExecOptions {
  timeoutMs?: number;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
}

export type ExecFileFn = (
  file: string,
  args: readonly string[],
  options: SafeExecOptions,
) => Promise<SafeExecResult>;

export class SafeExecError extends Error {
  public readonly code: AgentReportableErrorCode;
  public readonly diagnostics: string;

  constructor(code: AgentReportableErrorCode, message: string, diagnostics = '') {
    super(message);
    this.name = 'SafeExecError';
    this.code = code;
    this.diagnostics = diagnostics;
  }
}

export function sanitizeOutput(raw: string): string {
  const redacted = raw
    .replace(/(passcode|pin|discriminator|verifier|token|secret|key)\s*[:=]\s*\S+/gi, '$1=[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]');
  if (redacted.length <= MAX_OUTPUT_CHARS) {
    return redacted;
  }
  return `${redacted.slice(0, MAX_OUTPUT_CHARS)}...[truncated]`;
}

/**
 * Safe subprocess invocation using ONLY `execFile` (never `exec` or shell).
 */
export const defaultExecFile: ExecFileFn = (file, args, options) => {
  return new Promise<SafeExecResult>((resolve, reject) => {
    nodeExecFile(
      file,
      [...args],
      {
        timeout: options.timeoutMs ?? 120_000,
        cwd: options.cwd,
        env: options.env,
        maxBuffer: 4 * 1024 * 1024,
        windowsHide: true,
      },
      (err, stdout, stderr) => {
        const cleanStdout = sanitizeOutput(String(stdout ?? ''));
        const cleanStderr = sanitizeOutput(String(stderr ?? ''));
        if (!err) {
          resolve({ stdout: cleanStdout, stderr: cleanStderr });
          return;
        }
        const e = err as NodeJS.ErrnoException & { killed?: boolean; signal?: string };
        if (e.code === 'ENOENT') {
          reject(
            new SafeExecError(
              'TOOL_NOT_FOUND',
              `Required hardware tool "${file}" was not found on PATH`,
              cleanStderr,
            ),
          );
          return;
        }
        if (e.killed || e.signal === 'SIGTERM' || e.signal === 'SIGKILL') {
          reject(
            new SafeExecError(
              'TIMEOUT',
              `Hardware tool "${file}" timed out after ${options.timeoutMs ?? 120_000}ms`,
              cleanStderr || cleanStdout,
            ),
          );
          return;
        }
        reject(
          new SafeExecError(
            'TOOL_INVOCATION_FAILED',
            `Hardware tool "${file}" exited with an error`,
            cleanStderr || cleanStdout || err.message,
          ),
        );
      },
    );
  });
};
