import type { ProductStatus } from '@aura/contracts';
import { Injectable } from '@nestjs/common';
import { and, desc, eq, lt, or, type SQL } from 'drizzle-orm';
import { DatabaseService } from '@/infrastructure/database/database.service';
import type { PaginationCursor } from '@/infrastructure/database/helpers';
import { products, type NewProductRow, type ProductRow } from './products.schema';

@Injectable()
export class ProductsRepository {
  constructor(private readonly database: DatabaseService) {}

  async findById(id: string): Promise<ProductRow | null> {
    const rows = await this.database.db.select().from(products).where(eq(products.id, id)).limit(1);
    return rows[0] ?? null;
  }

  async list(filter: { status?: ProductStatus; cursor?: PaginationCursor }, limit: number): Promise<ProductRow[]> {
    const conditions: SQL[] = [];
    if (filter.status) {
      conditions.push(eq(products.status, filter.status));
    }
    if (filter.cursor) {
      const cond = or(
        lt(products.createdAt, filter.cursor.createdAt),
        and(eq(products.createdAt, filter.cursor.createdAt), lt(products.id, filter.cursor.id)),
      );
      if (cond) conditions.push(cond);
    }

    return this.database.db
      .select()
      .from(products)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(products.createdAt), desc(products.id))
      .limit(limit);
  }

  async create(row: NewProductRow): Promise<ProductRow> {
    const [created] = await this.database.db.insert(products).values(row).returning();
    return created!;
  }

  async updateById(id: string, patch: Partial<NewProductRow>): Promise<ProductRow> {
    const [updated] = await this.database.db
      .update(products)
      .set(patch)
      .where(eq(products.id, id))
      .returning();
    return updated!;
  }
}
