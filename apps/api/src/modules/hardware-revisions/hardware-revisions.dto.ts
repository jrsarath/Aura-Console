import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const ONE_GIB = 1_073_741_824;

export class ListHardwareRevisionsQueryDto {
  @IsOptional()
  @IsUUID()
  productId?: string;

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

export class CreateHardwareRevisionDto {
  @IsUUID()
  productId!: string;

  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/, {
    message: 'code must be 1–32 alphanumeric/._- characters',
  })
  code!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  chip?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(ONE_GIB)
  flashSize?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  partitionScheme?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  espIdfVersion?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  espMatterVersion?: string | null;
}

export class UpdateHardwareRevisionDto {
  // Included explicitly to reject mutations with 400 IMMUTABLE_FIELD
  @IsOptional()
  @IsString()
  productId?: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  chip?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(ONE_GIB)
  flashSize?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  partitionScheme?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  espIdfVersion?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  espMatterVersion?: string | null;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
