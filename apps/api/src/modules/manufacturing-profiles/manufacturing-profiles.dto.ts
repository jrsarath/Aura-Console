import {
  COMMISSIONING_MODES,
  CREDENTIAL_PROFILES,
  type CommissioningMode,
  type CredentialProfile,
} from '@aura/contracts';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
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

export class ProfileMatterInputDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  vendorId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  productId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(65535)
  deviceType?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  credentialProvider?: string;
}

export class ProfileToolingInputDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  espIdfVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  espMatterVersion?: string;
}

export class ProfileCommissioningInputDto {
  @IsOptional()
  @IsIn(COMMISSIONING_MODES)
  discriminatorMode?: CommissioningMode;

  @IsOptional()
  @IsIn(COMMISSIONING_MODES)
  passcodeMode?: CommissioningMode;
}

export class ProfileEspMatterInputDto {
  @IsOptional()
  @IsIn(CREDENTIAL_PROFILES)
  credentialProfile?: CredentialProfile;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  manufacturingPartitionLabel?: string;
}

export class ListManufacturingProfilesQueryDto {
  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsUUID()
  hardwareRevisionId?: string;

  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  active?: boolean;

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

export class CreateManufacturingProfileDto {
  @IsUUID()
  productId!: string;

  @IsUUID()
  hardwareRevisionId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9][a-z0-9._-]{0,63}$/, {
    message: 'provisioningProvider must be a lowercase slug (<=64 chars)',
  })
  provisioningProvider?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => FirmwareReferenceInputDto)
  firmwareReference?: FirmwareReferenceInputDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProfileMatterInputDto)
  matter?: ProfileMatterInputDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProfileToolingInputDto)
  tooling?: ProfileToolingInputDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProfileCommissioningInputDto)
  commissioning?: ProfileCommissioningInputDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProfileEspMatterInputDto)
  espMatter?: ProfileEspMatterInputDto | null;
}

export class UpdateManufacturingProfileDto {
  // Included explicitly to reject mutations with 400 IMMUTABLE_FIELD
  @IsOptional()
  @IsString()
  productId?: string;

  @IsOptional()
  @IsString()
  hardwareRevisionId?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9][a-z0-9._-]{0,63}$/, {
    message: 'provisioningProvider must be a lowercase slug (<=64 chars)',
  })
  provisioningProvider?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => FirmwareReferenceInputDto)
  firmwareReference?: FirmwareReferenceInputDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProfileMatterInputDto)
  matter?: ProfileMatterInputDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProfileToolingInputDto)
  tooling?: ProfileToolingInputDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProfileCommissioningInputDto)
  commissioning?: ProfileCommissioningInputDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProfileEspMatterInputDto)
  espMatter?: ProfileEspMatterInputDto | null;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
