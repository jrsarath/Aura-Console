import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';

/**
 * Attaches a correlation id to every request and echoes it in `X-Request-Id`.
 *
 * Internal errors deliberately return a generic message (see `errorMiddleware`), so this id is how an
 * operator correlates a failed request in the UI with the server-side stack trace. Inbound ids are
 * honoured for tracing across a proxy but are length-capped and never trusted for authorization.
 */

const HEADER = 'x-request-id';
const MAX_INBOUND_LENGTH = 64;

export const requestContext = (req: Request, res: Response, next: NextFunction): void => {
  const inbound = req.headers[HEADER];
  const candidate = Array.isArray(inbound) ? inbound[0] : inbound;

  const requestId =
    typeof candidate === 'string' && candidate.length > 0 && candidate.length <= MAX_INBOUND_LENGTH && /^[\w.:-]+$/.test(candidate)
      ? candidate
      : randomUUID();

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  next();
};

export default requestContext;
