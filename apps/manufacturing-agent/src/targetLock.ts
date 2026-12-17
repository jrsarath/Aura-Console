import { createHash } from 'node:crypto';
import path from 'node:path';

/**
 * Local TargetLock (Spec §7.1 invariant #4):
 * - Derives targetId = sha256("${agentId}\0${basename}").slice(0, 16) (never full /dev/... path).
 * - Fails fast with TARGET_BUSY — no silent queueing or auto-timeout.
 * - Ownership-checked release inside finally blocks.
 */
export function deriveTargetId(agentId: string, connectionPathOrLabel: string): {
  targetId: string;
  connectionLabel: string;
} {
  const connectionLabel = path.basename(connectionPathOrLabel.trim() || 'mock-target');
  const targetId = createHash('sha256')
    .update(`${agentId}\0${connectionLabel}`)
    .digest('hex')
    .slice(0, 16);
  return { targetId, connectionLabel };
}

export class TargetBusyError extends Error {
  public readonly code = 'TARGET_BUSY' as const;

  constructor(targetId: string) {
    super(`TARGET_BUSY: target "${targetId}" is already locked by an active job`);
    this.name = 'TargetBusyError';
  }
}

export class TargetLock {
  private readonly owners = new Map<string, string>();

  acquire(targetId: string, ownerJobId: string): void {
    const existing = this.owners.get(targetId);
    if (existing !== undefined) {
      throw new TargetBusyError(targetId);
    }
    this.owners.set(targetId, ownerJobId);
  }

  release(targetId: string, ownerJobId: string): void {
    if (this.owners.get(targetId) === ownerJobId) {
      this.owners.delete(targetId);
    }
  }

  isLocked(targetId: string): boolean {
    return this.owners.has(targetId);
  }
}
