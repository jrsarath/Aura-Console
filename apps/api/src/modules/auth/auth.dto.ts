import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { MAX_PASSWORD_LENGTH } from '@utils/password.util';

/**
 * Request bodies for the authentication endpoints.
 *
 * The DTOs enforce shape and size only. Credential *policy* (length, denylist, similarity to the
 * account name) lives in `@utils/password.util` so that it applies identically to self-service
 * changes, admin resets and the bootstrap script.
 *
 * `validationMiddleware` rejects unknown properties, so a caller cannot smuggle extra fields such as
 * `role` into a handled request.
 */

export class LoginDto {
  @IsEmail({}, { message: 'A valid email address is required' })
  @MaxLength(320)
  email: string;

  @IsString({ message: 'Password is required' })
  @MinLength(1, { message: 'Password is required' })
  @MaxLength(MAX_PASSWORD_LENGTH)
  password: string;
}

export class ChangePasswordDto {
  @IsString({ message: 'Current password is required' })
  @MinLength(1, { message: 'Current password is required' })
  @MaxLength(MAX_PASSWORD_LENGTH)
  currentPassword: string;

  @IsString({ message: 'New password is required' })
  @MinLength(1, { message: 'New password is required' })
  @MaxLength(MAX_PASSWORD_LENGTH)
  newPassword: string;
}
