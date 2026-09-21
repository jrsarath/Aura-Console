import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { USER_ROLES } from '@utils/rbac';
import { MAX_PASSWORD_LENGTH } from '@utils/password.util';

/**
 * Operator account management bodies. Roles are constrained to the known set here so an unknown role
 * never reaches the service layer, and `status` is limited to the two documented states.
 */

export class CreateUserDto {
  @IsEmail({}, { message: 'A valid email address is required' })
  @MaxLength(320)
  email: string;

  @IsString({ message: 'Name is required' })
  @MinLength(1, { message: 'Name is required' })
  @MaxLength(120)
  name: string;

  @IsIn(USER_ROLES as unknown as string[], { message: 'Role must be one of admin, operator or viewer' })
  role: 'admin' | 'operator' | 'viewer';

  @IsString({ message: 'Password is required' })
  @MinLength(1, { message: 'Password is required' })
  @MaxLength(MAX_PASSWORD_LENGTH)
  password: string;
}

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsIn(USER_ROLES as unknown as string[], { message: 'Role must be one of admin, operator or viewer' })
  role?: 'admin' | 'operator' | 'viewer';

  @IsOptional()
  @IsIn(['active', 'disabled'], { message: 'Status must be active or disabled' })
  status?: 'active' | 'disabled';
}

export class ResetUserPasswordDto {
  @IsString({ message: 'New password is required' })
  @MinLength(1, { message: 'New password is required' })
  @MaxLength(MAX_PASSWORD_LENGTH)
  newPassword: string;
}
