import { OTA_DEVICE_REPORT_RESULTS, type OtaDeviceReportResult } from '@aura/contracts';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class OtaResultReportDto {
  @IsString()
  @MaxLength(64)
  publicDeviceId!: string;

  @IsOptional()
  @IsUUID('all')
  deploymentId?: string;

  @IsIn(OTA_DEVICE_REPORT_RESULTS)
  result!: OtaDeviceReportResult;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  runningVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  errorCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  errorMessage?: string;
}
