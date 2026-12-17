import { Injectable } from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { DatabaseService, type AuraTransaction } from '@/infrastructure/database/database.service';
import { signatures, type NewSignatureRow, type SignatureRow } from './signing.schema';

@Injectable()
export class SigningRepository {
  constructor(private readonly database: DatabaseService) {}

  async findByFirmwareAndKey(firmwareId: string, keyFingerprint: string): Promise<SignatureRow | null> {
    const rows = await this.database.db
      .select()
      .from(signatures)
      .where(and(eq(signatures.firmwareId, firmwareId), eq(signatures.keyFingerprint, keyFingerprint)))
      .limit(1);
    return rows[0] ?? null;
  }

  async findLatestByFirmwareId(firmwareId: string): Promise<SignatureRow | null> {
    const rows = await this.database.db
      .select()
      .from(signatures)
      .where(eq(signatures.firmwareId, firmwareId))
      .orderBy(desc(signatures.createdAt))
      .limit(1);
    return rows[0] ?? null;
  }

  async findLatestForFirmwareIds(firmwareIds: string[]): Promise<Map<string, SignatureRow>> {
    const result = new Map<string, SignatureRow>();
    if (firmwareIds.length === 0) return result;

    const rows = await this.database.db
      .select()
      .from(signatures)
      .where(inArray(signatures.firmwareId, firmwareIds))
      .orderBy(desc(signatures.createdAt));

    for (const row of rows) {
      if (!result.has(row.firmwareId)) {
        result.set(row.firmwareId, row);
      }
    }
    return result;
  }

  async upsert(row: NewSignatureRow, tx?: AuraTransaction): Promise<SignatureRow> {
    const executor = tx ?? this.database.db;
    const [saved] = await executor
      .insert(signatures)
      .values(row)
      .onConflictDoUpdate({
        target: [signatures.firmwareId, signatures.keyFingerprint],
        set: {
          relativePath: row.relativePath,
          signatureB64: row.signatureB64,
          artifactSha256: row.artifactSha256,
          size: row.size,
          signedByUserId: row.signedByUserId,
          signedByEmail: row.signedByEmail,
          createdAt: row.createdAt,
        },
      })
      .returning();
    return saved!;
  }
}
