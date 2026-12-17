import {
  FIRMWARE_CHANNELS,
  FIRMWARE_RELEASE_STATUSES,
  type FirmwareChannel,
  type FirmwareReleaseStatus,
} from '@aura/contracts';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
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
} from 'class-validator';

const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

export class ListFirmwareReleasesQueryDto {
  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsIn(FIRMWARE_RELEASE_STATUSES)
  status?: FirmwareReleaseStatus;

  @IsOptional()
  @IsIn(FIRMWARE_CHANNELS)
  channel?: FirmwareChannel;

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

export class CreateFirmwareReleaseDto {
  @IsUUID()
  productId!: string;

  @IsString()
  @MaxLength(64)
  @Matches(SEMVER_PATTERN, { message: 'version must match MAJOR.MINOR.PATCH[-prerelease]' })
  version!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @IsIn(FIRMWARE_CHANNELS)
  channel!: FirmwareChannel;

  @IsUUID()
  artifactId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('all', { each: true })
  hardwareRevisionIds!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  releaseNotes?: string | null;
}

export class UpdateFirmwareReleaseDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(SEMVER_PATTERN)
  version?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsIn(FIRMWARE_CHANNELS)
  channel?: FirmwareChannel;

  @IsOptional()
  @IsUUID()
  artifactId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('all', { each: true })
  hardwareRevisionIds?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  releaseNotes?: string | null;

  @IsOptional()
  @IsIn(FIRMWARE_RELEASE_STATUSES)
  status?: FirmwareReleaseStatus;
}
