import { DOWNLOAD_STATUSES, type DownloadStatus } from '@aura/contracts';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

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
