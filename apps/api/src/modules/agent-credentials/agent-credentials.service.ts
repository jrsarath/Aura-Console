import { createHash, randomBytes } from 'node:crypto';
import {
  PAGINATION_DEFAULT_LIMIT,
  PAGINATION_MAX_LIMIT,
  type AgentCredentialDto,
  type AgentCredentialPolicyDto,
  type AgentCredentialStatus,
  type CreateAgentCredentialResponse,
  type PaginatedResponse,
} from '@aura/contracts';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ApiException } from '@/common/errors/api-exception';
import { generateUuidV7 } from '@/common/utils/id';
import { APP_CONFIG, type AppConfig } from '@/config/env.schema';
import { decodeCursor, encodeCursor } from '@/infrastructure/database/helpers';
import { AuditService } from '@/modules/audit/audit.service';
import { deriveEffectiveAgentStatus, mapAgentCredentialRowToDto } from './agent-credentials.mapper';
import { AgentCredentialsRepository } from './agent-credentials.repository';

const LAST_SEEN_THROTTLE_MS = 60_000;

function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function generateAgentToken(): string {
  return `aura_agt_${randomBytes(32).toString('base64url')}`;
}

export interface AuthenticatedAgent {
  credentialId: string;
  agentId: string;
  name: string;
}

