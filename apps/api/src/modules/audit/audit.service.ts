import { Types } from 'mongoose';
import { Request } from 'express';
import AuditLogModel, { AuditAction, AuditResult } from '@modules/audit/audit-log.model';
import { AuthenticatedRequest } from '@common/interfaces/auth.interface';
import { logger } from '@utils/logger';
import { escapeRegex, Paged, parseDateRange, parsePagination, toPage } from '@utils/pagination';
import { getClientIp, getRequestId, getUserAgent } from '@utils/request.util';
import { HttpException } from '@common/exceptions/http.exception';

/**
 * Writes and reads the operator audit trail.
 *
 * Writes default to fail-open — an audit outage should not take the dashboard down — but callers
 * performing high-consequence actions (signing firmware) pass `{ failClosed: true }` so the action
 * is refused rather than performed without a record.
 */

export interface AuditActor {
  id?: string | Types.ObjectId | null;
  email?: string | null;
}

export interface AuditEntry {
  action: AuditAction;
  result?: AuditResult;
  actor?: AuditActor | null;
  targetType?: string | null;
  targetId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
  metadata?: Record<string, unknown>;
}

export interface AuditListQuery {
  page?: unknown;
  pageSize?: unknown;
  actor?: unknown;
  action?: unknown;
  result?: unknown;
  from?: unknown;
  to?: unknown;
}

const SENSITIVE_KEY = /pass|secret|token|cookie|authorization|api[-_]?key|credential|session|private[-_]?key|hash/i;
const MAX_DEPTH = 3;
const MAX_KEYS = 50;
const MAX_ARRAY_ITEMS = 50;
const MAX_STRING_LENGTH = 512;

const truncate = (value: string): string => (value.length > MAX_STRING_LENGTH ? `${value.slice(0, MAX_STRING_LENGTH)}…` : value);

const sanitizeValue = (value: unknown, depth: number): unknown => {
  if (value === null || value === undefined) return null;

  if (typeof value === 'string') return truncate(value);
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();

  if (depth >= MAX_DEPTH) return '[truncated]';

  if (Array.isArray(value)) {
    return value.slice(0, MAX_ARRAY_ITEMS).map(item => sanitizeValue(item, depth + 1));
  }

  if (typeof value === 'object') {
    const source = value as Record<string, unknown>;
    const output: Record<string, unknown> = {};

    for (const key of Object.keys(source).slice(0, MAX_KEYS)) {
      if (SENSITIVE_KEY.test(key)) continue;
      output[key] = sanitizeValue(source[key], depth + 1);
    }

    return output;
  }

  return null;
};

/**
 * Strips anything credential-shaped and bounds size/depth before metadata reaches the database or
 * the UI. Defence in depth: callers should not pass secrets in the first place.
 */
export const sanitizeMetadata = (metadata: Record<string, unknown> | undefined | null): Record<string, unknown> => {
  if (!metadata || typeof metadata !== 'object') return {};

  const sanitized = sanitizeValue(metadata, 0);
  return sanitized && typeof sanitized === 'object' && !Array.isArray(sanitized) ? (sanitized as Record<string, unknown>) : {};
};

const toObjectId = (value: string | Types.ObjectId | null | undefined): Types.ObjectId | null => {
  if (!value) return null;
  if (value instanceof Types.ObjectId) return value;
  return Types.ObjectId.isValid(value) ? new Types.ObjectId(value) : null;
};

export interface SerializedAuditLog {
  id: string;
  action: AuditAction;
  result: AuditResult;
  actorEmail: string | null;
  actorUserId: string | null;
  targetType: string | null;
  targetId: string | null;
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

const serializeAuditLog = (document: Record<string, any>): SerializedAuditLog => ({
  id: String(document._id),
  action: document.action as AuditAction,
  result: document.result as AuditResult,
  actorEmail: (document.actorEmail as string) ?? null,
  actorUserId: document.actorUserId ? String(document.actorUserId) : null,
  targetType: (document.targetType as string) ?? null,
  targetId: (document.targetId as string) ?? null,
  ip: (document.ip as string) ?? null,
  userAgent: (document.userAgent as string) ?? null,
  requestId: (document.requestId as string) ?? null,
  metadata: (document.metadata as Record<string, unknown>) ?? {},
  createdAt: document.createdAt instanceof Date ? document.createdAt.toISOString() : String(document.createdAt),
});

export default class AuditService {
  /** Records one audit row. Returns whether the write succeeded. */
  public async record(entry: AuditEntry, options: { failClosed?: boolean } = {}): Promise<boolean> {
    try {
      await AuditLogModel.create({
        actorUserId: toObjectId(entry.actor?.id),
        actorEmail: entry.actor?.email || null,
        action: entry.action,
        result: entry.result ?? 'success',
        targetType: entry.targetType || null,
        targetId: entry.targetId || null,
        ip: entry.ip || null,
        userAgent: entry.userAgent || null,
        requestId: entry.requestId || null,
        metadata: sanitizeMetadata(entry.metadata),
      });

      return true;
    } catch (error) {
      logger.error(`Failed to write audit log for action ${entry.action}: ${error}`);

      if (options.failClosed) {
        throw new HttpException(500, 'Unable to record the action in the audit log');
      }

      return false;
    }
  }

  /**
   * Request-derived audit context. Uses the authenticated actor when present, so a controller only
   * has to supply the action and target.
   */
  public context(req: Request, actor?: AuditActor | null): Omit<AuditEntry, 'action'> {
    const authenticated = (req as AuthenticatedRequest).auth?.user;

    return {
      actor: actor ?? (authenticated ? { id: authenticated.id, email: authenticated.email } : null),
      ip: getClientIp(req),
      userAgent: getUserAgent(req),
      requestId: getRequestId(req),
    };
  }

  public async list(query: AuditListQuery = {}): Promise<Paged<SerializedAuditLog>> {
    const pagination = parsePagination(query as { page?: unknown; pageSize?: unknown });
    const filter: Record<string, unknown> = {};

    if (typeof query.actor === 'string' && query.actor.trim().length > 0) {
      filter.actorEmail = { $regex: escapeRegex(query.actor.trim()), $options: 'i' };
    }

    if (typeof query.action === 'string' && query.action.trim().length > 0) {
      filter.action = query.action.trim();
    }

    if (query.result === 'success' || query.result === 'failure') {
      filter.result = query.result;
    }

    const createdAt = parseDateRange(query.from, query.to);
    if (createdAt) filter.createdAt = createdAt;

    const [documents, total] = await Promise.all([
      AuditLogModel.find(filter).sort({ createdAt: -1 }).skip(pagination.skip).limit(pagination.pageSize).lean(),
      AuditLogModel.countDocuments(filter),
    ]);

    return toPage(documents.map(serializeAuditLog), total, pagination);
  }
}
