import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuditActor } from '@modules/audit/audit.service';

/**
 * Injects the audit actor (or any other piece of the resolved identity) into a handler.
 *
 * The session middleware already attached `req.auth`; this decorator exists so controllers never have
 * to cast the request. `unknown` is returned rather than `never` so a missing session is visible at
 * runtime instead of being silently typed away.
 */
export const Auth = createParamDecorator((selection: 'user' | 'session' | 'capabilities' | 'actor' | undefined, context: ExecutionContext) => {
  const req = context.switchToHttp().getRequest<{ auth?: { user?: unknown; session?: unknown; capabilities?: readonly string[] } }>();
  const auth = req?.auth;
  if (!auth) return undefined;

  if (selection === 'user') return auth.user;
  if (selection === 'session') return auth.session;
  if (selection === 'capabilities') return auth.capabilities;
  if (selection === 'actor') {
    const user = auth.user as { id?: string; email?: string } | undefined;
    return user ? ({ id: user.id, email: user.email } as AuditActor) : null;
  }

  return auth;
});
