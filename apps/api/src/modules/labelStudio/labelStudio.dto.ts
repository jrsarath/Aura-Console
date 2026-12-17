import { LABEL_TEMPLATE_STATUSES, type LabelTemplateStatus } from '@aura/contracts';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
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

const TEMPLATE_ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,63}$/;

export class CreateLabelTemplateDto {
  @IsString()
  @Matches(TEMPLATE_ID_PATTERN, {
    message: 'templateId must match ^[a-z0-9][a-z0-9-]{1,63}$',
  })
  templateId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsNumber()
  @Min(5)
  @Max(500)
  widthMm!: number;

  @IsNumber()
  @Min(5)
  @Max(500)
  heightMm!: number;

  @IsString()
  @MinLength(10)
  svgContent!: string;

  @IsOptional()
  @IsIn(LABEL_TEMPLATE_STATUSES)
  status?: LabelTemplateStatus;
}

export class UpdateLabelTemplateDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(5)
  @Max(500)
  widthMm?: number;

  @IsOptional()
  @IsNumber()
  @Min(5)
  @Max(500)
  heightMm?: number;

  @IsString()
  @MinLength(10)
  svgContent!: string;

  @IsOptional()
  @IsIn(LABEL_TEMPLATE_STATUSES)
  status?: LabelTemplateStatus;
}

export class UpdateLabelTemplateStatusDto {
  @IsIn(LABEL_TEMPLATE_STATUSES)
  status!: LabelTemplateStatus;
}

export class PreviewLabelDto {
  @IsString()
  @MinLength(10)
  svgContent!: string;

  @IsOptional()
  @IsUUID('all')
  deviceId?: string;
}

export class CreateLabelPrintJobDto {
  @IsUUID('all')
  deviceId!: string;

  @IsString()
  @Matches(TEMPLATE_ID_PATTERN)
  templateId!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  templateVersion?: number;

  @IsOptional()
  @IsBoolean()
  allowTestFixture?: boolean;
}

export class BatchLayoutDto {
  @IsInt()
  @Min(1)
  @Max(10)
  columns!: number;

  @IsInt()
  @Min(1)
  @Max(20)
  rows!: number;

  @IsNumber()
  @Min(0)
  @Max(50)
  gapMm!: number;
}

export class BatchLabelPrintDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  deviceIds!: string[];

  @IsString()
  @Matches(TEMPLATE_ID_PATTERN)
  templateId!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  templateVersion?: number;

  @IsOptional()
  @IsBoolean()
  allowTestFixture?: boolean;

  @ValidateNested()
  @Type(() => BatchLayoutDto)
  layout!: BatchLayoutDto;
}

export class ListLabelPrintJobsQueryDto {
  @IsOptional()
  @IsUUID('all')
  deviceId?: string;
}
