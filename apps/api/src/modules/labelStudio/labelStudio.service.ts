import { createHash } from 'node:crypto';
import type { LabelPrintJobDto, LabelTemplateDto, LabelTemplateStatus } from '@aura/contracts';
import { HttpStatus, Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { ApiException } from '@/common/errors/apiException';
import { getRequestContext } from '@/common/http/requestContext';
import { generateUuidV7 } from '@/common/utils/id';
import { DatabaseService } from '@/infrastructure/database/database.service';
import { AuditService } from '@/modules/audit/audit.service';
import { DevicesRepository } from '@/modules/devices/devices.repository';
import { HardwareRevisionsRepository } from '@/modules/hardwareRevisions/hardwareRevisions.repository';
import { OnboardingAssetsRepository } from '@/modules/onboardingAssets/onboardingAssets.repository';
import { ProductsRepository } from '@/modules/products/products.repository';
import type {
  BatchLabelPrintDto,
  CreateLabelPrintJobDto,
  CreateLabelTemplateDto,
  PreviewLabelDto,
  UpdateLabelTemplateDto,
} from './labelStudio.dto';
import { toLabelPrintJobDto, toLabelTemplateDto } from './labelStudio.mapper';
import { LabelStudioRepository } from './labelStudio.repository';
import type { LabelTemplateRow } from './labelStudio.schema';
import { BUILTIN_LABEL_TEMPLATES } from './seedTemplates';
import { composeBatchSheetSvg, renderLabelSvg } from './svgRenderer';
import { ALLOWED_LABEL_VARIABLES, validateSvgTemplate } from './svgSanitizer';

@Injectable()
export class LabelStudioService implements OnApplicationBootstrap {
  constructor(
    private readonly database: DatabaseService,
    private readonly repository: LabelStudioRepository,
    private readonly devicesRepository: DevicesRepository,
    private readonly productsRepository: ProductsRepository,
    private readonly hardwareRevisionsRepository: HardwareRevisionsRepository,
    private readonly onboardingAssetsRepository: OnboardingAssetsRepository,
    private readonly auditService: AuditService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.seedBuiltinTemplates();
    } catch {
      // Ignore if migrations have not run yet (e.g. unit/test app creation before migrate)
    }
  }

  async seedBuiltinTemplates(): Promise<void> {
    for (const spec of BUILTIN_LABEL_TEMPLATES) {
      const existing = await this.repository.findTemplateByKeyAndVersion(spec.templateId, spec.version);
      if (existing) continue;
      const { variablesUsed } = validateSvgTemplate(spec.svgContent);
      const now = new Date();
      await this.repository.createTemplate({
        id: generateUuidV7(),
        templateId: spec.templateId,
        version: spec.version,
        name: spec.name,
        description: spec.description,
        status: 'active',
        widthMm: spec.widthMm,
        heightMm: spec.heightMm,
        svgContent: spec.svgContent,
        variablesUsed,
        createdByEmail: 'system',
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  listAllowedVariables(): readonly string[] {
    return ALLOWED_LABEL_VARIABLES;
  }

  async listTemplates(): Promise<LabelTemplateDto[]> {
    await this.seedBuiltinTemplates();
    const rows = await this.repository.listTemplates();
    return rows.map(toLabelTemplateDto);
  }

  async listTemplateVersions(templateId: string): Promise<LabelTemplateDto[]> {
    const rows = await this.repository.listTemplateVersions(templateId);
    return rows.map(toLabelTemplateDto);
  }

  async createTemplate(input: CreateLabelTemplateDto): Promise<LabelTemplateDto> {
    const existing = await this.repository.findLatestTemplateVersion(input.templateId);
    if (existing) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'CONFLICT_DUPLICATE',
        `Template "${input.templateId}" already exists; use PUT /label-templates/${input.templateId} to publish a new version`,
      );
    }

    const { variablesUsed } = validateSvgTemplate(input.svgContent);
    const ctx = getRequestContext();
    const now = new Date();
    const created = await this.repository.createTemplate({
      id: generateUuidV7(),
      templateId: input.templateId,
      version: 1,
      name: input.name.trim(),
      description: input.description?.trim() ?? null,
      status: input.status ?? 'draft',
      widthMm: input.widthMm,
      heightMm: input.heightMm,
      svgContent: input.svgContent,
      variablesUsed,
      createdByEmail: ctx?.actor?.email ?? null,
      createdAt: now,
      updatedAt: now,
    });

    await this.auditService.record({
      action: 'labelTemplate.create',
      result: 'success',
      targetType: 'label_template',
      targetId: created.id,
      metadata: { templateId: created.templateId, version: created.version },
    });

    return toLabelTemplateDto(created);
  }

  /** PUT creates version + 1 (immutable version history). */
  async publishNewVersion(
    templateId: string,
    input: UpdateLabelTemplateDto,
  ): Promise<LabelTemplateDto> {
    const latest = await this.repository.findLatestTemplateVersion(templateId);
    if (!latest) {
      throw new ApiException(
        HttpStatus.NOT_FOUND,
        'NOT_FOUND',
        `Label template "${templateId}" not found`,
      );
    }

    const { variablesUsed } = validateSvgTemplate(input.svgContent);
    const ctx = getRequestContext();
    const now = new Date();
    const created = await this.repository.createTemplate({
      id: generateUuidV7(),
      templateId,
      version: latest.version + 1,
      name: input.name?.trim() ?? latest.name,
      description: input.description !== undefined ? input.description.trim() : latest.description,
      status: input.status ?? latest.status,
      widthMm: input.widthMm ?? latest.widthMm,
      heightMm: input.heightMm ?? latest.heightMm,
      svgContent: input.svgContent,
      variablesUsed,
      createdByEmail: ctx?.actor?.email ?? null,
      createdAt: now,
      updatedAt: now,
    });

    await this.auditService.record({
      action: 'labelTemplate.update',
      result: 'success',
      targetType: 'label_template',
      targetId: created.id,
      metadata: { templateId: created.templateId, version: created.version },
    });

    return toLabelTemplateDto(created);
  }

  async updateTemplateStatus(id: string, status: LabelTemplateStatus): Promise<LabelTemplateDto> {
    const existing = await this.repository.findTemplateById(id);
    if (!existing) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Label template ${id} not found`);
    }
    const updated = await this.repository.updateTemplate(id, { status, updatedAt: new Date() });

    await this.auditService.record({
      action: 'labelTemplate.statusChange',
      result: 'success',
      targetType: 'label_template',
      targetId: id,
      metadata: { templateId: existing.templateId, version: existing.version, status },
    });

    return toLabelTemplateDto(updated!);
  }

  async preview(input: PreviewLabelDto): Promise<{ svg: string; variablesUsed: string[] }> {
    const { variablesUsed } = validateSvgTemplate(input.svgContent);
    const { svg } = renderLabelSvg(input.svgContent, {
      device: {
        publicDeviceId: 'SEN-000001',
        serialNumber: 'SN-PREVIEW-0001',
        macAddress: 'AA:BB:CC:DD:EE:FF',
      },
      product: {
        code: 'SEN',
        name: 'Aura Preview Sensor',
      },
      hardwareRevision: {
        code: 'REV-A',
      },
      matter: {
        qrPayload: 'MT:Y.K9042C00KA0648G00',
        formattedManualCode: '3497-011-2332',
      },
      isTestFixture: true,
    });

    return { svg, variablesUsed };
  }

  private async resolveTemplateForPrint(
    templateId: string,
    templateVersion?: number,
  ): Promise<LabelTemplateRow> {
    await this.seedBuiltinTemplates();
    const template = templateVersion
      ? await this.repository.findTemplateByKeyAndVersion(templateId, templateVersion)
      : await this.repository.findLatestTemplateVersion(templateId);

    if (!template) {
      throw new ApiException(
        HttpStatus.NOT_FOUND,
        'NOT_FOUND',
        `Label template "${templateId}"${templateVersion ? ` v${templateVersion}` : ''} not found`,
      );
    }
    if (template.status === 'retired') {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INVALID_TRANSITION',
        `Label template "${templateId}" v${template.version} is retired and cannot be printed`,
      );
    }
    return template;
  }

  private async prepareSingleDeviceRender(
    deviceId: string,
    template: LabelTemplateRow,
    allowTestFixture: boolean,
  ): Promise<{
    svg: string;
    sha256: string;
    sizeBytes: number;
    isTestFixture: boolean;
    watermarkApplied: boolean;
    reasons: string[];
  }> {
    const reasons: string[] = [];
    const device = await this.devicesRepository.findById(deviceId);
    if (!device) {
      return { svg: '', sha256: '', sizeBytes: 0, isTestFixture: false, watermarkApplied: false, reasons: ['device_not_found'] };
    }
    const product = await this.productsRepository.findById(device.productId);
    const revision = await this.hardwareRevisionsRepository.findById(device.hardwareRevisionId);
    if (!product || !revision) {
      reasons.push('catalogue_metadata_missing');
    }

    const usesQr =
      template.variablesUsed.includes('matter.qr') ||
      template.variablesUsed.includes('matter.qrPayload');
    const usesManual = template.variablesUsed.includes('matter.manualCode');

    const qrAsset = await this.onboardingAssetsRepository.findActiveByDeviceAndKind(device.id, 'qr_code');
    const manualAsset = await this.onboardingAssetsRepository.findActiveByDeviceAndKind(
      device.id,
      'manual_code',
    );

    if (usesQr && (!qrAsset || qrAsset.status !== 'validated')) {
      reasons.push('validated_qr_asset_required');
    }
    if (usesManual && (!manualAsset || manualAsset.status !== 'validated')) {
      reasons.push('validated_manual_code_asset_required');
    }

    const isTestFixture = Boolean(qrAsset?.isTestFixture || manualAsset?.isTestFixture);
    if (isTestFixture && !allowTestFixture) {
      reasons.push('test_fixture_requires_allowTestFixture');
    }

    if (reasons.length > 0 || !product || !revision) {
      return { svg: '', sha256: '', sizeBytes: 0, isTestFixture, watermarkApplied: false, reasons };
    }

    const { svg, watermarkApplied } = renderLabelSvg(template.svgContent, {
      device: {
        publicDeviceId: device.publicDeviceId,
        serialNumber: device.serialNumber,
        macAddress: device.macAddress,
      },
      product: {
        code: product.code,
        name: product.name,
      },
      hardwareRevision: {
        code: revision.code,
      },
      matter: {
        qrPayload: qrAsset?.payload ?? null,
        formattedManualCode: manualAsset?.formattedManualCode ?? null,
      },
      isTestFixture,
    });

    const sha256 = createHash('sha256').update(svg, 'utf8').digest('hex');
    const sizeBytes = Buffer.byteLength(svg, 'utf8');
    return { svg, sha256, sizeBytes, isTestFixture, watermarkApplied, reasons: [] };
  }

  async createPrintJob(input: CreateLabelPrintJobDto): Promise<LabelPrintJobDto> {
    const template = await this.resolveTemplateForPrint(input.templateId, input.templateVersion);
    const prepared = await this.prepareSingleDeviceRender(
      input.deviceId,
      template,
      Boolean(input.allowTestFixture),
    );
    if (prepared.reasons.length > 0) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'COMMISSIONING_DATA_BLOCKED',
        `Cannot print label for device ${input.deviceId}: ${prepared.reasons.join(', ')}`,
        { details: { reasons: prepared.reasons } },
      );
    }

    const ctx = getRequestContext();
    const created = await this.repository.createPrintJob({
      id: generateUuidV7(),
      deviceId: input.deviceId,
      templateRecordId: template.id,
      templateId: template.templateId,
      templateVersion: template.version,
      batchGroupId: null,
      isTestFixture: prepared.isTestFixture,
      watermarkApplied: prepared.watermarkApplied,
      artifactContent: prepared.svg,
      artifactSha256: prepared.sha256,
      artifactSizeBytes: prepared.sizeBytes,
      requestedByEmail: ctx?.actor?.email ?? null,
      createdAt: new Date(),
    });

    await this.auditService.record({
      action: 'labelPrintJob.create',
      result: 'success',
      targetType: 'label_print_job',
      targetId: created.id,
      metadata: {
        deviceId: created.deviceId,
        templateId: created.templateId,
        templateVersion: created.templateVersion,
        isTestFixture: created.isTestFixture,
      },
    });

    return toLabelPrintJobDto(created);
  }

  /** ★14 All-or-nothing batch print: validates every device before creating any print jobs or sheet SVG. */
  async createBatchPrintJobs(input: BatchLabelPrintDto): Promise<{
    batchGroupId: string;
    jobs: LabelPrintJobDto[];
    sheetSvg: string;
    sheetSha256: string;
  }> {
    const template = await this.resolveTemplateForPrint(input.templateId, input.templateVersion);
    const uniqueDeviceIds = Array.from(new Set(input.deviceIds));

    const failures: Array<{ deviceId: string; reasons: string[] }> = [];
    const preparedList: Array<{
      deviceId: string;
      svg: string;
      sha256: string;
      sizeBytes: number;
      isTestFixture: boolean;
      watermarkApplied: boolean;
    }> = [];

    for (const deviceId of uniqueDeviceIds) {
      const prepared = await this.prepareSingleDeviceRender(
        deviceId,
        template,
        Boolean(input.allowTestFixture),
      );
      if (prepared.reasons.length > 0) {
        failures.push({ deviceId, reasons: prepared.reasons });
      } else {
        preparedList.push({ deviceId, ...prepared });
      }
    }

    if (failures.length > 0) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'COMMISSIONING_DATA_BLOCKED',
        `Batch print aborted: ${failures.length} device(s) failed validation`,
        { details: { failures } },
      );
    }

    const batchGroupId = generateUuidV7();
    const ctx = getRequestContext();
    const now = new Date();

    const jobs = await this.database.tx(async (tx) => {
      const inserted = [];
      for (const item of preparedList) {
        const row = await this.repository.createPrintJob(
          {
            id: generateUuidV7(),
            deviceId: item.deviceId,
            templateRecordId: template.id,
            templateId: template.templateId,
            templateVersion: template.version,
            batchGroupId,
            isTestFixture: item.isTestFixture,
            watermarkApplied: item.watermarkApplied,
            artifactContent: item.svg,
            artifactSha256: item.sha256,
            artifactSizeBytes: item.sizeBytes,
            requestedByEmail: ctx?.actor?.email ?? null,
            createdAt: now,
          },
          tx,
        );
        inserted.push(toLabelPrintJobDto(row));
      }
      await this.auditService.record(
        {
          action: 'labelPrintJob.batchCreate',
          result: 'success',
          targetType: 'label_print_batch',
          targetId: batchGroupId,
          metadata: {
            count: inserted.length,
            templateId: template.templateId,
            templateVersion: template.version,
          },
        },
        { tx },
      );
      return inserted;
    });

    const sheetSvg = composeBatchSheetSvg(
      preparedList.map((p) => ({
        svg: p.svg,
        widthMm: template.widthMm,
        heightMm: template.heightMm,
      })),
      input.layout,
    );
    const sheetSha256 = createHash('sha256').update(sheetSvg, 'utf8').digest('hex');

    return { batchGroupId, jobs, sheetSvg, sheetSha256 };
  }

  async listPrintJobs(deviceId?: string): Promise<LabelPrintJobDto[]> {
    const rows = await this.repository.listPrintJobs(deviceId);
    return rows.map(toLabelPrintJobDto);
  }

  async getPrintJobArtifact(id: string): Promise<{ svg: string; sha256: string; filename: string }> {
    const row = await this.repository.findPrintJobById(id);
    if (!row) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `Label print job ${id} not found`);
    }
    return {
      svg: row.artifactContent,
      sha256: row.artifactSha256,
      filename: `${row.templateId}-v${row.templateVersion}-${row.id.slice(0, 8)}.svg`,
    };
  }
}
