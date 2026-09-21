import { ArgumentsHost, Catch, ExceptionFilter, HttpException as NestHttpException, HttpStatus } from '@nestjs/common';
import { Request, Response } from 'express';
import { HttpException } from '@common/exceptions/http.exception';
import { logger } from '@utils/logger';

/**
 * The error handler decides what a client is allowed to learn.
 *
 * Only errors raised deliberately carry a status, so only those may describe themselves; everything
 * else becomes a generic 500 with the detail confined to the server log. This replaces the Express
 * `errorMiddleware` of the same name and keeps its contract exactly:
 *
 * - status comes from the error when it is an integer inside 400..599, otherwise 500
 * - the body is `{ message, requestId? }`, with `requestId` omitted when the request was not tagged
 * - 5xx logs the stack, 4xx logs a warning, and both include the request id
 * - when the response has already been partially written (a stream failed mid-flight) the error is
 *   handed to the framework's default handler instead of attempting a second set of headers
 *
 * Nest's own `HttpException` is understood as well, so framework-thrown errors (400 from the global
 * validation pipe, for instance) keep their intended status rather than degrading to 500.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  public catch(error: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    try {
      const status = resolveStatus(error);
      const requestId = req?.requestId;
      const message = resolveMessage(error, status);

      if (status >= 500) {
        logger.error(`[${req?.method}] ${req?.path} >> ${status} >> requestId=${requestId} >> ${(error as Error)?.stack || String(error)}`);
      } else {
        logger.warn(`[${req?.method}] ${req?.path} >> ${status} >> requestId=${requestId} >> ${message}`);
      }

      // A streaming response may already be partially written; delegate to the platform's default
      // handler, which destroys the socket, rather than attempting to send a second set of headers.
      if (res.headersSent) {
        const next = host.getArgByIndex(2);
        if (typeof next === 'function') next(error);
        else res.end();
        return;
      }

      res.status(status).json({
        message,
        ...(requestId ? { requestId } : {}),
      });
    } catch (handlerError) {
      // Never let the error handler itself throw — that would surface as an unhandled rejection. If the
      // response cannot be written either, the connection is destroyed rather than left hanging.
      logger.error(`Error handler failed: ${handlerError}`);

      try {
        if (!res.headersSent) res.status(500).json({ message: 'Something went wrong' });
      } catch {
        res.destroy?.();
      }
    }
  }
}

/** Deliberate errors are those carrying an integer status inside the HTTP error range. */
const resolveStatus = (error: unknown): number => {
  const raw = Number((error as { status?: unknown })?.status);
  return Number.isInteger(raw) && raw >= 400 && raw <= 599 ? raw : HttpStatus.INTERNAL_SERVER_ERROR;
};

/**
 * Only a deliberately raised error may describe itself. `NestHttpException` is included so framework
 * responses keep their real message; anything else is replaced wholesale.
 *
 * Nest carries the description in its response body rather than in `Error.message` — an exception built
 * with `{ message: string[], statusCode }` reports `"Http Exception"` through `message` — so
 * `getResponse()` is consulted first and the `message` field inside it unwrapped before being flattened
 * into the single string this API returns.
 */
const resolveMessage = (error: unknown, _status: number): string => {
  const deliberate = error instanceof HttpException || error instanceof NestHttpException;
  if (!deliberate) return 'Something went wrong';

  const source =
    typeof (error as { getResponse?: unknown })?.getResponse === 'function'
      ? (error as { getResponse: () => unknown }).getResponse()
      : (error as { message?: unknown })?.message;

  const candidate = typeof source === 'object' && source !== null && 'message' in source ? (source as { message?: unknown }).message : source;

  if (typeof candidate === 'string' && candidate.length > 0) return candidate;
  if (Array.isArray(candidate) && candidate.length > 0) return candidate.map(String).join(', ');

  return 'Something went wrong';
};

export default AllExceptionsFilter;
