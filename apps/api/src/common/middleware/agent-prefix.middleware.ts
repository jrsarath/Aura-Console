import type { ApiErrorBody } from '@aura/contracts';
import type { NextFunction, Request, Response } from 'express';
import { getRequestContext } from '@/common/http/request-context';

/**
 * Surface 4 — Manufacturing Agent API Prefix Isolation (Spec §1.3, §3.3).
 */
export function agentPrefixMiddleware(_req: Request, res: Response, _next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store');
  const requestId = getRequestContext()?.requestId;
  const body: ApiErrorBody = {
    statusCode: 401,
    error: 'Unauthorized',
    code: 'UNAUTHORIZED',
    message: 'Agent bearer authentication required',
    ...(requestId ? { requestId } : {}),
  };
  res.status(401).json(body);
}
