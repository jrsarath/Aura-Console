import {
  DEVICE_FRESHNESS_STATES,
  DEVICE_HEALTH_STATUSES,
  DIAGNOSTIC_CATEGORIES,
  DIAGNOSTIC_SEVERITIES,
  DIAGNOSTIC_THRESHOLDS,
  RESET_REASONS,
  type DeviceFreshnessState,
  type DeviceHealthStatus,
  type DiagnosticCategory,
  type DiagnosticSeverity,
  type ResetReason,
} from '@aura/contracts';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class DiagnosticEventInputDto {
  @IsIn(DIAGNOSTIC_CATEGORIES)
  category!: DiagnosticCategory;

  @IsIn(DIAGNOSTIC_SEVERITIES)
  severity!: DiagnosticSeverity;

  @IsString()
  @MinLength(1)
  @MaxLength(512)
  message!: string;

  @IsOptional()
  @IsISO8601()
  occurredAt?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

export class IngestDiagnosticsDto {
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  publicDeviceId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  firmwareVersion?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_000_000_000)
  uptimeSeconds?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  freeHeapBytes?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  minFreeHeapBytes?: number;

  @IsOptional()
  @IsInt()
  @Min(-130)
  @Max(10)
  rssiDbm?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  ipAddress?: string;

  @IsOptional()
  @IsIn(RESET_REASONS)
  resetReason?: ResetReason;

  @IsOptional()
  @IsISO8601()
  deviceTimestamp?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(DIAGNOSTIC_THRESHOLDS.MAX_EVENTS_PER_CHECKIN)
  @ValidateNested({ each: true })
  @Type(() => DiagnosticEventInputDto)
  events?: DiagnosticEventInputDto[];
}

export class CreateOperatorNoteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  message!: string;

  @IsOptional()
  @IsIn(DIAGNOSTIC_SEVERITIES)
  severity?: DiagnosticSeverity;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

export class FleetHealthQueryDto {
  @IsOptional()
  @IsIn(DEVICE_HEALTH_STATUSES)
  healthStatus?: DeviceHealthStatus;

  @IsOptional()
  @IsIn(DEVICE_FRESHNESS_STATES)
  freshness?: DeviceFreshnessState;

  @IsOptional()
  @IsUUID('all')
  productId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  search?: string;
}
