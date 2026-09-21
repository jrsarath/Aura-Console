import { IsBase64, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * Firmware signing bodies.
 *
 * `firmwareId` is an opaque base64url identifier; the length cap keeps an oversized value from
 * reaching the decode step. When verifying, an explicit `signatureBase64` allows checking a `.sig`
 * produced elsewhere, and `publicKeyPem` allows checking it against a key other than the one this
 * server holds — useful during key rotation.
 */

const MAX_FIRMWARE_ID_LENGTH = 4096;
const MAX_SIGNATURE_BASE64_LENGTH = 16 * 1024;
const MAX_PUBLIC_KEY_LENGTH = 8192;

export class SignFirmwareDto {
  @IsString({ message: 'firmwareId is required' })
  @MinLength(1, { message: 'firmwareId is required' })
  @MaxLength(MAX_FIRMWARE_ID_LENGTH)
  firmwareId: string;
}

export class VerifyFirmwareDto {
  @IsString({ message: 'firmwareId is required' })
  @MinLength(1, { message: 'firmwareId is required' })
  @MaxLength(MAX_FIRMWARE_ID_LENGTH)
  firmwareId: string;

  @IsOptional()
  @IsBase64({ message: 'signatureBase64 must be base64-encoded' })
  @MaxLength(MAX_SIGNATURE_BASE64_LENGTH)
  signatureBase64?: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_PUBLIC_KEY_LENGTH)
  publicKeyPem?: string;
}
