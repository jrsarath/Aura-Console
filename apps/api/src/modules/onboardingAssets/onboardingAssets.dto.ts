import {
  ONBOARDING_ASSET_KINDS,
  ONBOARDING_ASSET_STATUSES,
  type OnboardingAssetKind,
  type OnboardingAssetStatus,
} from '@aura/contracts';
import { IsBoolean, IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class ListOnboardingAssetsQueryDto {
  @IsOptional()
  @IsUUID('all')
  deviceId?: string;

  @IsOptional()
  @IsIn(ONBOARDING_ASSET_KINDS)
  assetKind?: OnboardingAssetKind;

  @IsOptional()
  @IsIn(ONBOARDING_ASSET_STATUSES)
  status?: OnboardingAssetStatus;
}

export class GenerateOnboardingAssetsDto {
  @IsUUID('all')
  deviceId!: string;

  @IsOptional()
  @IsBoolean()
  isTestFixture?: boolean;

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
  @Max(4095)
  discriminator?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(99_999_998)
  passcode?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(255)
  discoveryCapabilities?: number;
}
