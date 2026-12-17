import type { Capability, UserRole } from './roles.js';

export const USER_STATUSES = ['active', 'disabled'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const AUDIT_ACTOR_TYPES = ['user', 'agent', 'device', 'system'] as const;
export type AuditActorType = (typeof AUDIT_ACTOR_TYPES)[number];

export const AUDIT_RESULTS = ['success', 'failure'] as const;
export type AuditResult = (typeof AUDIT_RESULTS)[number];

/**
 * Closed audit action taxonomy (Plan §4.4, Spec §2.2).
 * Expanded incrementally as each domain phase lands.
 */
export const AUDIT_ACTIONS = [
  // M1 Auth & Operators
  'auth.login',
  'auth.logout',
  'auth.lockout',
  'auth.passwordChange',
  'auth.sessionRevoke',
  'user.create',
  'user.update',
  'user.roleChange',
  'user.statusChange',
  'user.passwordReset',
  // M2 Audit
  'audit.export',
  // M4 Product Catalogue
  'product.create',
  'product.update',
  'product.statusChange',
  'hardwareRevision.create',
  'hardwareRevision.update',
  'hardwareRevision.statusChange',
  'manufacturingProfile.create',
  'manufacturingProfile.update',
  'manufacturingProfile.statusChange',
  // M5 Physical Units & Traceability
  'batch.create',
  'batch.update',
  'batch.transition',
  'device.create',
  'device.update',
  'device.transition',
  'device.retire',
  'device.identityRecord',
  'device.firmwareOverride',
  'device.bulkImport',
  // M7 / M14 fail-closed reserved actions
  'firmware.sign',
  'matterIdentity.issueRequested',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** Audit actions that MUST abort the operation with 503 AUDIT_UNAVAILABLE if audit persistence fails. */
export const FAIL_CLOSED_AUDIT_ACTIONS: ReadonlySet<AuditAction> = new Set<AuditAction>([
  'firmware.sign',
  'matterIdentity.issueRequested',
]);

export interface UserDto {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  lastLoginAt: string | null;
  passwordChangedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SessionInfoDto {
  id: string;
  expiresAt: string;
  absoluteExpiresAt: string;
  lastSeenAt: string;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
  current: boolean;
}

export interface AuthSessionResponse {
  user: UserDto;
  capabilities: readonly Capability[];
  session: {
    id: string;
    expiresAt: string;
    absoluteExpiresAt: string;
  };
}

export interface CreateUserResponse {
  user: UserDto;
  generatedPassword?: string;
}

export interface ResetPasswordResponse {
  user: UserDto;
  generatedPassword?: string;
}

export interface AuditLogDto {
  id: string;
  actorUserId: string | null;
  actorEmail: string | null;
  actorType: AuditActorType;
  action: AuditAction;
  result: AuditResult;
  targetType: string | null;
  targetId: string | null;
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}
