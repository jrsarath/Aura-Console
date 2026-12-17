import {
  CREDENTIAL_PROFILES,
  MATTER_IDENTITY_STATUSES,
  type CredentialProfile,
  type MatterIdentityStatus,
} from '@aura/contracts';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class ListMatterIdentitiesQueryDto {
  @IsOptional()
  @IsUUID('all')
  deviceId?: string;

  @IsOptional()
  @IsIn(MATTER_IDENTITY_STATUSES)
  status?: MatterIdentityStatus;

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

export class RegisterMatterIdentityDto {
  @IsUUID('all')
  deviceId!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  vendorId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  productId?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  deviceType?: number;

  @IsOptional()
  @IsBoolean()
  supersedeCurrent?: boolean;
}

export class UpdateMatterIdentityDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  vendorId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  productId?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  deviceType?: number;
}

export class IssueMatterIdentityDto {
  @IsIn(CREDENTIAL_PROFILES)
  provider!: CredentialProfile;
}

export class RevokeMatterIdentityDto {
  @IsOptional()
  @IsString()
  @MaxLength(512)
  reason?: string;
}
