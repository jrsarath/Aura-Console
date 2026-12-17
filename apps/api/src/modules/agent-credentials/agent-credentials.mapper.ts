import type {
  AgentCredentialDto,
  AgentCredentialEffectiveStatus,
  AgentCredentialStatus,
} from '@aura/contracts';
import type { AgentCredentialRow } from './agent-credentials.schema';

export function deriveEffectiveAgentStatus(
  row: Pick<AgentCredentialRow, 'status' | 'expiresAt'>,
  now = new Date(),
): AgentCredentialEffectiveStatus {
  if (row.status === 'revoked') return 'revoked';
  if (row.expiresAt !== null && row.expiresAt <= now) return 'expired';
  return 'active';
}

export function mapAgentCredentialRowToDto(row: AgentCredentialRow, now = new Date()): AgentCredentialDto {
  return {
    id: row.id,
    agentId: row.agentId,
    name: row.name,
    status: row.status as AgentCredentialStatus,
    effectiveStatus: deriveEffectiveAgentStatus(row, now),
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    lastSeenAt: row.lastSeenAt ? row.lastSeenAt.toISOString() : null,
    lastRotatedAt: row.lastRotatedAt ? row.lastRotatedAt.toISOString() : null,
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
    revokedByEmail: row.revokedByEmail,
    createdByEmail: row.createdByEmail,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
