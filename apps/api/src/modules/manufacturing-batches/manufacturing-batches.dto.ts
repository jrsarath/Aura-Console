import { BATCH_STATUSES, type BatchStatus } from '@aura/contracts';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { FirmwareReferenceInputDto } from '@/common/http/firmware-reference.dto';

export class ListManufacturingBatchesQueryDto {
  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsIn(BATCH_STATUSES)
  status?: BatchStatus;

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

export class CreateManufacturingBatchDto {
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/, {
    message: 'code must be 1–64 alphanumeric/._- characters',
  })
  code!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @IsUUID()
  productId!: string;

  @IsUUID()
  hardwareRevisionId!: string;

  @IsOptional()
  @IsUUID()
  manufacturingProfileId?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => FirmwareReferenceInputDto)
  firmwareReference?: FirmwareReferenceInputDto | null;
}

export class UpdateManufacturingBatchDto {
  // Included explicitly to reject mutations with 400 IMMUTABLE_FIELD
  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  productId?: string;

  @IsOptional()
  @IsString()
  hardwareRevisionId?: string;

  @IsOptional()
  @IsString()
  manufacturingProfileId?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => FirmwareReferenceInputDto)
  firmwareReference?: FirmwareReferenceInputDto | null;

  @IsOptional()
  @IsIn(BATCH_STATUSES)
  status?: BatchStatus;
}
