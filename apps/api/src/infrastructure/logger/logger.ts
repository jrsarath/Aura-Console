import pino, { type DestinationStream, type Logger, type LoggerOptions } from 'pino';
import { getRequestContext } from '@/common/http/request-context';
import type { AppConfig } from '@/config/env.schema';

export const LOGGER_REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-csrf-token"]',
  'res.headers["set-cookie"]',
  'headers.authorization',
  'headers.cookie',
  'password',
  'passwordHash',
  'token',
  'tokenHash',
  'secret',
  'passcode',
  'privateKey',
  'apiKey',
  '*.password',
  '*.passwordHash',
  '*.token',
  '*.tokenHash',
  '*.secret',
  '*.passcode',
  '*.privateKey',
  '*.apiKey',
];

export const APP_LOGGER = Symbol('APP_LOGGER');

export function createAppLogger(
  config: Pick<AppConfig, 'nodeEnv' | 'logging'>,
  destination?: DestinationStream,
): Logger {
  const level = config.nodeEnv === 'test' ? 'silent' : config.nodeEnv === 'production' ? 'info' : 'debug';

  const options: LoggerOptions = {
    level,
    redact: {
      paths: LOGGER_REDACT_PATHS,
      censor: '[REDACTED]',
    },
    mixin() {
      const ctx = getRequestContext();
      return ctx ? { requestId: ctx.requestId } : {};
    },
  };

  if (destination) {
    return pino({ ...options, level: 'debug' }, destination);
  }

  return pino(options);
}
