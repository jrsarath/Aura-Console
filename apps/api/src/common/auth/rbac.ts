import { roleHasCapability, type Capability, type UserRole } from '@aura/contracts';
import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ApiException } from '@/common/errors/api-exception';

export interface AuthenticatedOperator {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  capabilities: readonly Capability[];
  sessionId: string;
  sessionExpiresAt: Date;
  sessionAbsoluteExpiresAt: Date;
}

export type AdminAuthenticatedRequest = Request & {
  operator?: AuthenticatedOperator;
};

export const CAPABILITY_META_KEY = 'aura:capability';
export const PUBLIC_ADMIN_META_KEY = 'aura:public-admin';
export const AUTHENTICATED_ONLY_META_KEY = 'aura:authenticated-only';

export const RequireCapability = (capability: Capability) => SetMetadata(CAPABILITY_META_KEY, capability);
export const AuthenticatedOnly = () => SetMetadata(AUTHENTICATED_ONLY_META_KEY, true);
export const PublicAdminRoute = () => SetMetadata(PUBLIC_ADMIN_META_KEY, true);

/**
 * Global RBAC guard for /api/admin/** routes (Spec §3.2).
 * Fails closed with 403 if an admin route omits capability metadata.
 */
@Injectable()
export class CapabilityGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AdminAuthenticatedRequest>();
    const url = req.originalUrl || req.url || '';

    if (!url.startsWith('/api/admin')) {
      return true;
    }

    const targets = [context.getHandler(), context.getClass()];

    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_ADMIN_META_KEY, targets)) {
      return true;
    }

    const operator = req.operator;
    if (!operator) {
      throw new ApiException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Operator authentication required');
    }

    if (this.reflector.getAllAndOverride<boolean>(AUTHENTICATED_ONLY_META_KEY, targets)) {
      return true;
    }

    const required = this.reflector.getAllAndOverride<Capability | undefined>(CAPABILITY_META_KEY, targets);
    if (!required) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'FORBIDDEN',
        'Route is missing capability metadata and failed closed',
      );
    }

    if (!roleHasCapability(operator.role, required)) {
      throw new ApiException(HttpStatus.FORBIDDEN, 'FORBIDDEN', `Missing required capability: ${required}`);
    }

    return true;
  }
}
