import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, MinLength, Min } from 'class-validator';
import type { ProductStatus } from '@aura/contracts';
import { Trim } from '@common/decorators/trim.decorator';
import { ValidateIfPresent } from '@common/decorators/validate-if-present.decorator';
import {
  MATTER_VENDOR_ID_MAX,
  MATTER_VENDOR_ID_MIN,
  PRODUCT_CODE_MAX_LENGTH,
  PRODUCT_CODE_MIN_LENGTH,
  PRODUCT_CODE_PATTERN,
} from '@utils/identifiers.util';

/**
 * Product request bodies.
 *
 * `code` is absent from the update DTO on purpose: it is the prefix of a future public device id,
 * printed on labels and stored in audit records, so it is assigned once and never re-pointed at a
 * different family. A wrong code is fixed by creating the right product and deactivating the wrong one.
 *
 * `slug` is never accepted from a caller — it is derived from `name` at creation and then stable, since
 * it exists to be a durable address rather than a second label.
 */
export class CreateProductDto {
  @Trim()
  @IsString({ message: 'Product code is required' })
  @Matches(PRODUCT_CODE_PATTERN, {
    message: `Product code must be ${PRODUCT_CODE_MIN_LENGTH}-${PRODUCT_CODE_MAX_LENGTH} letters and digits, starting with a letter (for example AURS)`,
  })
  code: string;

  @IsString({ message: 'Product name is required' })
  @MinLength(1, { message: 'Product name is required' })
  @MaxLength(120, { message: 'Product name must be at most 120 characters' })
  name: string;

  @IsOptional()
  @IsString({ message: 'Description must be a string' })
  @MaxLength(2000, { message: 'Description must be at most 2000 characters' })
  description?: string;

  @IsOptional()
  @IsInt({ message: 'Matter vendor id must be a whole number' })
  @Min(MATTER_VENDOR_ID_MIN, { message: `Matter vendor id must be between ${MATTER_VENDOR_ID_MIN} and ${MATTER_VENDOR_ID_MAX}` })
  @Max(MATTER_VENDOR_ID_MAX, { message: `Matter vendor id must be between ${MATTER_VENDOR_ID_MIN} and ${MATTER_VENDOR_ID_MAX}` })
  matterVendorId?: number;
}

export class UpdateProductDto {
  @ValidateIfPresent()
  @IsString({ message: 'Product name must be a string' })
  @MinLength(1, { message: 'Product name is required' })
  @MaxLength(120, { message: 'Product name must be at most 120 characters' })
  name?: string;

  /** `null` clears the description. */
  @IsOptional()
  @IsString({ message: 'Description must be a string' })
  @MaxLength(2000, { message: 'Description must be at most 2000 characters' })
  description?: string | null;

  /** `null` clears the vendor id, for example when it has not been assigned yet. */
  @IsOptional()
  @IsInt({ message: 'Matter vendor id must be a whole number' })
  @Min(MATTER_VENDOR_ID_MIN, { message: `Matter vendor id must be between ${MATTER_VENDOR_ID_MIN} and ${MATTER_VENDOR_ID_MAX}` })
  @Max(MATTER_VENDOR_ID_MAX, { message: `Matter vendor id must be between ${MATTER_VENDOR_ID_MIN} and ${MATTER_VENDOR_ID_MAX}` })
  matterVendorId?: number | null;

  @ValidateIfPresent()
  @IsIn(['active', 'inactive'], { message: 'Status must be active or inactive' })
  status?: ProductStatus;
}
