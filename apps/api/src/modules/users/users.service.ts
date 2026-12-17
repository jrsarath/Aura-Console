import {
  PAGINATION_DEFAULT_LIMIT,
  PAGINATION_MAX_LIMIT,
  type CreateUserResponse,
  type PaginatedResponse,
  type ResetPasswordResponse,
  type UserDto,
  type UserRole,
  type UserStatus,
} from '@aura/contracts';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '@/common/errors/api-exception';
import { generateUuidV7 } from '@/common/utils/id';
import { DatabaseService } from '@/infrastructure/database/database.service';
import { decodeCursor, encodeCursor } from '@/infrastructure/database/helpers';
import { AuditService } from '@/modules/audit/audit.service';
import { AuthRepository } from '@/modules/auth/auth.repository';
import { mapUserRowToDto } from './users.mapper';
import { computeLockoutDurationMs, UsersPolicy } from './users.policy';
import { UsersRepository } from './users.repository';

@Injectable()
export class UsersService {
  constructor(
    private readonly database: DatabaseService,
    private readonly usersRepository: UsersRepository,
    private readonly authRepository: AuthRepository,
    private readonly usersPolicy: UsersPolicy,
    private readonly auditService: AuditService,
  ) {}

  async findById(id: string): Promise<UserDto | null> {
    const row = await this.usersRepository.findById(id);
    return row ? mapUserRowToDto(row) : null;
  }

  async findWithAuthByEmail(email: string) {
    return this.usersRepository.findWithAuthByEmail(email);
  }

  async list(params: { limit?: number; cursor?: string }): Promise<PaginatedResponse<UserDto>> {
    const limit = Math.min(Math.max(params.limit ?? PAGINATION_DEFAULT_LIMIT, 1), PAGINATION_MAX_LIMIT);
    const cursor = params.cursor ? decodeCursor(params.cursor) : undefined;
    if (params.cursor && !cursor) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Invalid pagination cursor');
    }

