import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CAPABILITY_METADATA } from '@common/decorators/require-capability.decorator';
import { AuthenticatedRequest } from '@common/interfaces/auth.interface';
import { hasCapability } from '@utils/rbac';
import { Capability } from '@aura/contracts';
import AuditService from '@modules/audit/audit.service';

/**
 * Per-route capability gate. A route must declare a capability; an authenticated user whose role lacks
 * it gets 403 and an audit entry, so repeated probing is visible in the trail.
 *
 * Fails closed: a handler with no `@RequireCapability()` metadata is denied rather than allowed.
 */
@Injectable()
export class CapabilityGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly auditService: AuditService) {}

  public canActivate(context: ExecutionContext): boolean {
    const capability = this.reflector.getAllAndOverride<Capability | undefined>(CAPABILITY_METADATA, [context.getHandler(), context.getClass()]);

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const auth = req.auth;

    if (!auth) throw new ForbiddenException('You do not have permission to perform this action');

    if (!capability || !hasCapability(auth.user.role, capability)) {
      void this.auditService.record({
        action: 'authz.denied',
        result: 'failure',
        ...this.auditService.context(req),
        targetType: 'capability',
        targetId: capability ?? 'unspecified',
        metadata: { method: req.method, path: req.path, role: auth.user.role },
      });

      throw new ForbiddenException('You do not have permission to perform this action');
    }

    return true;
  }
}
