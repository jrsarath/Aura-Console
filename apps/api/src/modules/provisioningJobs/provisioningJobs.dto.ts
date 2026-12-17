import {
  AGENT_PROVIDERS,
  PROVISIONING_JOB_STATUSES,
  type AgentProvider,
  type ProvisioningJobStatus,
} from '@aura/contracts';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class CreateProvisioningJobDto {
  @IsUUID('all')
  deviceId!: string;

  @IsOptional()
  @IsUUID('all')
  manufacturingProfileId?: string;

  @IsOptional()
  @IsUUID('all')
  firmwareReleaseId?: string;

  @IsOptional()
  @IsIn(AGENT_PROVIDERS)
  providerId?: AgentProvider;
}

export class ListProvisioningJobsQueryDto {
  @IsOptional()
  @IsUUID('all')
  deviceId?: string;

  @IsOptional()
  @IsIn(PROVISIONING_JOB_STATUSES)
  status?: ProvisioningJobStatus;

  @IsOptional()
  @IsIn(AGENT_PROVIDERS)
  providerId?: AgentProvider;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  agentId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsString()
  @MaxLength(256)
  cursor?: string;
}
