import { Injectable } from '@nestjs/common';
import { and, desc, eq, gt, isNull, ne } from 'drizzle-orm';
import { DatabaseService, type AuraTransaction } from '@/infrastructure/database/database.service';
import { users } from '@/modules/users/users.schema';
import { sessions, type NewSessionRow, type SessionRow } from './auth.schema';

export interface SessionWithUserRow {
  sessionId: string;
  csrfTokenHash: string;
  expiresAt: Date;
  absoluteExpiresAt: Date;
  lastSeenAt: Date;
  revokedAt: Date | null;
  userId: string;
  email: string;
  name: string;
  role: string;
  status: string;
}

@Injectable()
export class AuthRepository {
  constructor(private readonly database: DatabaseService) {}

  async create(row: NewSessionRow): Promise<void> {
    await this.database.db.insert(sessions).values(row);
  }

  async findByTokenHash(tokenHash: string): Promise<SessionWithUserRow | null> {
    const rows = await this.database.db
      .select({
        sessionId: sessions.id,
        csrfTokenHash: sessions.csrfTokenHash,
        expiresAt: sessions.expiresAt,
        absoluteExpiresAt: sessions.absoluteExpiresAt,
        lastSeenAt: sessions.lastSeenAt,
        revokedAt: sessions.revokedAt,
        userId: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        status: users.status,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(eq(sessions.tokenHash, tokenHash))
      .limit(1);

    return rows[0] ?? null;
  }

  async slideExpiry(sessionId: string, expiresAt: Date, now: Date): Promise<void> {
    await this.database.db
      .update(sessions)
      .set({ expiresAt, lastSeenAt: now, updatedAt: now })
      .where(eq(sessions.id, sessionId));
  }

  async revokeById(sessionId: string): Promise<void> {
    const now = new Date();
    await this.database.db
      .update(sessions)
      .set({ revokedAt: now, updatedAt: now })
      .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)));
  }

  async revokeOwned(userId: string, sessionId: string): Promise<boolean> {
    const now = new Date();
    const updated = await this.database.db
      .update(sessions)
      .set({ revokedAt: now, updatedAt: now })
      .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id });
    return updated.length > 0;
  }

  async revokeAllForUser(userId: string, exceptSessionId?: string, tx?: AuraTransaction): Promise<void> {
    const now = new Date();
    const executor = tx ?? this.database.db;
    const conditions = [eq(sessions.userId, userId), isNull(sessions.revokedAt)];
    if (exceptSessionId) {
      conditions.push(ne(sessions.id, exceptSessionId));
    }
    await executor
      .update(sessions)
      .set({ revokedAt: now, updatedAt: now })
      .where(and(...conditions));
  }

  async listActiveForUser(userId: string, now: Date): Promise<SessionRow[]> {
    return this.database.db
      .select()
      .from(sessions)
      .where(
        and(
          eq(sessions.userId, userId),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, now),
          gt(sessions.absoluteExpiresAt, now),
        ),
      )
      .orderBy(desc(sessions.lastSeenAt));
  }
}