    const rows = await this.usersRepository.list(limit + 1, cursor ?? undefined);
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];

    return {
      items: pageRows.map(mapUserRowToDto),
      nextCursor: hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
    };
  }

  async create(input: {
    email: string;
    name: string;
    role: UserRole;
    password?: string;
  }): Promise<CreateUserResponse> {
    const email = input.email.trim().toLowerCase();
    const name = input.name.trim();
    const generated = input.password === undefined;
    const plaintext = input.password ?? this.usersPolicy.generatePassword(32);

    this.usersPolicy.assertPasswordPolicy(plaintext, { email, name });
    const passwordHash = await this.usersPolicy.hashPassword(plaintext);

    const now = new Date();
    const created = await this.usersRepository.create({
      id: generateUuidV7(),
      email,
      name,
      passwordHash,
      role: input.role,
      status: 'active',
      passwordChangedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    const dto = mapUserRowToDto(created);
    await this.auditService.record({
      action: 'user.create',
      result: 'success',
      targetType: 'user',
      targetId: dto.id,
      metadata: { email: dto.email, role: dto.role, generatedPassword: generated },
    });

    return {
      user: dto,
      ...(generated ? { generatedPassword: plaintext } : {}),
    };
  }

  async update(
    targetId: string,
    actorUserId: string,
    input: { name?: string; role?: UserRole; status?: UserStatus },
  ): Promise<UserDto> {
    const existing = await this.findById(targetId);
    if (!existing) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Operator not found');
    }

    const roleChanging = input.role !== undefined && input.role !== existing.role;
    const statusChanging = input.status !== undefined && input.status !== existing.status;

    if (targetId === actorUserId && (roleChanging || input.status === 'disabled')) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'SELF_MODIFICATION_FORBIDDEN',
        'Cannot change your own role or disable your own account',
      );
    }

    const losingActiveAdmin =
      existing.role === 'admin' &&
      existing.status === 'active' &&
      ((roleChanging && input.role !== 'admin') || input.status === 'disabled');

    const updated = await this.database.tx(async (tx) => {
      if (losingActiveAdmin) {
        const activeAdmins = await this.usersRepository.countActiveAdmins(tx);
        if (activeAdmins <= 1) {
          throw new ApiException(
            HttpStatus.CONFLICT,
            'LAST_ADMIN_PROTECTED',
            'Cannot demote or disable the last active administrator',
          );
        }
      }

      const row = await this.usersRepository.updateById(
        targetId,
        {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.role !== undefined ? { role: input.role } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          updatedAt: new Date(),
        },
        tx,
      );

      if (roleChanging || statusChanging) {
        await this.authRepository.revokeAllForUser(targetId, undefined, tx);
      }

      return row;
    });

    const dto = mapUserRowToDto(updated);
    if (roleChanging) {
      await this.auditService.record({
        action: 'user.roleChange',
        result: 'success',
        targetType: 'user',
        targetId: dto.id,
        metadata: { from: existing.role, to: dto.role },
      });
    }
    if (statusChanging) {
      await this.auditService.record({
        action: 'user.statusChange',
        result: 'success',
        targetType: 'user',
        targetId: dto.id,
        metadata: { from: existing.status, to: dto.status },
      });
    }
    if (!roleChanging && !statusChanging) {
      await this.auditService.record({
        action: 'user.update',
        result: 'success',
        targetType: 'user',
        targetId: dto.id,
        metadata: { name: dto.name },
      });
    }

    return dto;
  }

  async resetPassword(targetId: string, newPassword?: string): Promise<ResetPasswordResponse> {
    const existing = await this.findById(targetId);
    if (!existing) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Operator not found');
    }

    const generated = newPassword === undefined;
    const plaintext = newPassword ?? this.usersPolicy.generatePassword(32);
    this.usersPolicy.assertPasswordPolicy(plaintext, { email: existing.email, name: existing.name });
    const passwordHash = await this.usersPolicy.hashPassword(plaintext);

    const updated = await this.database.tx(async (tx) => {
      const now = new Date();
      const row = await this.usersRepository.updateById(
        targetId,
        {
          passwordHash,
          failedLoginAttempts: 0,
          lockedUntil: null,
          passwordChangedAt: now,
          updatedAt: now,
        },
        tx,
      );
      await this.authRepository.revokeAllForUser(targetId, undefined, tx);
      return row;
    });

    const dto = mapUserRowToDto(updated);
    await this.auditService.record({
      action: 'user.passwordReset',
      result: 'success',
      targetType: 'user',
      targetId: dto.id,
      metadata: { generatedPassword: generated },
    });

    return {
      user: dto,
      ...(generated ? { generatedPassword: plaintext } : {}),
    };
  }

  async changeOwnPassword(
    userId: string,
    currentSessionId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.usersRepository.findWithAuthById(userId);
    if (!user) {
      throw new ApiException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Operator not found');
    }

    const valid = await this.usersPolicy.verifyPassword(currentPassword, user.passwordHash);
    if (!valid) {
      await this.auditService.record({
        action: 'auth.passwordChange',
        result: 'failure',
        targetType: 'user',
        targetId: user.id,
        metadata: { reason: 'current_password_mismatch' },
      });
      throw new ApiException(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Current password is incorrect');
    }

    this.usersPolicy.assertPasswordPolicy(newPassword, { email: user.email, name: user.name });
    const passwordHash = await this.usersPolicy.hashPassword(newPassword);

    await this.database.tx(async (tx) => {
      const now = new Date();
      await this.usersRepository.updateById(
        user.id,
        {
          passwordHash,
          passwordChangedAt: now,
          updatedAt: now,
        },
        tx,
      );
      await this.authRepository.revokeAllForUser(user.id, currentSessionId, tx);
    });

    await this.auditService.record({
      action: 'auth.passwordChange',
      result: 'success',
      targetType: 'user',
      targetId: user.id,
    });
  }

  async authenticate(email: string, password: string): Promise<UserDto> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.usersRepository.findWithAuthByEmail(normalizedEmail);
    const now = new Date();

    if (!user) {
      await this.usersPolicy.verifyDummyPassword(password);
      await this.auditService.record({
        action: 'auth.login',
        result: 'failure',
        actorType: 'user',
        actorEmail: normalizedEmail,
        metadata: { reason: 'unknown_account' },
      });
      throw new ApiException(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    if (user.status !== 'active' || (user.lockedUntil && user.lockedUntil > now)) {
      await this.usersPolicy.verifyDummyPassword(password);
      await this.auditService.record({
        action: 'auth.login',
        result: 'failure',
        actorType: 'user',
        actorUserId: user.id,
        actorEmail: user.email,
        targetType: 'user',
        targetId: user.id,
        metadata: { reason: user.status !== 'active' ? 'disabled' : 'locked' },
      });
      throw new ApiException(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const valid = await this.usersPolicy.verifyPassword(password, user.passwordHash);
    if (!valid) {
      const nextFailures = user.failedLoginAttempts + 1;
      const lockMs = computeLockoutDurationMs(nextFailures);
      const lockedUntil = lockMs > 0 ? new Date(now.getTime() + lockMs) : null;

      await this.usersRepository.updateById(user.id, {
        failedLoginAttempts: nextFailures,
        lockedUntil,
        updatedAt: now,
      });

      await this.auditService.record({
        action: 'auth.login',
        result: 'failure',
        actorType: 'user',
        actorUserId: user.id,
        actorEmail: user.email,
        targetType: 'user',
        targetId: user.id,
        metadata: { consecutiveFailures: nextFailures },
      });

      if (lockedUntil) {
        await this.auditService.record({
          action: 'auth.lockout',
          result: 'failure',
          actorType: 'user',
          actorUserId: user.id,
          actorEmail: user.email,
          targetType: 'user',
          targetId: user.id,
          metadata: { consecutiveFailures: nextFailures, lockoutSeconds: Math.round(lockMs / 1000) },
        });
      }

      throw new ApiException(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const updatedHash = this.usersPolicy.needsPasswordRehash(user.passwordHash)
      ? await this.usersPolicy.hashPassword(password)
      : undefined;

    const updated = await this.usersRepository.updateById(user.id, {
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: now,
      ...(updatedHash ? { passwordHash: updatedHash } : {}),
      updatedAt: now,
    });

    return mapUserRowToDto(updated);
  }

  async upsertCliOperator(input: {
    email: string;
    name: string;
    role: UserRole;
    password?: string;
    update: boolean;
  }): Promise<{ user: UserDto; generatedPassword?: string; created: boolean }> {
    const email = input.email.trim().toLowerCase();
    const existing = await this.usersRepository.findWithAuthByEmail(email);

    if (!existing) {
      const res = await this.create({
        email,
        name: input.name,
        role: input.role,
        password: input.password,
      });
      return { ...res, created: true };
    }

    if (!input.update) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'CONFLICT_DUPLICATE',
        `Operator ${email} already exists (pass --update to modify)`,
      );
    }

    const generated = input.password === undefined;
    const plaintext = input.password ?? this.usersPolicy.generatePassword(32);
    this.usersPolicy.assertPasswordPolicy(plaintext, { email, name: input.name });
    const passwordHash = await this.usersPolicy.hashPassword(plaintext);

    const updated = await this.database.tx(async (tx) => {
      const now = new Date();
      const row = await this.usersRepository.updateById(
        existing.id,
        {
          name: input.name.trim(),
          role: input.role,
          status: 'active',
          passwordHash,
          failedLoginAttempts: 0,
          lockedUntil: null,
          passwordChangedAt: now,
          updatedAt: now,
        },
        tx,
      );
      await this.authRepository.revokeAllForUser(existing.id, undefined, tx);
      return row;
    });

    return {
      user: mapUserRowToDto(updated),
      ...(generated ? { generatedPassword: plaintext } : {}),
      created: false,
    };
  }
}
