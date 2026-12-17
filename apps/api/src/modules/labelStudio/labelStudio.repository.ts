import { Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { DatabaseService, type AuraTransaction } from '@/infrastructure/database/database.service';
import {
  labelPrintJobs,
  labelTemplates,
  type LabelPrintJobRow,
  type LabelTemplateRow,
  type NewLabelPrintJobRow,
  type NewLabelTemplateRow,
} from './labelStudio.schema';

@Injectable()
export class LabelStudioRepository {
  constructor(private readonly database: DatabaseService) {}

  async listTemplates(): Promise<LabelTemplateRow[]> {
    return this.database.db
      .select()
      .from(labelTemplates)
      .orderBy(desc(labelTemplates.updatedAt), desc(labelTemplates.version));
  }

  async findTemplateById(id: string): Promise<LabelTemplateRow | null> {
    const [row] = await this.database.db
      .select()
      .from(labelTemplates)
      .where(eq(labelTemplates.id, id))
      .limit(1);
    return row ?? null;
  }

  async findTemplateByKeyAndVersion(
    templateId: string,
    version: number,
  ): Promise<LabelTemplateRow | null> {
    const [row] = await this.database.db
      .select()
      .from(labelTemplates)
      .where(and(eq(labelTemplates.templateId, templateId), eq(labelTemplates.version, version)))
      .limit(1);
    return row ?? null;
  }

  async findLatestTemplateVersion(templateId: string): Promise<LabelTemplateRow | null> {
    const [row] = await this.database.db
      .select()
      .from(labelTemplates)
      .where(eq(labelTemplates.templateId, templateId))
      .orderBy(desc(labelTemplates.version))
      .limit(1);
    return row ?? null;
  }

  async listTemplateVersions(templateId: string): Promise<LabelTemplateRow[]> {
    return this.database.db
      .select()
      .from(labelTemplates)
      .where(eq(labelTemplates.templateId, templateId))
      .orderBy(desc(labelTemplates.version));
  }

  async createTemplate(
    row: NewLabelTemplateRow,
    tx?: AuraTransaction,
  ): Promise<LabelTemplateRow> {
    const db = tx ?? this.database.db;
    const [inserted] = await db.insert(labelTemplates).values(row).returning();
    return inserted!;
  }

  async updateTemplate(
    id: string,
    patch: Partial<Omit<LabelTemplateRow, 'id' | 'createdAt'>>,
  ): Promise<LabelTemplateRow | null> {
    const [updated] = await this.database.db
      .update(labelTemplates)
      .set(patch)
      .where(eq(labelTemplates.id, id))
      .returning();
    return updated ?? null;
  }

  async listPrintJobs(deviceId?: string): Promise<LabelPrintJobRow[]> {
    return this.database.db
      .select()
      .from(labelPrintJobs)
      .where(deviceId ? eq(labelPrintJobs.deviceId, deviceId) : undefined)
      .orderBy(desc(labelPrintJobs.createdAt));
  }

  async findPrintJobById(id: string): Promise<LabelPrintJobRow | null> {
    const [row] = await this.database.db
      .select()
      .from(labelPrintJobs)
      .where(eq(labelPrintJobs.id, id))
      .limit(1);
    return row ?? null;
  }

  async createPrintJob(
    row: NewLabelPrintJobRow,
    tx?: AuraTransaction,
  ): Promise<LabelPrintJobRow> {
    const db = tx ?? this.database.db;
    const [inserted] = await db.insert(labelPrintJobs).values(row).returning();
    return inserted!;
  }
}
