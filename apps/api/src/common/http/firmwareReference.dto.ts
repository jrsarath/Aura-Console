import { IsString, MaxLength, MinLength } from 'class-validator';

/** All-or-nothing legacy OTA firmware reference (Spec §2.3, §2.4). */
export class FirmwareReferenceInputDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  device!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  hardwareRevision!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  filename!: string;
}
