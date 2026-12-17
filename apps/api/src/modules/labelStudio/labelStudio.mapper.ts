import type { LabelPrintJobDto, LabelTemplateDto } from '@aura/contracts';
import type { LabelPrintJobRow, LabelTemplateRow } from './labelStudio.schema';

export function toLabelTemplateDto(row: LabelTemplateRow): LabelTemplateDto {
  return {
    id: row.id,
    templateId: row.templateId,
    version: row.version,
    name: row.name,
    description: row.description,
    status: row.status,
    widthMm: row.widthMm,
    heightMm: row.heightMm,
    svgContent: row.svgContent,
    variablesUsed: row.variablesUsed ?? [],
    createdByEmail: row.createdByEmail,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toLabelPrintJobDto(row: LabelPrintJobRow): LabelPrintJobDto {
  return {
    id: row.id,
    deviceId: row.deviceId,
    templateRecordId: row.templateRecordId,
    templateId: row.templateId,
    templateVersion: row.templateVersion,
    batchGroupId: row.batchGroupId,
    isTestFixture: row.isTestFixture,
    watermarkApplied: row.watermarkApplied,
    artifactSha256: row.artifactSha256,
    artifactSizeBytes: row.artifactSizeBytes,
    requestedByEmail: row.requestedByEmail,
    createdAt: row.createdAt.toISOString(),
  };
}
