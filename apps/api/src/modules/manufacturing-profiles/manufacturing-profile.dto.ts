import { IsBoolean, IsIn, IsInt, IsMongoId, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import type { CommissioningMode } from '@aura/contracts';
import { Trim } from '@common/decorators/trim.decorator';
import { ValidateIfPresent } from '@common/decorators/validate-if-present.decorator';
import {
  COMMISSIONING_MODES,
  FIRMWARE_REFERENCE_PART_PATTERN,
  MATTER_DEVICE_TYPE_MAX,
  MATTER_DEVICE_TYPE_MIN,
  MATTER_PRODUCT_ID_MAX,
  MATTER_PRODUCT_ID_MIN,
  MATTER_VENDOR_ID_MAX,
  MATTER_VENDOR_ID_MIN,
  PROVISIONING_PROVIDER_MAX_LENGTH,
  PROVISIONING_PROVIDER_PATTERN,
} from '@utils/identifiers.util';

const FIRMWARE_PART_MESSAGE = 'Firmware reference parts must be a single path segment of letters, digits, dot, dash or underscore';

/**
 * Manufacturing profile request bodies.
 *
 * There is no field for commissioning credential material and there never will be: a discriminator, a
 * setup passcode, a SPAKE2+ verifier or a DAC key would turn an operator-editable configuration record
 * into a secret store. Only *modes* are accepted here, and `provisioningProvider` is an identifier that
 * a future provisioning run resolves against its own registry — never a command, a path or a script.
 */
export class FirmwareReferenceDto {
  @Trim()
  @IsString({ message: 'Firmware device is required' })
  @Matches(FIRMWARE_REFERENCE_PART_PATTERN, { message: FIRMWARE_PART_MESSAGE })
  device: string;

  @Trim()
  @IsString({ message: 'Firmware hardware revision is required' })
  @Matches(FIRMWARE_REFERENCE_PART_PATTERN, { message: FIRMWARE_PART_MESSAGE })
  hardwareRevision: string;

  @Trim()
  @IsString({ message: 'Firmware filename is required' })
  @Matches(FIRMWARE_REFERENCE_PART_PATTERN, { message: FIRMWARE_PART_MESSAGE })
  filename: string;
}

export class MatterConfigurationDto {
  @IsOptional()
  @IsInt({ message: 'Matter vendor id must be a whole number' })
  @Min(MATTER_VENDOR_ID_MIN, { message: `Matter vendor id must be between ${MATTER_VENDOR_ID_MIN} and ${MATTER_VENDOR_ID_MAX}` })
  @Max(MATTER_VENDOR_ID_MAX, { message: `Matter vendor id must be between ${MATTER_VENDOR_ID_MIN} and ${MATTER_VENDOR_ID_MAX}` })
  vendorId?: number;

  @IsOptional()
  @IsInt({ message: 'Matter product id must be a whole number' })
  @Min(MATTER_PRODUCT_ID_MIN, { message: `Matter product id must be between ${MATTER_PRODUCT_ID_MIN} and ${MATTER_PRODUCT_ID_MAX}` })
  @Max(MATTER_PRODUCT_ID_MAX, { message: `Matter product id must be between ${MATTER_PRODUCT_ID_MIN} and ${MATTER_PRODUCT_ID_MAX}` })
  productId?: number;

  @IsOptional()
  @IsInt({ message: 'Matter device type must be a whole number' })
  @Min(MATTER_DEVICE_TYPE_MIN, { message: `Matter device type must be between ${MATTER_DEVICE_TYPE_MIN} and ${MATTER_DEVICE_TYPE_MAX}` })
  @Max(MATTER_DEVICE_TYPE_MAX, { message: `Matter device type must be between ${MATTER_DEVICE_TYPE_MIN} and ${MATTER_DEVICE_TYPE_MAX}` })
  deviceType?: number;
}

export class ProfileToolingDto {
  @IsOptional()
  @IsString({ message: 'ESP-IDF version must be a string' })
  @MaxLength(40, { message: 'ESP-IDF version must be at most 40 characters' })
  espIdfVersion?: string;

  @IsOptional()
  @IsString({ message: 'ESP-Matter version must be a string' })
  @MaxLength(40, { message: 'ESP-Matter version must be at most 40 characters' })
  espMatterVersion?: string;
}

export class ProfileCommissioningDto {
  @IsOptional()
  @IsIn(COMMISSIONING_MODES, { message: `Discriminator mode must be one of ${COMMISSIONING_MODES.join(', ')}` })
  discriminatorMode?: CommissioningMode;

  @IsOptional()
  @IsIn(COMMISSIONING_MODES, { message: `Passcode mode must be one of ${COMMISSIONING_MODES.join(', ')}` })
  passcodeMode?: CommissioningMode;
}

export class CreateManufacturingProfileDto {
  @IsMongoId({ message: 'A valid product id is required' })
  productId: string;

  @IsMongoId({ message: 'A valid hardware revision id is required' })
  hardwareRevisionId: string;

  @IsString({ message: 'Profile name is required' })
  @MinLength(1, { message: 'Profile name is required' })
  @MaxLength(120, { message: 'Profile name must be at most 120 characters' })
  name: string;

  @IsOptional()
  @IsString({ message: 'Description must be a string' })
  @MaxLength(2000, { message: 'Description must be at most 2000 characters' })
  description?: string;

  @Trim()
  @IsString({ message: 'Provisioning provider is required' })
  @Matches(PROVISIONING_PROVIDER_PATTERN, {
    message: `Provisioning provider must be ${PROVISIONING_PROVIDER_MAX_LENGTH} characters or fewer, letters, digits, dot, dash or underscore (for example esptool)`,
  })
  provisioningProvider: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => FirmwareReferenceDto)
  firmwareReference?: FirmwareReferenceDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => MatterConfigurationDto)
  matter?: MatterConfigurationDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProfileToolingDto)
  tooling?: ProfileToolingDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProfileCommissioningDto)
  commissioning?: ProfileCommissioningDto;
}

/**
 * Section semantics on update: a section that is sent replaces the stored one wholesale, and an explicit
 * `null` clears it. There is no deep merge — a partially applied configuration is harder to reason about
 * than one that was written as a whole, and the UI always submits the section it edits.
 */
export class UpdateManufacturingProfileDto {
  @ValidateIfPresent()
  @IsString({ message: 'Profile name must be a string' })
  @MinLength(1, { message: 'Profile name is required' })
  @MaxLength(120, { message: 'Profile name must be at most 120 characters' })
  name?: string;

  /** `null` clears the description. */
  @IsOptional()
  @IsString({ message: 'Description must be a string' })
  @MaxLength(2000, { message: 'Description must be at most 2000 characters' })
  description?: string | null;

  @Trim()
  @ValidateIfPresent()
  @IsString({ message: 'Provisioning provider must be a string' })
  @Matches(PROVISIONING_PROVIDER_PATTERN, {
    message: `Provisioning provider must be ${PROVISIONING_PROVIDER_MAX_LENGTH} characters or fewer, letters, digits, dot, dash or underscore (for example esptool)`,
  })
  provisioningProvider?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => FirmwareReferenceDto)
  firmwareReference?: FirmwareReferenceDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => MatterConfigurationDto)
  matter?: MatterConfigurationDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProfileToolingDto)
  tooling?: ProfileToolingDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProfileCommissioningDto)
  commissioning?: ProfileCommissioningDto | null;

  @ValidateIfPresent()
  @IsBoolean({ message: 'Active must be true or false' })
  active?: boolean;
}
