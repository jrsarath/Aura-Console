import { DOWNLOAD_STATUSES, type DownloadStatus } from '@aura/contracts';
import { Type } from 'class-transformer';
import {
  IsBase64,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ListDownloadsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  device?: string;

  @IsOptional()
  @IsIn(DOWNLOAD_STATUSES)
  status?: DownloadStatus;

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

export class DownloadStatsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  days?: number;
}

export class UploadFirmwareDto {
  @IsString()
  @Matches(/^[a-z0-9][a-z0-9._-]{0,63}$/i, { message: 'deviceSlug must be a safe single segment' })
  deviceSlug!: string;

  @IsString()
  @Matches(/^[a-z0-9][a-z0-9._-]{0,63}$/i, { message: 'hardwareSlug must be a safe single segment' })
  hardwareSlug!: string;

  @IsString()
  @Matches(/^[a-z0-9][a-z0-9._-]{0,120}\.bin$/i, { message: 'filename must be a safe .bin filename' })
  filename!: string;

  @IsString()
  @MinLength(4)
  @IsBase64()
  contentBase64!: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-f0-9]{64}$/i, { message: 'expectedSha256 must be a 64-character hex digest' })
  expectedSha256?: string;
}
