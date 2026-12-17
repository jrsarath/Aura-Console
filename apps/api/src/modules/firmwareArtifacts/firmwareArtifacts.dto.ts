import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class FirmwareArtifactBuildInputDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  espIdfVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  espMatterVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  gitRevision?: string;

  @IsOptional()
  @IsDateString()
  builtAt?: string;
}

export class ListFirmwareArtifactsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  deviceTarget?: string;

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

export class ImportFirmwareArtifactDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  storageKey!: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-fA-F0-9]{64}$/, { message: 'expectedSha256 must be 64 hex characters' })
  expectedSha256?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => FirmwareArtifactBuildInputDto)
  build?: FirmwareArtifactBuildInputDto | null;
}
