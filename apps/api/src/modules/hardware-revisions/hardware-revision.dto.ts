import { IsBoolean, IsInt, IsMongoId, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { Trim } from '@common/decorators/trim.decorator';
import { ValidateIfPresent } from '@common/decorators/validate-if-present.decorator';
import {
  CHIP_MAX_LENGTH,
  CHIP_PATTERN,
  FLASH_SIZE_MAX_BYTES,
  FLASH_SIZE_MIN_BYTES,
  HARDWARE_REVISION_CODE_MAX_LENGTH,
  HARDWARE_REVISION_CODE_PATTERN,
} from '@utils/identifiers.util';

const FLASH_SIZE_MESSAGE = `Flash size must be between ${FLASH_SIZE_MIN_BYTES} and ${FLASH_SIZE_MAX_BYTES} bytes`;

/**
 * Hardware revision request bodies.
 *
 * `productId` and `code` are create-only. A revision is referenced by manufacturing profiles and by the
 * firmware tree (`firmwares/<device>/<revision>/`), so moving it to another product or renaming it would
 * silently re-point both. A design change is a new revision.
 *
 * `flashSize` is in bytes and is validated as an integer — no string coercion, so `"4194304"` is a 400
 * rather than a value that happens to work.
 */
export class CreateHardwareRevisionDto {
  @IsMongoId({ message: 'A valid product id is required' })
  productId: string;

  @Trim()
  @IsString({ message: 'Revision code is required' })
  @Matches(HARDWARE_REVISION_CODE_PATTERN, {
    message: `Revision code must be 1-${HARDWARE_REVISION_CODE_MAX_LENGTH} characters of letters, digits, dot, dash or underscore (for example REV-A)`,
  })
  code: string;

  @IsOptional()
  @IsString({ message: 'Revision name must be a string' })
  @MaxLength(120, { message: 'Revision name must be at most 120 characters' })
  name?: string;

  @Trim()
  @IsString({ message: 'Chip is required' })
  @Matches(CHIP_PATTERN, {
    message: `Chip must be 1-${CHIP_MAX_LENGTH} characters of letters, digits, dot, dash or underscore (for example ESP32-C6)`,
  })
  chip: string;

  @IsOptional()
  @IsInt({ message: 'Flash size must be a whole number of bytes' })
  @Min(FLASH_SIZE_MIN_BYTES, { message: FLASH_SIZE_MESSAGE })
  @Max(FLASH_SIZE_MAX_BYTES, { message: FLASH_SIZE_MESSAGE })
  flashSize?: number;

  @IsOptional()
  @IsString({ message: 'Partition scheme must be a string' })
  @MaxLength(64, { message: 'Partition scheme must be at most 64 characters' })
  partitionScheme?: string;

  @IsOptional()
  @IsString({ message: 'ESP-IDF version must be a string' })
  @MaxLength(40, { message: 'ESP-IDF version must be at most 40 characters' })
  espIdfVersion?: string;

  @IsOptional()
  @IsString({ message: 'ESP-Matter version must be a string' })
  @MaxLength(40, { message: 'ESP-Matter version must be at most 40 characters' })
  espMatterVersion?: string;
}

export class UpdateHardwareRevisionDto {
  /** `null` clears the name. */
  @IsOptional()
  @IsString({ message: 'Revision name must be a string' })
  @MaxLength(120, { message: 'Revision name must be at most 120 characters' })
  name?: string | null;

  @Trim()
  @ValidateIfPresent()
  @IsString({ message: 'Chip must be a string' })
  @Matches(CHIP_PATTERN, {
    message: `Chip must be 1-${CHIP_MAX_LENGTH} characters of letters, digits, dot, dash or underscore (for example ESP32-C6)`,
  })
  chip?: string;

  /** `null` clears the flash size when it is not known yet. */
  @IsOptional()
  @IsInt({ message: 'Flash size must be a whole number of bytes' })
  @Min(FLASH_SIZE_MIN_BYTES, { message: FLASH_SIZE_MESSAGE })
  @Max(FLASH_SIZE_MAX_BYTES, { message: FLASH_SIZE_MESSAGE })
  flashSize?: number | null;

  @IsOptional()
  @IsString({ message: 'Partition scheme must be a string' })
  @MaxLength(64, { message: 'Partition scheme must be at most 64 characters' })
  partitionScheme?: string | null;

  @IsOptional()
  @IsString({ message: 'ESP-IDF version must be a string' })
  @MaxLength(40, { message: 'ESP-IDF version must be at most 40 characters' })
  espIdfVersion?: string | null;

  @IsOptional()
  @IsString({ message: 'ESP-Matter version must be a string' })
  @MaxLength(40, { message: 'ESP-Matter version must be at most 40 characters' })
  espMatterVersion?: string | null;

  @ValidateIfPresent()
  @IsBoolean({ message: 'Active must be true or false' })
  active?: boolean;
}
