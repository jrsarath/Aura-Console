import type { AuditAction, AuditActorType, AuditLogDto, AuditResult } from '@aura/contracts';
import type { AuditLogRow } from './audit.schema';

export function mapAuditLogRowToDto(row: AuditLogRow): AuditLogDto {
  return {
    id: row.id,
    actorUserId: row.actorUserId,
    actorEmail: row.actorEmail,
    actorType: row.actorType as AuditActorType,
    action: row.action as AuditAction,
    result: row.result as AuditResult,
    targetType: row.targetType,
    targetId: row.targetId,
    ip: row.ip,
    userAgent: row.userAgent,
    requestId: row.requestId,
    metadata: row.metadata,
    createdAt: row.createdAt.toISOString(),
  };
}
