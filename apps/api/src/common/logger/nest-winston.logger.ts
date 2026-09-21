import { LoggerService } from '@nestjs/common';
import { logger } from '@utils/logger';

/**
 * Routes Nest's own log output through the application's winston logger.
 *
 * Without this, framework messages ("Mapped {/api/admin/users, GET} route", startup errors) would go to
 * a second, differently formatted stream, and an operator diagnosing a failed boot would have to look
 * in two places. Everything therefore lands in the same rotating files and the same console format the
 * rest of the application already uses.
 */
export class NestWinstonLogger implements LoggerService {
  public log(message: unknown, context?: string): void {
    logger.info(this.format(message, context));
  }

  public error(message: unknown, stack?: string, context?: string): void {
    logger.error(this.format(message, context));
    if (stack) logger.error(stack);
  }

  public warn(message: unknown, context?: string): void {
    logger.warn(this.format(message, context));
  }

  public debug(message: unknown, context?: string): void {
    logger.debug(this.format(message, context));
  }

  public verbose(message: unknown, context?: string): void {
    logger.verbose(this.format(message, context));
  }

  private format(message: unknown, context?: string): string {
    const text = typeof message === 'string' ? message : JSON.stringify(message);
    return context ? `[${context}] ${text}` : text;
  }
}

export default NestWinstonLogger;
