import { describe, expect, it } from 'vitest';
import { runCli } from './cli.js';
import { loadAgentConfig } from './config.js';
import { validateJobSpecification } from './spec-validator.js';
import { deriveTargetId, TargetBusyError, TargetLock } from './target-lock.js';

describe('@aura/manufacturing-agent safety invariants (Spec §7)', () => {
  it('derives basename-only targetId and fails fast with TARGET_BUSY', () => {
    const first = deriveTargetId('bench-01', '/dev/cu.usbserial-0001');
    const second = deriveTargetId('bench-01', '/dev/tty/cu.usbserial-0001');

    expect(first.connectionLabel).toBe('cu.usbserial-0001');
    expect(first.targetId).toBe(second.targetId);
    expect(first.targetId).toHaveLength(16);

    const lock = new TargetLock();
    lock.acquire(first.targetId, 'job-1');
    expect(() => lock.acquire(first.targetId, 'job-2')).toThrow(TargetBusyError);

    // Non-owner cannot release lock
    lock.release(first.targetId, 'job-2');
    expect(lock.isLocked(first.targetId)).toBe(true);

    // Owner releases cleanly
    lock.release(first.targetId, 'job-1');
    expect(lock.isLocked(first.targetId)).toBe(false);
  });

  it('rejects forbidden specification keys on the agent side', () => {
    expect(() => validateJobSpecification({ jobId: 'j1', shell: '/bin/sh' })).toThrow(/CONFIGURATION_INVALID/);
    expect(() => validateJobSpecification({ jobId: 'j1', providerId: 'mock' })).not.toThrow();
  });

  it('requires explicit AURA_AGENT_PROVIDER with no default', () => {
    expect(() =>
      loadAgentConfig({
        AURA_API_URL: 'http://localhost:3010',
        AURA_AGENT_ID: 'bench-01',
        AURA_AGENT_TOKEN: 'test-token',
      }),
    ).toThrow(/AURA_AGENT_PROVIDER/);
  });

  it('handles --help and --list-providers with exit 0 and fails closed on --toolchain', async () => {
    expect((await runCli(['--help'])).exitCode).toBe(0);
    const providers = await runCli(['--list-providers']);
    expect(providers.exitCode).toBe(0);
    expect(providers.output).toContain('esp-matter');
    expect((await runCli(['--toolchain'])).exitCode).toBe(1);
  });
});
