import {
  FAIL_CLOSED_AUDIT_ACTIONS,
  PAGINATION_DEFAULT_LIMIT,
  PAGINATION_MAX_LIMIT,
  type AuditAction,
  type AuditActorType,
  type AuditLogDto,
  type AuditResult,
  type PaginatedResponse,
} from '@aura/contracts';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { Logger } from 'pino';
import { ApiException } from '@/common/errors/api-exception';
import { getRequestContext } from '@/common/http/request-context';
import { generateUuidV7 } from '@/common/utils/id';
import type { AuraTransaction } from '@/infrastructure/database/database.service';
import { decodeCursor, encodeCursor } from '@/infrastructure/database/helpers';
import { APP_LOGGER } from '@/infrastructure/logger/logger';
import { mapAuditLogRowToDto } from './audit.mapper';
import { AuditRepository } from './audit.repository';
import { sanitizeAuditMetadata } from './audit.utils';

export interface RecordAuditInput {
  action: AuditAction;
  result: AuditResult;
  actorUserId?: string | null;
  actorEmail?: string | null;
  actorType?: AuditActorType;
  targetType?: string | null;
  targetId?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface RecordAuditOptions {
  tx?: AuraTransaction;
  failClosed?: boolean;
}

export interface AuditListQuery {
  actor?: string;
  action?: string;
  result?: AuditResult;
  targetType?: string;
  targetId?: string;
  from?: Date;
  to?: Date;
  limit?: number;
  cursor?: string;
}

@Injectable()
export class AuditService {
  constructor(
    private readonly auditRepository: AuditRepository,
    @Inject(APP_LOGGER) private readonly logger: Logger,
  ) {}

  async record(input: RecordAuditInput, options: RecordAuditOptions = {}): Promise<void> {
    const ctx = getRequestContext();
    const failClosed = options.failClosed ?? FAIL_CLOSED_AUDIT_ACTIONS.has(input.action);

    try {
      await this.auditRepository.create(
        {
          id: generateUuidV7(),
          actorUserId: input.actorUserId !== undefined ? input.actorUserId : (ctx?.actor?.id ?? null),
          actorEmail: input.actorEmail !== undefined ? input.actorEmail : (ctx?.actor?.email ?? null),
          actorType: input.actorType ?? ctx?.actor?.type ?? 'system',
          action: input.action,
          result: input.result,
          targetType: input.targetType ?? null,
          targetId: input.targetId ?? null,
          ip: ctx?.ip ?? null,
          userAgent: ctx?.userAgent ?? null,
          requestId: ctx?.requestId ?? null,
          metadata: sanitizeAuditMetadata(input.metadata),
          createdAt: new Date(),
        },
        options.tx,
      );
    } catch (err) {
      this.logger.error({ err, action: input.action, failClosed }, 'audit.write_failed');
      if (failClosed) {
        throw new ApiException(
          HttpStatus.SERVICE_UNAVAILABLE,
          'AUDIT_UNAVAILABLE',
          'Operation aborted because mandatory audit logging failed',
        );
      }
    }
  }

  async list(query: AuditListQuery): Promise<PaginatedResponse<AuditLogDto>> {
    const limit = Math.min(Math.max(query.limit ?? PAGINATION_DEFAULT_LIMIT, 1), PAGINATION_MAX_LIMIT);
    const cursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    if (query.cursor && !cursor) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Invalid pagination cursor');
    }

    const rows = await this.auditRepository.list(
      {
        actor: query.actor,
        action: query.action,
        result: query.result,
        targetType: query.targetType,
        targetId: query.targetId,
        from: query.from,
        to: query.to,
        cursor: cursor ?? undefined,
      },
      limit + 1,
    );

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];

    return {
      items: pageRows.map(mapAuditLogRowToDto),
      nextCursor: hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  async exportRows(query: Omit<AuditListQuery, 'limit' | 'cursor'>, maxRows = 100_000): Promise<AuditLogDto[]> {
    const rows = await this.auditRepository.list(query, maxRows);
    return rows.map(mapAuditLogRowToDto);
  }
}
