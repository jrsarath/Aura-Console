import { IsString, MaxLength, MinLength } from 'class-validator';

export class SignFirmwareDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1024)
  storageKey!: string;
}

export class VerifyFirmwareDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1024)
  storageKey!: string;
}
