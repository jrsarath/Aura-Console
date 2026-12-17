import type { ApiErrorBody } from '@aura/contracts';
import type { NextFunction, Request, Response } from 'express';
import { getRequestContext, setRequestActor } from '@/common/http/request-context';
import type { AgentCredentialsService, AuthenticatedAgent } from './agent-credentials.service';

export type AgentAuthenticatedRequest = Request & {
  agent?: AuthenticatedAgent;
};

function sendUniformUnauthorized(res: Response): void {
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

/**
 * Surface 4 — Manufacturing Agent API Bearer Auth Middleware (Spec §1.3, §3.3).
 * Completely isolated from operator session/CSRF/RBAC. Uniform 401 for all failure modes.
 */
export function createAgentAuthMiddleware(agentCredentialsService: AgentCredentialsService) {
  return async (req: AgentAuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    res.setHeader('Cache-Control', 'no-store');

    const header = req.header('authorization');
    if (!header || !header.startsWith('Bearer ')) {
      sendUniformUnauthorized(res);
      return;
    }

    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      sendUniformUnauthorized(res);
      return;
    }

    let agent: AuthenticatedAgent | null = null;
    try {
      agent = await agentCredentialsService.authenticateBearer(token);
    } catch {
      sendUniformUnauthorized(res);
      return;
    }

    if (!agent) {
      sendUniformUnauthorized(res);
      return;
    }

    req.agent = agent;
    setRequestActor({
      type: 'agent',
      id: agent.credentialId,
      email: agent.agentId,
    });

    next();
  };
}
