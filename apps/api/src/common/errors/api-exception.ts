import type { ApiErrorCode, ApiFieldError } from '@aura/contracts';
import { HttpException, HttpStatus } from '@nestjs/common';

export interface ApiExceptionOptions {
  details?: unknown;
  fieldErrors?: ApiFieldError[];
}

export class ApiException extends HttpException {
  public readonly code: ApiErrorCode;
  public readonly details?: unknown;
  public readonly fieldErrors?: ApiFieldError[];

  constructor(
    status: HttpStatus | number,
    code: ApiErrorCode,
    message: string,
    options: ApiExceptionOptions = {},
  ) {
    super(
      {
        statusCode: status,
        code,
        message,
        ...(options.details !== undefined ? { details: options.details } : {}),
        ...(options.fieldErrors !== undefined ? { fieldErrors: options.fieldErrors } : {}),
      },
      status,
    );
    this.code = code;
    this.details = options.details;
    this.fieldErrors = options.fieldErrors;
  }
}
