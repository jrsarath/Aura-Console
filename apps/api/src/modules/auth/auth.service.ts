import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { capabilitiesForRole, type SessionInfoDto, type UserRole } from '@aura/contracts';
import { Inject, Injectable } from '@nestjs/common';
import type { AuthenticatedOperator } from '@/common/auth/rbac';
import { generateUuidV7 } from '@/common/utils/id';
import { APP_CONFIG, type AppConfig } from '@/config/env.schema';
import { mapSessionRowToDto } from './auth.mapper';
import { AuthRepository } from './auth.repository';

const SLIDE_THROTTLE_MS = 60_000;

function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export interface CreatedSession {
  id: string;
  token: string;
  csrfToken: string;
  expiresAt: Date;
  absoluteExpiresAt: Date;
}

export interface ResolvedSession {
  operator: AuthenticatedOperator;
  csrfTokenHash: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly authRepository: AuthRepository,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async createSession(params: { userId: string; ip: string; userAgent: string }): Promise<CreatedSession> {
    const now = new Date();
    const id = generateUuidV7();
    const token = randomBytes(32).toString('base64url');
    const csrfToken = randomBytes(32).toString('base64url');

    const absoluteExpiresAt = new Date(now.getTime() + this.config.sessionAbsoluteTtlHours * 3_600_000);
    const idleExpiry = new Date(now.getTime() + this.config.sessionTtlMinutes * 60_000);
    const expiresAt = idleExpiry < absoluteExpiresAt ? idleExpiry : absoluteExpiresAt;

    await this.authRepository.create({
      id,
      tokenHash: sha256Hex(token),
      csrfTokenHash: sha256Hex(csrfToken),
      userId: params.userId,
      expiresAt,
      absoluteExpiresAt,
      lastSeenAt: now,
      ip: params.ip,
      userAgent: params.userAgent.slice(0, 512),
      createdAt: now,
      updatedAt: now,
    });

    return { id, token, csrfToken, expiresAt, absoluteExpiresAt };
  }

  async resolveSession(rawToken: string): Promise<ResolvedSession | null> {
    if (!rawToken || rawToken.length < 16) return null;

    const row = await this.authRepository.findByTokenHash(sha256Hex(rawToken));
    const now = new Date();
    if (!row || row.revokedAt !== null || row.status !== 'active') return null;
    if (row.expiresAt <= now || row.absoluteExpiresAt <= now) return null;

    let effectiveExpiresAt = row.expiresAt;
    if (now.getTime() - row.lastSeenAt.getTime() >= SLIDE_THROTTLE_MS) {
      const candidate = new Date(now.getTime() + this.config.sessionTtlMinutes * 60_000);
      effectiveExpiresAt = candidate < row.absoluteExpiresAt ? candidate : row.absoluteExpiresAt;
      await this.authRepository.slideExpiry(row.sessionId, effectiveExpiresAt, now);
    }

    const role = row.role as UserRole;
    return {
      csrfTokenHash: row.csrfTokenHash,
      operator: {
        userId: row.userId,
        email: row.email,
        name: row.name,
        role,
        capabilities: capabilitiesForRole(role),
        sessionId: row.sessionId,
        sessionExpiresAt: effectiveExpiresAt,
        sessionAbsoluteExpiresAt: row.absoluteExpiresAt,
      },
    };
  }

  verifyCsrf(sessionCsrfHash: string, headerToken: string | undefined): boolean {
    if (!headerToken) return false;
    const expected = Buffer.from(sessionCsrfHash, 'hex');
    const actual = Buffer.from(sha256Hex(headerToken), 'hex');
    if (expected.length !== actual.length) return false;
    return timingSafeEqual(expected, actual);
  }

  async revokeSession(sessionId: string): Promise<void> {
    await this.authRepository.revokeById(sessionId);
  }

  async revokeOwnedSession(userId: string, sessionId: string): Promise<boolean> {
    return this.authRepository.revokeOwned(userId, sessionId);
  }

  async listActiveSessions(userId: string, currentSessionId: string): Promise<SessionInfoDto[]> {
    const rows = await this.authRepository.listActiveForUser(userId, new Date());
    return rows.map((row) => mapSessionRowToDto(row, currentSessionId));
  }
}
