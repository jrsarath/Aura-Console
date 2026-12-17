import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, lt, or, sql } from 'drizzle-orm';
import { DatabaseService, type AuraTransaction } from '@/infrastructure/database/database.service';
import type { PaginationCursor } from '@/infrastructure/database/helpers';
import { users, type NewUserRow, type PublicUserRow, type UserRow } from './users.schema';

const USER_PUBLIC_COLUMNS = {
  id: users.id,
  email: users.email,
  name: users.name,
  role: users.role,
  status: users.status,
  lastLoginAt: users.lastLoginAt,
  passwordChangedAt: users.passwordChangedAt,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt,
};

@Injectable()
export class UsersRepository {
  constructor(private readonly database: DatabaseService) {}

  async findById(id: string): Promise<PublicUserRow | null> {
    const rows = await this.database.db
      .select(USER_PUBLIC_COLUMNS)
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async findWithAuthById(id: string): Promise<UserRow | null> {
    const rows = await this.database.db.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] ?? null;
  }

  async findWithAuthByEmail(email: string): Promise<UserRow | null> {
    const normalized = email.trim().toLowerCase();
    const rows = await this.database.db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${normalized}`)
      .limit(1);
    return rows[0] ?? null;
  }

  async list(limit: number, cursor?: PaginationCursor): Promise<PublicUserRow[]> {
    const conditions = [];
    if (cursor) {
      const cond = or(
        lt(users.createdAt, cursor.createdAt),
        and(eq(users.createdAt, cursor.createdAt), lt(users.id, cursor.id)),
      );
      if (cond) conditions.push(cond);
    }

    return this.database.db
      .select(USER_PUBLIC_COLUMNS)
      .from(users)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(users.createdAt), desc(users.id))
      .limit(limit);
  }

  async create(row: NewUserRow): Promise<PublicUserRow> {
    const [created] = await this.database.db.insert(users).values(row).returning(USER_PUBLIC_COLUMNS);
    return created!;
  }

  async countActiveAdmins(tx?: AuraTransaction): Promise<number> {
    const executor = tx ?? this.database.db;
    const [row] = await executor
      .select({ activeAdmins: count() })
      .from(users)
      .where(and(eq(users.role, 'admin'), eq(users.status, 'active')));
    return row?.activeAdmins ?? 0;
  }

  async updateById(
    id: string,
    patch: Partial<typeof users.$inferInsert>,
    tx?: AuraTransaction,
  ): Promise<PublicUserRow> {
    const executor = tx ?? this.database.db;
    const [row] = await executor
      .update(users)
      .set(patch)
      .where(eq(users.id, id))
      .returning(USER_PUBLIC_COLUMNS);
    return row!;
  }
}
