import type { ApiErrorBody, ApiErrorCode, ApiFieldError } from '@aura/contracts';
import {
  ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import type { Logger } from 'pino';
import { getRequestContext } from '@/common/http/request-context';
import { ApiException } from './api-exception';

const STATUS_NAMES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  409: 'Conflict',
  413: 'Payload Too Large',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  501: 'Not Implemented',
  503: 'Service Unavailable',
};

const DEFAULT_CODES: Record<number, ApiErrorCode> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  429: 'RATE_LIMITED',
  500: 'INTERNAL',
  501: 'NOT_IMPLEMENTED',
  503: 'SERVICE_UNAVAILABLE',
};

function isPgUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const direct = (err as { code?: unknown }).code;
  if (direct === '23505') return true;
  const cause = (err as { cause?: { code?: unknown } }).cause;
  return cause?.code === '23505';
}

function extractFieldErrors(raw: unknown): ApiFieldError[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const parsed: ApiFieldError[] = [];
  for (const item of raw) {
    if (
      item &&
      typeof item === 'object' &&
      'path' in item &&
      typeof (item as { path: unknown }).path === 'string' &&
      'messages' in item &&
      Array.isArray((item as { messages: unknown }).messages)
    ) {
      parsed.push(item as ApiFieldError);
    }
  }
  return parsed.length > 0 ? parsed : undefined;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(
    private readonly nodeEnv: 'development' | 'test' | 'production',
    private readonly logger?: Logger,
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const requestId = getRequestContext()?.requestId;

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: ApiErrorCode = 'INTERNAL';
    let message = 'Internal server error';
    let details: unknown;
    let fieldErrors: ApiFieldError[] | undefined;

    if (exception instanceof ApiException) {
      statusCode = exception.getStatus();
      code = exception.code;
      message = exception.message;
      details = exception.details;
      fieldErrors = exception.fieldErrors;
    } else if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const response = exception.getResponse();

      if (typeof response === 'string') {
        message = response;
        code = DEFAULT_CODES[statusCode] ?? 'BAD_REQUEST';
      } else if (response && typeof response === 'object') {
        const record = response as Record<string, unknown>;
        fieldErrors = extractFieldErrors(record.fieldErrors);
        if (fieldErrors) {
          code = 'VALIDATION_FAILED';
          message = typeof record.message === 'string' ? record.message : 'Validation failed';
        } else if (Array.isArray(record.message)) {
          code = statusCode === 400 ? 'VALIDATION_FAILED' : (DEFAULT_CODES[statusCode] ?? 'BAD_REQUEST');
          message = record.message.join('; ');
        } else {
          code = DEFAULT_CODES[statusCode] ?? 'BAD_REQUEST';
          message = typeof record.message === 'string' ? record.message : exception.message;
        }
        details = record.details;
      }
    } else if (isPgUniqueViolation(exception)) {
      statusCode = HttpStatus.CONFLICT;
      code = 'CONFLICT_DUPLICATE';
      message = 'A record with the same unique key already exists';
    } else {
      if (this.nodeEnv !== 'production' && exception instanceof Error) {
        message = exception.message;
      }
      this.logger?.error({ err: exception, requestId }, 'Unhandled exception');
    }

    const body: ApiErrorBody = {
      statusCode,
      error: STATUS_NAMES[statusCode] ?? 'Error',
      code,
      message,
      ...(details !== undefined ? { details } : {}),
      ...(fieldErrors !== undefined ? { fieldErrors } : {}),
      ...(requestId ? { requestId } : {}),
    };

    res.status(statusCode).json(body);
  }
}
