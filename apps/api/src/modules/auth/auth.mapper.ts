import type { SessionInfoDto } from '@aura/contracts';
import type { SessionRow } from './auth.schema';

export function mapSessionRowToDto(row: SessionRow, currentSessionId: string): SessionInfoDto {
  return {
    id: row.id,
    expiresAt: row.expiresAt.toISOString(),
    absoluteExpiresAt: row.absoluteExpiresAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
    ip: row.ip,
    userAgent: row.userAgent,
    createdAt: row.createdAt.toISOString(),
    current: row.id === currentSessionId,
  };
}
