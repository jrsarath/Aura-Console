import type { UserDto, UserRole, UserStatus } from '@aura/contracts';
import type { PublicUserRow } from './users.schema';

export function mapUserRowToDto(row: PublicUserRow): UserDto {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role as UserRole,
    status: row.status as UserStatus,
    lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
    passwordChangedAt: row.passwordChangedAt ? row.passwordChangedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
