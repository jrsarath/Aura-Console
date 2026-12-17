import type { ApiErrorBody } from '@aura/contracts';
import type { NextFunction, Request, Response } from 'express';
import type { AdminAuthenticatedRequest } from '@/common/auth/rbac';
import { getRequestContext, setRequestActor } from '@/common/http/request-context';
import type { AppConfig } from '@/config/env.schema';
import type { AuthService } from './auth.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function isOriginAllowed(req: Request, config: AppConfig): boolean {
  const origin = req.header('origin');
  if (!origin) return false;

  if (config.adminAllowedOrigins.includes(origin)) {
    return true;
  }

  const host = req.get('host');
  if (host && origin === `${req.protocol}://${host}`) {
    return true;
  }

  return false;
}

function sendJsonError(
  res: Response,
  statusCode: number,
  error: string,
  code: ApiErrorBody['code'],
  message: string,
): void {
  const requestId = getRequestContext()?.requestId;
  const body: ApiErrorBody = {
    statusCode,
    error,
    code,
    message,
    ...(requestId ? { requestId } : {}),
  };
  res.status(statusCode).json(body);
}

/**
 * Surface 3 — Admin API Prefix Middleware (Spec §1.3, §3.1).
 */
export function createAdminAuthMiddleware(authService: AuthService, config: AppConfig) {
  return async (req: AdminAuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    res.setHeader('Cache-Control', 'no-store');

    const isLoginRoute = req.method === 'POST' && (req.path === '/auth/login' || req.path === '/auth/login/');
    if (isLoginRoute) {
      const origin = req.header('origin');
      if (origin && !isOriginAllowed(req, config)) {
        sendJsonError(res, 403, 'Forbidden', 'ORIGIN_REJECTED', 'Origin is not allowed');
        return;
      }
      next();
      return;
    }

    const rawToken = (req.cookies as Record<string, string | undefined> | undefined)?.aura_session;
    if (!rawToken) {
      sendJsonError(res, 401, 'Unauthorized', 'UNAUTHORIZED', 'Operator authentication required');
      return;
    }

    let resolved;
    try {
      resolved = await authService.resolveSession(rawToken);
    } catch {
      sendJsonError(res, 401, 'Unauthorized', 'UNAUTHORIZED', 'Operator authentication required');
      return;
    }

    if (!resolved) {
      sendJsonError(res, 401, 'Unauthorized', 'UNAUTHORIZED', 'Operator authentication required');
      return;
    }

    if (!SAFE_METHODS.has(req.method)) {
      if (!isOriginAllowed(req, config)) {
        sendJsonError(res, 403, 'Forbidden', 'ORIGIN_REJECTED', 'Origin is missing or not allowed');
        return;
      }

      const csrfHeader = req.header('x-csrf-token');
      if (!authService.verifyCsrf(resolved.csrfTokenHash, csrfHeader)) {
        sendJsonError(res, 403, 'Forbidden', 'CSRF_INVALID', 'Invalid or missing CSRF token');
        return;
      }
    }

    req.operator = resolved.operator;
    setRequestActor({
      type: 'user',
      id: resolved.operator.userId,
      email: resolved.operator.email,
      role: resolved.operator.role,
      sessionId: resolved.operator.sessionId,
    });

    next();
  };
}
