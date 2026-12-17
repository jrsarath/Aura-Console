import {
  COMMISSIONING_STATUSES,
  DEVICE_STATUSES,
  PROVISIONING_STATUSES,
  type CommissioningStatus,
  type DeviceStatus,
  type ProvisioningStatus,
} from '@aura/contracts';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { FirmwareReferenceInputDto } from '@/common/http/firmware-reference.dto';

export class HardwareIdentityInputDto {
  @IsOptional()
  @IsString()
  @MaxLength(32)
  macAddress?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  efuseId?: string | null;
}

export class ListDevicesQueryDto {
  @IsOptional()
  @IsIn(DEVICE_STATUSES)
  status?: DeviceStatus;

  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsUUID()
  manufacturingBatchId?: string;

  @IsOptional()
  @IsIn(PROVISIONING_STATUSES)
  provisioningStatus?: ProvisioningStatus;

  @IsOptional()
  @IsIn(COMMISSIONING_STATUSES)
  commissioningStatus?: CommissioningStatus;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  @IsOptional()
  @IsString()
  @MaxLength(256)
  cursor?: string;
}

export class CreateDeviceDto {
  @IsUUID()
  productId!: string;

  @IsUUID()
  hardwareRevisionId!: string;

  @IsOptional()
  @IsUUID()
  manufacturingProfileId?: string | null;

  @IsOptional()
  @IsUUID()
  manufacturingBatchId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  serialNumber?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => HardwareIdentityInputDto)
  hardwareIdentity?: HardwareIdentityInputDto | null;
}

export class UpdateDeviceDto {
  // Included explicitly to reject immutable field changes with 400 IMMUTABLE_FIELD
  @IsOptional()
  @IsString()
  publicDeviceId?: string;

  @IsOptional()
  @IsString()
  productId?: string;

  @IsOptional()
  @IsString()
  hardwareRevisionId?: string;

  @IsOptional()
  @IsUUID()
  manufacturingProfileId?: string | null;

  @IsOptional()
  @IsUUID()
  manufacturingBatchId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  serialNumber?: string | null;

  @IsOptional()
  @IsIn(DEVICE_STATUSES)
  status?: DeviceStatus;

  @IsOptional()
  @IsIn(PROVISIONING_STATUSES)
  provisioningStatus?: ProvisioningStatus;

  @IsOptional()
  @IsIn(COMMISSIONING_STATUSES)
  commissioningStatus?: CommissioningStatus;

  @IsOptional()
  @ValidateNested()
  @Type(() => HardwareIdentityInputDto)
  hardwareIdentity?: HardwareIdentityInputDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => FirmwareReferenceInputDto)
  currentFirmware?: FirmwareReferenceInputDto | null;
}

export class BulkImportDeviceItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  serialNumber?: string | null;
}

export class BulkImportDevicesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => BulkImportDeviceItemDto)
  devices!: BulkImportDeviceItemDto[];
}

export class BulkImportQueryDto {
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  dryRun?: boolean;
}
