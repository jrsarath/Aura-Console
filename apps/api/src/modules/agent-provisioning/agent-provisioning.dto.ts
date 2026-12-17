import {
  AGENT_PROVIDERS,
  AGENT_REPORTABLE_ERROR_CODES,
  CREDENTIAL_PROFILES,
  MANUFACTURING_CUSTODY_TYPES,
  VERIFICATION_LADDER_STATUSES,
  type AgentProvider,
  type AgentReportableErrorCode,
  type CredentialProfile,
  type ManufacturingCustodyType,
  type VerificationLadderStatus,
} from '@aura/contracts';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class ClaimNextJobDto {
  @IsOptional()
  @IsIn(AGENT_PROVIDERS)
  providerId?: AgentProvider;
}

export class HardwareIdentityInputDto {
  @IsOptional()
  @IsString()
  @MaxLength(32)
  macAddress?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  efuseId?: string | null;
}

export class VerificationStepInputDto {
  @IsString()
  @MaxLength(128)
  step!: string;

  @IsBoolean()
  ok!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  detail?: string;
}

export class VerificationInputDto {
  @IsIn(VERIFICATION_LADDER_STATUSES)
  status!: VerificationLadderStatus;

  @IsString()
  @MaxLength(128)
  method!: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  detail?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VerificationStepInputDto)
  steps?: VerificationStepInputDto[];
}

export class AttestationInputDto {
  @IsIn(['development', 'none'])
  kind!: 'development' | 'none';

  @IsString()
  @MaxLength(128)
  reference!: string;
}

export class TargetInputDto {
  @IsString()
  @MaxLength(64)
  agentId!: string;

  @IsString()
  @MaxLength(128)
  targetId!: string;

  @IsString()
  @MaxLength(32)
  connectionType!: string;

  @IsString()
  @MaxLength(128)
  connectionLabel!: string;
}

export class ArtifactRefInputDto {
  @IsString()
  @MaxLength(64)
  type!: string;

  @IsString()
  @MaxLength(128)
  reference!: string;

  @IsInt()
  @Min(0)
  sizeBytes!: number;

  @IsString()
  @MaxLength(64)
  sha256!: string;
}

export class ManufacturingEvidenceInputDto {
  @IsIn(CREDENTIAL_PROFILES)
  credentialProfile!: CredentialProfile;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  toolVersion?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  vendorId?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  productId?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  deviceType?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  manufacturingPartitionLabel?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  credentialReference?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  commissioningDataReference?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  artifactReference?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => AttestationInputDto)
  attestation?: AttestationInputDto | null;

  @IsOptional()
  @IsIn(MANUFACTURING_CUSTODY_TYPES)
  custody?: ManufacturingCustodyType;

  @ValidateNested()
  @Type(() => VerificationInputDto)
  verification!: VerificationInputDto;

  @IsOptional()
  @IsObject()
  toolchain?: Record<string, unknown> | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => TargetInputDto)
  target?: TargetInputDto | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ArtifactRefInputDto)
  artifacts?: ArtifactRefInputDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => HardwareIdentityInputDto)
  preWriteIdentity?: HardwareIdentityInputDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => HardwareIdentityInputDto)
  postWriteIdentity?: HardwareIdentityInputDto | null;
}

export class ReportJobResultDto {
  @IsString()
  @MaxLength(64)
  provider!: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => HardwareIdentityInputDto)
  hardwareIdentity?: HardwareIdentityInputDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => ManufacturingEvidenceInputDto)
  manufacturing?: ManufacturingEvidenceInputDto;

  @IsOptional()
  @IsObject()
  summary?: Record<string, unknown>;
}

export class FailedManufacturingContextDto {
  @IsIn(CREDENTIAL_PROFILES)
  credentialProfile!: CredentialProfile;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  toolVersion?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  vendorId?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  productId?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  deviceType?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  manufacturingPartitionLabel?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  credentialReference?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  commissioningDataReference?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  artifactReference?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => AttestationInputDto)
  attestation?: AttestationInputDto | null;

  @IsOptional()
  @IsIn(MANUFACTURING_CUSTODY_TYPES)
  custody?: ManufacturingCustodyType;

  @IsOptional()
  @ValidateNested()
  @Type(() => VerificationInputDto)
  verification?: VerificationInputDto;

  @IsOptional()
  @IsObject()
  toolchain?: Record<string, unknown> | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => TargetInputDto)
  target?: TargetInputDto | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ArtifactRefInputDto)
  artifacts?: ArtifactRefInputDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => HardwareIdentityInputDto)
  preWriteIdentity?: HardwareIdentityInputDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => HardwareIdentityInputDto)
  postWriteIdentity?: HardwareIdentityInputDto | null;
}

export class ReportJobFailureDto {
  @IsIn(AGENT_REPORTABLE_ERROR_CODES)
  errorCode!: AgentReportableErrorCode;

  @IsString()
  @MaxLength(512)
  message!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  diagnostics?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  provider?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => FailedManufacturingContextDto)
  manufacturing?: FailedManufacturingContextDto;
}
