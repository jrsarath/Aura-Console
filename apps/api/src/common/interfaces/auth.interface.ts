import { Request } from 'express';
import type { Capability, UserRole } from '@aura/contracts';

/**
 * Identity types for the admin API.
 *
 * `Capability`, `UserRole` and `UserStatus` are re-exported from `@aura/contracts`, which the dashboard
 * imports too — the two applications cannot drift on what a role is called. The request-scoped shapes
 * below are API-only.
 */

export type { Capability, UserRole, UserStatus } from '@aura/contracts';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface SessionContext {
  id: string;
  userId: string;
  csrfTokenHash: string;
  expiresAt: Date;
  absoluteExpiresAt: Date;
}

/** Request augmented by the session middleware. `auth` is only present once authentication passed. */
export interface AuthenticatedRequest extends Request {
  auth?: {
    user: AuthenticatedUser;
    session: SessionContext;
    capabilities: readonly Capability[];
  };
}
