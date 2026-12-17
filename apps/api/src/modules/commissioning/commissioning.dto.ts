import { COMMISSIONING_SESSION_STATUSES, type CommissioningSessionStatus } from '@aura/contracts';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class ListCommissioningSessionsQueryDto {
  @IsOptional()
  @IsUUID('all')
  deviceId?: string;

  @IsOptional()
  @IsIn(COMMISSIONING_SESSION_STATUSES)
  status?: CommissioningSessionStatus;
}

export class CreateCommissioningSessionDto {
  @IsUUID('all')
  deviceId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  controllerId?: string;
}

export class RecordCommissioningResultDto {
  @IsIn(['succeeded', 'failed', 'outcome_unknown'])
  outcome!: 'succeeded' | 'failed' | 'outcome_unknown';

  @IsOptional()
  @IsString()
  @MaxLength(128)
  fabricReference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  nodeReference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  errorCode?: string;
}

export class ReconcileCommissioningSessionDto {
  @IsIn(['succeeded', 'failed'])
  outcome!: 'succeeded' | 'failed';

  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  notes!: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  fabricReference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  nodeReference?: string;
}
