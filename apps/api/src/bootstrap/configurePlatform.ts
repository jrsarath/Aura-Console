import fs from 'node:fs';
import path from 'node:path';
import type { ApiFieldError } from '@aura/contracts';
import { HttpStatus, ValidationPipe, type INestApplication } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import cookieParser from 'cookie-parser';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import type { Logger } from 'pino';
import { AllExceptionsFilter } from '@/common/errors/allExceptions.filter';
import { ApiException } from '@/common/errors/apiException';
import { requestContextMiddleware } from '@/common/http/requestContext';
import type { AppConfig } from '@/config/env.schema';
import {
  createPrefixRateLimitMiddleware,
  InMemorySlidingWindowRateLimiter,
  type RateLimiterStore,
} from '@/infrastructure/rateLimit/rateLimiter';
import { createAgentAuthMiddleware } from '@/modules/agentCredentials/agentAuth.middleware';
import { AgentCredentialsService } from '@/modules/agentCredentials/agentCredentials.service';
import { createAdminAuthMiddleware } from '@/modules/auth/adminAuth.middleware';
import { AuthService } from '@/modules/auth/auth.service';

const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "object-src 'none'",
].join('; ');

function flattenValidationErrors(errors: ValidationError[], parentPath = ''): ApiFieldError[] {
  const result: ApiFieldError[] = [];
  for (const err of errors) {
    const fieldPath = parentPath ? `${parentPath}.${err.property}` : err.property;
    if (err.constraints) {
      result.push({
        path: fieldPath,
        messages: Object.values(err.constraints),
      });
    }
    if (err.children && err.children.length > 0) {
      result.push(...flattenValidationErrors(err.children, fieldPath));
    }
  }
  return result;
}

export interface ConfigurePlatformOptions {
  rateLimiter?: RateLimiterStore;
  logger?: Logger;
}

export function configurePlatform(
  app: INestApplication,
  config: AppConfig,
  options: ConfigurePlatformOptions = {},
): void {
  const expressApp = app.getHttpAdapter().getInstance() as Express;
  const rateLimiter = options.rateLimiter ?? new InMemorySlidingWindowRateLimiter();

  expressApp.disable('x-powered-by');
  if (config.trustProxy !== false) {
    expressApp.set('trust proxy', config.trustProxy);
  }

  expressApp.use(requestContextMiddleware);
  expressApp.use(cookieParser());

  expressApp.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=()');
    res.setHeader('Vary', 'Origin');
    if (config.nodeEnv === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Scoped 24 MB JSON limit strictly for quarantined firmware uploads; 1 MB everywhere else
  expressApp.use('/api/admin/firmwares/upload', express.json({ limit: '24mb' }));
  expressApp.use(express.json({ limit: '1mb' }));

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) => {
        const fieldErrors = flattenValidationErrors(errors);
        return new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Request validation failed', {
          fieldErrors,
        });
      },
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter(config.nodeEnv, options.logger));

  expressApp.use(
    '/api/admin',
    createPrefixRateLimitMiddleware(rateLimiter, {
      name: 'admin-prefix',
      limit: config.rateLimits.adminPerMinute,
      windowMs: 60_000,
    }),
  );
  expressApp.use(
    '/api/agent',
    createPrefixRateLimitMiddleware(rateLimiter, {
      name: 'agent-prefix',
      limit: config.rateLimits.agentPerMinute,
      windowMs: 60_000,
    }),
  );
  expressApp.use(
    '/aura',
    createPrefixRateLimitMiddleware(rateLimiter, {
      name: 'device-prefix',
      limit: config.rateLimits.devicePerMinute,
      windowMs: 60_000,
    }),
  );

  const authService = app.get(AuthService);
  const agentCredentialsService = app.get(AgentCredentialsService);
  expressApp.use('/api/admin', createAdminAuthMiddleware(authService, config));
  expressApp.use('/api/agent', createAgentAuthMiddleware(agentCredentialsService));

  const webDistDir = path.resolve(process.cwd(), config.webuiDistDir);
  const indexHtmlPath = path.join(webDistDir, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    const staticMiddleware = express.static(webDistDir, { index: false });
    expressApp.use('/admin', (req: Request, res: Response, next: NextFunction) => {
      staticMiddleware(req, res, (err?: unknown) => {
        if (err) return next(err);
        if (req.method === 'GET' || req.method === 'HEAD') {
          res.sendFile(indexHtmlPath);
          return;
        }
        next();
      });
    });
  }
}
