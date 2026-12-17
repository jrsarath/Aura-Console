import { AsyncLocalStorage } from 'node:async_hooks';
import { isRequestId, REQUEST_ID_HEADER } from '@aura/contracts';
import type { NextFunction, Request, Response } from 'express';
import { generateUuidV7 } from '@/common/utils/id';

export interface RequestActor {
  type: 'user' | 'agent' | 'device' | 'system';
  id?: string;
  email?: string;
  role?: string;
  sessionId?: string;
}

export interface RequestContext {
  requestId: string;
  ip: string;
  userAgent: string;
  actor?: RequestActor;
}

const storage = new AsyncLocalStorage<RequestContext>();

export function getRequestContext(): RequestContext | undefined {
  return storage.getStore();
}

export function setRequestActor(actor: RequestActor): void {
  const ctx = storage.getStore();
  if (ctx) {
    ctx.actor = actor;
  }
}

/**
 * Resolves client IP using Express's evaluated `req.ip` only (honouring TRUST_PROXY, Spec §3.5).
 */
export function clientIp(req: Request): string {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export function requestContextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const inbound = req.header(REQUEST_ID_HEADER);
  const requestId = isRequestId(inbound) ? inbound : generateUuidV7();
  const userAgent = (req.header('user-agent') ?? '').slice(0, 512);

  res.setHeader('X-Request-Id', requestId);

  storage.run(
    {
      requestId,
      ip: clientIp(req),
      userAgent,
    },
    () => next(),
  );
}
