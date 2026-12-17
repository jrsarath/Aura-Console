import {
  isPublicDeviceId,
  isUuid,
  PAGINATION_DEFAULT_LIMIT,
  PAGINATION_MAX_LIMIT,
  type BulkImportDevicesResult,
  type CommissioningStatus,
  type DeviceDto,
  type DeviceStatus,
  type DeviceTimelineEntryDto,
  type PaginatedResponse,
  type ProvisioningStatus,
} from '@aura/contracts';
import { HttpStatus, Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { ApiException } from '@/common/errors/apiException';
import { generateUuidV7 } from '@/common/utils/id';
import { DatabaseService } from '@/infrastructure/database/database.service';
import { decodeCursor, encodeCursor } from '@/infrastructure/database/helpers';
import { AuditService } from '@/modules/audit/audit.service';
import { commissioningSessions } from '@/modules/commissioning/commissioning.schema';
import { deviceDiagnosticEvents } from '@/modules/diagnostics/diagnostics.schema';
import { HardwareRevisionsRepository } from '@/modules/hardwareRevisions/hardwareRevisions.repository';
import { ManufacturingBatchesRepository } from '@/modules/manufacturingBatches/manufacturingBatches.repository';
import { ManufacturingProfilesRepository } from '@/modules/manufacturingProfiles/manufacturingProfiles.repository';
import { otaDeployments } from '@/modules/otaDeployments/otaDeployments.schema';
import { ProductsRepository } from '@/modules/products/products.repository';
import { provisioningJobs } from '@/modules/provisioningJobs/provisioningJobs.schema';
import type { BulkImportDevicesDto, CreateDeviceDto, UpdateDeviceDto } from './devices.dto';
import { mapDeviceRowToDto } from './devices.mapper';
import {
  assertDeviceTransition,
  formatPublicDeviceId,
  normalizeEfuseId,
  normalizeMacAddress,
  normalizeSerialNumber,
} from './devices.policy';
import { DevicesRepository } from './devices.repository';
import type { DeviceRow } from './devices.schema';

@Injectable()
export class DevicesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly devicesRepository: DevicesRepository,
    private readonly productsRepository: ProductsRepository,
    private readonly hardwareRevisionsRepository: HardwareRevisionsRepository,
    private readonly manufacturingProfilesRepository: ManufacturingProfilesRepository,
    private readonly manufacturingBatchesRepository: ManufacturingBatchesRepository,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Lookup by :ref MUST test PUBLIC_DEVICE_ID_PATTERN before UUID parsing (Spec §2.4).
   */
  async findRowByRef(ref: string): Promise<DeviceRow | null> {
    const trimmed = ref.trim();
    if (isPublicDeviceId(trimmed)) {
      return this.devicesRepository.findByPublicDeviceId(trimmed);
    }
    if (isUuid(trimmed)) {
      return this.devicesRepository.findById(trimmed);
    }
    return null;
  }

  async findByRef(ref: string): Promise<DeviceDto | null> {
    const row = await this.findRowByRef(ref);
    return row ? mapDeviceRowToDto(row) : null;
  }

  async list(params: {
    status?: DeviceStatus;
    productId?: string;
    manufacturingBatchId?: string;
    provisioningStatus?: ProvisioningStatus;
    commissioningStatus?: CommissioningStatus;
    q?: string;
    limit?: number;
    cursor?: string;
  }): Promise<PaginatedResponse<DeviceDto>> {
    const limit = Math.min(Math.max(params.limit ?? PAGINATION_DEFAULT_LIMIT, 1), PAGINATION_MAX_LIMIT);
    const cursor = params.cursor ? decodeCursor(params.cursor) : undefined;
    if (params.cursor && !cursor) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Invalid pagination cursor');
    }

    const rows = await this.devicesRepository.list(
      {
        status: params.status,
        productId: params.productId,
        manufacturingBatchId: params.manufacturingBatchId,
        provisioningStatus: params.provisioningStatus,
        commissioningStatus: params.commissioningStatus,
        q: params.q,
        cursor: cursor ?? undefined,
      },
      limit + 1,
    );
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];

    return {
      items: pageRows.map(mapDeviceRowToDto),
      nextCursor: hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  async create(input: CreateDeviceDto): Promise<DeviceDto> {
    const product = await this.productsRepository.findById(input.productId);
    if (!product) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'PARENT_MISMATCH', 'Parent product does not exist');
    }
    if (product.status !== 'active') {
      throw new ApiException(HttpStatus.CONFLICT, 'CONFLICT', 'Cannot register devices for an inactive product');
    }

    const revision = await this.hardwareRevisionsRepository.findById(input.hardwareRevisionId);
    if (!revision || revision.productId !== input.productId) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'PARENT_MISMATCH',
        'Hardware revision does not belong to the specified product',
      );
    }

    if (input.manufacturingProfileId) {
      const profile = await this.manufacturingProfilesRepository.findById(input.manufacturingProfileId);
      if (!profile || profile.productId !== input.productId || profile.hardwareRevisionId !== input.hardwareRevisionId) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'PARENT_MISMATCH',
          'Manufacturing profile does not match product and hardware revision',
        );
      }
    }

    if (input.manufacturingBatchId) {
      const batch = await this.manufacturingBatchesRepository.findById(input.manufacturingBatchId);
      if (!batch || batch.productId !== input.productId || batch.hardwareRevisionId !== input.hardwareRevisionId) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'PARENT_MISMATCH',
          'Manufacturing batch does not match product and hardware revision',
        );
      }
      if (batch.status !== 'draft' && batch.status !== 'active') {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'INVALID_TRANSITION',
          'Devices can only be added to draft or active manufacturing batches',
        );
      }
    }

    const serialNumber = input.serialNumber ? normalizeSerialNumber(input.serialNumber) : null;
    const macAddress = input.hardwareIdentity?.macAddress
      ? normalizeMacAddress(input.hardwareIdentity.macAddress)
      : null;
    const efuseId = input.hardwareIdentity?.efuseId ? normalizeEfuseId(input.hardwareIdentity.efuseId) : null;

    const created = await this.database.tx(async (tx) => {
      const seq = await this.devicesRepository.nextSequence(product.id, tx);
      const publicDeviceId = formatPublicDeviceId(product.code, seq);
      const now = new Date();
      return this.devicesRepository.create(
        {
          id: generateUuidV7(),
          publicDeviceId,
          serialNumber,
          productId: input.productId,
          hardwareRevisionId: input.hardwareRevisionId,
          manufacturingProfileId: input.manufacturingProfileId ?? null,
          manufacturingBatchId: input.manufacturingBatchId ?? null,
          status: 'registered',
          provisioningStatus: 'not_started',
          commissioningStatus: 'not_started',
          macAddress,
          efuseId,
          createdAt: now,
          updatedAt: now,
        },
        tx,
      );
    });

    const dto = mapDeviceRowToDto(created);
    await this.auditService.record({
      action: 'device.create',
      result: 'success',
      targetType: 'device',
      targetId: dto.id,
      metadata: {
        publicDeviceId: dto.publicDeviceId,
        productId: dto.productId,
        manufacturingBatchId: dto.manufacturingBatchId,
      },
    });
    return dto;
  }

  async update(ref: string, input: UpdateDeviceDto): Promise<DeviceDto> {
    if (
      input.publicDeviceId !== undefined ||
      input.productId !== undefined ||
      input.hardwareRevisionId !== undefined
    ) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'IMMUTABLE_FIELD',
        'Device publicDeviceId, productId, and hardwareRevisionId are immutable',
      );
    }

    const existing = await this.findRowByRef(ref);
    if (!existing) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Device not found');
    }

    const fromStatus = existing.status as DeviceStatus;

    // Retired devices are terminal & immutable except idempotent re-retire (Spec §2.4)
    if (fromStatus === 'retired') {
      const keys = Object.keys(input).filter((k) => input[k as keyof UpdateDeviceDto] !== undefined);
      if (keys.length === 1 && input.status === 'retired') {
        return mapDeviceRowToDto(existing);
      }
      throw new ApiException(HttpStatus.CONFLICT, 'INVALID_TRANSITION', 'Retired devices are immutable');
    }

    // manufacturingProfileId, manufacturingBatchId, serialNumber editable ONLY in registered
    if (
      fromStatus !== 'registered' &&
      (input.manufacturingProfileId !== undefined ||
        input.manufacturingBatchId !== undefined ||
        input.serialNumber !== undefined)
    ) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INVALID_TRANSITION',
        'serialNumber, manufacturingProfileId, and manufacturingBatchId can only be modified in registered status',
      );
    }

    if (input.status !== undefined) {
      assertDeviceTransition(fromStatus, input.status);
    }

    if (input.manufacturingProfileId) {
      const profile = await this.manufacturingProfilesRepository.findById(input.manufacturingProfileId);
      if (
        !profile ||
        profile.productId !== existing.productId ||
        profile.hardwareRevisionId !== existing.hardwareRevisionId
      ) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'PARENT_MISMATCH',
          'Manufacturing profile does not match device product and hardware revision',
        );
      }
    }

    if (input.manufacturingBatchId) {
      const batch = await this.manufacturingBatchesRepository.findById(input.manufacturingBatchId);
      if (
        !batch ||
        batch.productId !== existing.productId ||
        batch.hardwareRevisionId !== existing.hardwareRevisionId
      ) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'PARENT_MISMATCH',
          'Manufacturing batch does not match device product and hardware revision',
        );
      }
    }

    // Write-once hardware identity (Spec §2.4)
    let nextMac: string | undefined;
    let nextEfuse: string | undefined;
    let identityRecorded = false;

    if (input.hardwareIdentity !== undefined && input.hardwareIdentity !== null) {
      if (input.hardwareIdentity.macAddress !== undefined && input.hardwareIdentity.macAddress !== null) {
        const normalizedMac = normalizeMacAddress(input.hardwareIdentity.macAddress);
        if (existing.macAddress !== null && existing.macAddress !== normalizedMac) {
          throw new ApiException(
            HttpStatus.CONFLICT,
            'IDENTITY_CONFLICT',
            'MAC address is write-once and cannot be overwritten',
          );
        }
        if (existing.macAddress === null) {
          nextMac = normalizedMac;
          identityRecorded = true;
        }
      }

      if (input.hardwareIdentity.efuseId !== undefined && input.hardwareIdentity.efuseId !== null) {
        const normalizedEfuse = normalizeEfuseId(input.hardwareIdentity.efuseId);
        if (existing.efuseId !== null && existing.efuseId !== normalizedEfuse) {
          throw new ApiException(
            HttpStatus.CONFLICT,
            'IDENTITY_CONFLICT',
            'eFuse ID is write-once and cannot be overwritten',
          );
        }
        if (existing.efuseId === null) {
          nextEfuse = normalizedEfuse;
          identityRecorded = true;
        }
      }
    }

    const updated = await this.devicesRepository.updateById(existing.id, {
      ...(input.manufacturingProfileId !== undefined ? { manufacturingProfileId: input.manufacturingProfileId } : {}),
      ...(input.manufacturingBatchId !== undefined ? { manufacturingBatchId: input.manufacturingBatchId } : {}),
      ...(input.serialNumber !== undefined
        ? { serialNumber: input.serialNumber ? normalizeSerialNumber(input.serialNumber) : null }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.provisioningStatus !== undefined ? { provisioningStatus: input.provisioningStatus } : {}),
      ...(input.commissioningStatus !== undefined ? { commissioningStatus: input.commissioningStatus } : {}),
      ...(nextMac !== undefined ? { macAddress: nextMac } : {}),
      ...(nextEfuse !== undefined ? { efuseId: nextEfuse } : {}),
      ...(input.currentFirmware !== undefined ? { currentFirmware: input.currentFirmware } : {}),
      updatedAt: new Date(),
    });

    const dto = mapDeviceRowToDto(updated);
    const transitioning = input.status !== undefined && input.status !== fromStatus;

    if (transitioning) {
      await this.auditService.record({
        action: input.status === 'retired' ? 'device.retire' : 'device.transition',
        result: 'success',
        targetType: 'device',
        targetId: dto.id,
        metadata: { publicDeviceId: dto.publicDeviceId, from: fromStatus, to: dto.status },
      });
    } else if (identityRecorded) {
      await this.auditService.record({
        action: 'device.identityRecord',
        result: 'success',
        targetType: 'device',
        targetId: dto.id,
        metadata: { publicDeviceId: dto.publicDeviceId, macAddress: dto.hardwareIdentity.macAddress, efuseId: dto.hardwareIdentity.efuseId },
      });
    } else {
      await this.auditService.record({
        action: 'device.update',
        result: 'success',
        targetType: 'device',
        targetId: dto.id,
        metadata: { publicDeviceId: dto.publicDeviceId },
      });
    }

    return dto;
  }

  /** ★10 Bulk device registration into a batch (transactional, optional dry-run). */
  async bulkImportToBatch(
    batchId: string,
    input: BulkImportDevicesDto,
    dryRun: boolean,
  ): Promise<BulkImportDevicesResult> {
    const batch = await this.manufacturingBatchesRepository.findById(batchId);
    if (!batch) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Manufacturing batch not found');
    }
    if (batch.status !== 'draft' && batch.status !== 'active') {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'INVALID_TRANSITION',
        'Bulk import is only allowed into draft or active batches',
      );
    }

    const product = await this.productsRepository.findById(batch.productId);
    if (!product || product.status !== 'active') {
      throw new ApiException(HttpStatus.CONFLICT, 'CONFLICT', 'Batch product is not active');
    }

    const seenSerials = new Set<string>();
    const normalizedItems = input.devices.map((item) => {
      const serial = item.serialNumber ? normalizeSerialNumber(item.serialNumber) : null;
      if (serial) {
        if (seenSerials.has(serial)) {
          throw new ApiException(
            HttpStatus.BAD_REQUEST,
            'VALIDATION_FAILED',
            `Duplicate serial number in import payload: ${serial}`,
          );
        }
        seenSerials.add(serial);
      }
      return { serialNumber: serial };
    });

    if (dryRun) {
      const currentSeq = await this.devicesRepository.getCurrentSequence(product.id);
      const nowIso = new Date().toISOString();
      const preview: DeviceDto[] = normalizedItems.map((item, idx) => ({
        id: '00000000-0000-0000-0000-000000000000',
        publicDeviceId: formatPublicDeviceId(product.code, currentSeq + idx + 1),
        serialNumber: item.serialNumber,
        productId: batch.productId,
        hardwareRevisionId: batch.hardwareRevisionId,
        manufacturingProfileId: batch.manufacturingProfileId,
        manufacturingBatchId: batch.id,
        status: 'registered',
        provisioningStatus: 'not_started',
        commissioningStatus: 'not_started',
        hardwareIdentity: { macAddress: null, efuseId: null },
        currentFirmware: null,
        currentFirmwareReleaseId: null,
        manufacturingCredentialId: null,
        matterIdentityId: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      }));
      return { dryRun: true, batchId: batch.id, count: preview.length, devices: preview };
    }

    const createdRows = await this.database.tx(async (tx) => {
      const rows: DeviceRow[] = [];
      const now = new Date();
      for (const item of normalizedItems) {
        const seq = await this.devicesRepository.nextSequence(product.id, tx);
        const publicDeviceId = formatPublicDeviceId(product.code, seq);
        const row = await this.devicesRepository.create(
          {
            id: generateUuidV7(),
            publicDeviceId,
            serialNumber: item.serialNumber,
            productId: batch.productId,
            hardwareRevisionId: batch.hardwareRevisionId,
            manufacturingProfileId: batch.manufacturingProfileId,
            manufacturingBatchId: batch.id,
            status: 'registered',
            provisioningStatus: 'not_started',
            commissioningStatus: 'not_started',
            createdAt: now,
            updatedAt: now,
          },
          tx,
        );
        rows.push(row);
      }
      return rows;
    });

    await this.auditService.record({
      action: 'device.bulkImport',
      result: 'success',
      targetType: 'manufacturing_batch',
      targetId: batch.id,
      metadata: { count: createdRows.length },
    });

    return {
      dryRun: false,
      batchId: batch.id,
      count: createdRows.length,
      devices: createdRows.map(mapDeviceRowToDto),
    };
  }

  /** ★9 Unified chronological timeline projection merging audit, provisioning, OTA, commissioning, and diagnostics. */
  async getTimeline(ref: string): Promise<{ items: DeviceTimelineEntryDto[] }> {
    const device = await this.findRowByRef(ref);
    if (!device) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Device not found');
    }

    const [audit, provRows, otaRows, commRows, diagRows] = await Promise.all([
      this.auditService.list({ targetType: 'device', targetId: device.id, limit: 50 }),
      this.database.db
        .select()
        .from(provisioningJobs)
        .where(eq(provisioningJobs.deviceId, device.id))
        .orderBy(desc(provisioningJobs.createdAt))
        .limit(20),
      this.database.db
        .select()
        .from(otaDeployments)
        .where(eq(otaDeployments.deviceId, device.id))
        .orderBy(desc(otaDeployments.createdAt))
        .limit(20),
      this.database.db
        .select()
        .from(commissioningSessions)
        .where(eq(commissioningSessions.deviceId, device.id))
        .orderBy(desc(commissioningSessions.createdAt))
        .limit(20),
      this.database.db
        .select()
        .from(deviceDiagnosticEvents)
        .where(eq(deviceDiagnosticEvents.deviceId, device.id))
        .orderBy(desc(deviceDiagnosticEvents.occurredAt))
        .limit(20),
    ]);

    const merged: DeviceTimelineEntryDto[] = [
      ...audit.items.map((entry) => ({
        id: entry.id,
        timestamp: entry.createdAt,
        source: 'audit' as const,
        action: entry.action,
        result: entry.result,
        actorEmail: entry.actorEmail,
        metadata: entry.metadata,
      })),
      ...provRows.map((job) => ({
        id: `prov-${job.id}`,
        timestamp: job.updatedAt.toISOString(),
        source: 'provisioning' as const,
        action: `provisioning.${job.status}`,
        result: job.status === 'failed' ? 'failure' : 'success',
        actorEmail: job.claimedByAgentId ?? job.requestedByEmail,
        metadata: { jobId: job.id, providerId: job.providerId, attemptCount: job.attemptCount },
      })),
      ...otaRows.map((dep) => ({
        id: `ota-${dep.id}`,
        timestamp: dep.updatedAt.toISOString(),
        source: 'ota' as const,
        action: `ota.${dep.status}`,
        result: dep.status === 'failed' ? 'failure' : 'success',
        actorEmail: dep.requestedByEmail,
        metadata: { deploymentId: dep.id, firmwareReleaseId: dep.firmwareReleaseId },
      })),
      ...commRows.map((sess) => ({
        id: `comm-${sess.id}`,
        timestamp: sess.updatedAt.toISOString(),
        source: 'commissioning' as const,
        action: `commissioning.${sess.status}`,
        result: sess.status === 'failed' || sess.status === 'outcome_unknown' ? 'failure' : 'success',
        actorEmail: sess.reconciledByEmail ?? sess.requestedByEmail,
        metadata: { sessionId: sess.id, controllerId: sess.controllerId, sourceType: sess.sourceType },
      })),
      ...diagRows.map((ev) => ({
        id: `diag-${ev.id}`,
        timestamp: ev.occurredAt.toISOString(),
        source: 'diagnostics' as const,
        action: `diagnostics.${ev.category}`,
        result: ev.severity,
        actorEmail: ev.recordedByEmail,
        metadata: { message: ev.message, trustLevel: ev.trustLevel },
      })),
    ];

    merged.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    return { items: merged.slice(0, 100) };
  }
}
