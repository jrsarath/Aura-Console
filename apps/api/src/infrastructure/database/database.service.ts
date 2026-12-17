import path from 'node:path';
import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { APP_CONFIG, type AppConfig } from '@/config/env.schema';
import * as schema from './schema';

export type AuraDatabase = NodePgDatabase<typeof schema>;
export type AuraTransaction = Parameters<Parameters<AuraDatabase['transaction']>[0]>[0];

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly pool: Pool;
  public readonly db: AuraDatabase;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.pool = new Pool({
      connectionString: config.databaseUrl,
      max: config.dbPoolMax,
      idleTimeoutMillis: 30_000,
      statement_timeout: config.dbStatementTimeoutMs,
      ...(config.dbSsl ? { ssl: { rejectUnauthorized: true } } : {}),
    });
    this.db = drizzle(this.pool, { schema });
  }

  async tx<T>(fn: (tx: AuraTransaction) => Promise<T>): Promise<T> {
    return this.db.transaction(fn);
  }

  async runMigrations(migrationsFolder = path.resolve(__dirname, '../../../drizzle')): Promise<void> {
    await migrate(this.db, { migrationsFolder });
  }

  async checkConnection(): Promise<boolean> {
    const client = await this.pool.connect();
    try {
      await client.query('SELECT 1');
      return true;
    } finally {
      client.release();
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