@Injectable()
export class AgentCredentialsService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly agentCredentialsRepository: AgentCredentialsRepository,
    private readonly auditService: AuditService,
  ) {}

  getPolicy(): AgentCredentialPolicyDto {
    return {
      defaultTtlDays: this.config.agentCredentialPolicy.ttlDays,
      maxTtlDays: this.config.agentCredentialPolicy.maxTtlDays,
      allowNoExpiry: this.config.agentCredentialPolicy.allowNoExpiry,
    };
  }

  private resolveExpiry(expiresInDays?: number): { expiresAt: Date | null; capped: boolean } {
    const policy = this.config.agentCredentialPolicy;
    if (expiresInDays === 0) {
      if (!policy.allowNoExpiry) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'VALIDATION_FAILED',
          'Non-expiring agent credentials are forbidden by policy (AGENT_CREDENTIAL_ALLOW_NO_EXPIRY=false)',
        );
      }
      return { expiresAt: null, capped: false };
    }

    const requested = expiresInDays ?? policy.ttlDays;
    const capped = requested > policy.maxTtlDays;
    const effectiveDays = capped ? policy.maxTtlDays : requested;
    return {
      expiresAt: new Date(Date.now() + effectiveDays * 86_400_000),
      capped,
    };
  }

  async findById(id: string): Promise<AgentCredentialDto | null> {
    const row = await this.agentCredentialsRepository.findById(id);
    return row ? mapAgentCredentialRowToDto(row) : null;
  }

  async list(params: {
    status?: AgentCredentialStatus;
    limit?: number;
    cursor?: string;
  }): Promise<PaginatedResponse<AgentCredentialDto>> {
    const limit = Math.min(Math.max(params.limit ?? PAGINATION_DEFAULT_LIMIT, 1), PAGINATION_MAX_LIMIT);
    const cursor = params.cursor ? decodeCursor(params.cursor) : undefined;
    if (params.cursor && !cursor) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Invalid pagination cursor');
    }

    const rows = await this.agentCredentialsRepository.list(
      { status: params.status, cursor: cursor ?? undefined },
      limit + 1,
    );
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];

    return {
      items: pageRows.map((row) => mapAgentCredentialRowToDto(row)),
      nextCursor: hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  async create(
    input: { agentId: string; name: string; expiresInDays?: number },
    actorEmail: string | null,
  ): Promise<CreateAgentCredentialResponse> {
    const { expiresAt, capped } = this.resolveExpiry(input.expiresInDays);
    const token = generateAgentToken();
    const now = new Date();

    const created = await this.agentCredentialsRepository.create({
      id: generateUuidV7(),
      agentId: input.agentId.trim(),
      name: input.name.trim(),
      tokenHash: sha256Hex(token),
      status: 'active',
      expiresAt,
      createdByEmail: actorEmail,
      createdAt: now,
      updatedAt: now,
    });

    const dto = mapAgentCredentialRowToDto(created, now);
    await this.auditService.record({
      action: 'agentCredential.create',
      result: 'success',
      targetType: 'agent_credential',
      targetId: dto.id,
      metadata: { agentId: dto.agentId, expiresAt: dto.expiresAt, capped },
    });

    return { credential: dto, token, ...(capped ? { capped: true } : {}) };
  }

  async rotate(
    idOrAgentId: string,
    expiresInDays?: number,
    byAgentId = false,
  ): Promise<CreateAgentCredentialResponse> {
    const existing = byAgentId
      ? await this.agentCredentialsRepository.findByAgentId(idOrAgentId)
      : await this.agentCredentialsRepository.findById(idOrAgentId);
    if (!existing) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Agent credential not found');
    }
    if (existing.status === 'revoked') {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INVALID_TRANSITION',
        'Cannot rotate a revoked agent credential',
      );
    }

    const { expiresAt, capped } = this.resolveExpiry(expiresInDays);
    const token = generateAgentToken();
    const now = new Date();

    const updated = await this.agentCredentialsRepository.updateById(existing.id, {
      tokenHash: sha256Hex(token),
      expiresAt,
      lastRotatedAt: now,
      updatedAt: now,
    });

    const dto = mapAgentCredentialRowToDto(updated, now);
    await this.auditService.record({
      action: 'agentCredential.rotate',
      result: 'success',
      targetType: 'agent_credential',
      targetId: dto.id,
      metadata: { agentId: dto.agentId, expiresAt: dto.expiresAt, capped },
    });

    return { credential: dto, token, ...(capped ? { capped: true } : {}) };
  }

  async revoke(idOrAgentId: string, actorEmail: string | null, byAgentId = false): Promise<AgentCredentialDto> {
    const existing = byAgentId
      ? await this.agentCredentialsRepository.findByAgentId(idOrAgentId)
      : await this.agentCredentialsRepository.findById(idOrAgentId);
    if (!existing) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Agent credential not found');
    }
    if (existing.status === 'revoked') {
      return mapAgentCredentialRowToDto(existing);
    }

    const now = new Date();
    const updated = await this.agentCredentialsRepository.updateById(existing.id, {
      status: 'revoked',
      revokedAt: now,
      revokedByEmail: actorEmail,
      updatedAt: now,
    });

    const dto = mapAgentCredentialRowToDto(updated, now);
    await this.auditService.record({
      action: 'agentCredential.revoke',
      result: 'success',
      targetType: 'agent_credential',
      targetId: dto.id,
      metadata: { agentId: dto.agentId },
    });
    return dto;
  }

  /**
   * Resolves a bearer token for /api/agent/** (Spec §3.3).
   * Returns null for unknown, revoked, or expired tokens so middleware returns uniform 401.
   */
  async authenticateBearer(rawToken: string): Promise<AuthenticatedAgent | null> {
    if (!rawToken || rawToken.length < 16) return null;

    const row = await this.agentCredentialsRepository.findByTokenHash(sha256Hex(rawToken));
    if (!row) return null;

    const now = new Date();
    if (deriveEffectiveAgentStatus(row, now) !== 'active') {
      return null;
    }

    if (!row.lastSeenAt || now.getTime() - row.lastSeenAt.getTime() >= LAST_SEEN_THROTTLE_MS) {
      void this.agentCredentialsRepository
        .updateById(row.id, { lastSeenAt: now, updatedAt: now })
        .catch(() => undefined);
    }

    return {
      credentialId: row.id,
      agentId: row.agentId,
      name: row.name,
    };
  }
}
