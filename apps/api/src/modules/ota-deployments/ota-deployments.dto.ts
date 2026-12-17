import { OTA_DEPLOYMENT_STATUSES, type OtaDeploymentStatus } from '@aura/contracts';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class ListOtaDeploymentsQueryDto {
  @IsOptional()
  @IsUUID()
  deviceId?: string;

  @IsOptional()
  @IsUUID()
  firmwareReleaseId?: string;

  @IsOptional()
  @IsIn(OTA_DEPLOYMENT_STATUSES)
  status?: OtaDeploymentStatus;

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

export class CreateOtaDeploymentDto {
  @IsString()
  @MaxLength(64)
  deviceId!: string;

  @IsUUID()
  firmwareReleaseId!: string;
}
