import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import hpp from 'hpp';
import morgan from 'morgan';
import { CREDENTIALS, LOG_FORMAT, NODE_ENV, ORIGIN, RATE_LIMIT_ADMIN_PER_MINUTE, RATE_LIMIT_DEVICE_PER_MINUTE, TRUST_PROXY } from '@config';
import { adminApiLimiter, deviceApiLimiter } from '@common/rate-limit';
import { rateLimitMiddleware } from '@common/middleware/rate-limit.middleware';
import { requestContext } from '@common/middleware/request-context.middleware';
import { logger, stream } from '@utils/logger';

/**
 * The platform middleware stack, in the order it has always run in.
 *
 * This stays as `app.use(...)` calls on the Express instance instead of a Nest `MiddlewareConsumer`
 * chain because it is genuinely platform-level: correlation ids, logging, CORS, security headers and
 * body parsing must apply to every request before routing is considered, including requests that match
 * no route at all. The feature modules own everything above that line.
 *
 * `bodyParser: false` is passed to `NestFactory` (see `createApplication`) so that the 1 MiB limits and
 * `extended: true` URL encoding below are the ones in force; Nest's defaults differ, and a silent drop
 * from 1 MiB to 100 KiB would reject payloads the previous server accepted.
 */
export const configurePlatform = (app: NestExpressApplication): void => {
  // Correlation id first, so every log line and error response can reference it.
  app.use(requestContext);
  app.use(morgan(LOG_FORMAT, { stream }));

  // CORS is scoped to the device-facing API. The dashboard is same-origin and does not need it, and
  // keeping it off the admin surface removes a class of cross-origin mistakes. Registered as a path
  // middleware (rather than per-route) so preflight OPTIONS requests are answered too.
  app.use('/aura', cors({ origin: ORIGIN, credentials: CREDENTIALS }));

  app.use(hpp());
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'none'"],
          baseUri: ["'none'"],
          scriptSrc: ["'self'"],
          // Radix primitives (shadcn's layer) position popovers with inline style attributes, which
          // `style-src-attr` covers. Scripts remain locked to 'self', where the real risk lives.
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          fontSrc: ["'self'"],
          connectSrc: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          objectSrc: ["'none'"],
        },
      },
      crossOriginOpenerPolicy: { policy: 'same-origin' },
      crossOriginResourcePolicy: { policy: 'same-origin' },
      referrerPolicy: { policy: 'no-referrer' },
      // Keeps the legacy X-Frame-Options header consistent with `frame-ancestors 'none'`; helmet's
      // default of SAMEORIGIN would be the looser of the two.
      frameguard: { action: 'deny' },
      hsts: NODE_ENV === 'production' ? { maxAge: 15552000, includeSubDomains: true } : false,
    }),
  );

  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());

  // Rate limiting is installed last so that a rejected request still carries the security headers applied
  // above. Prefix mounts cover every route beneath them — and unmatched paths, which is where probing
  // traffic ends up. A limit of 0 disables the limiter entirely; see the config comments for why the
  // device limit is far looser than the admin one, and why a NAT'd fleet depends on TRUST_PROXY.
  if (RATE_LIMIT_ADMIN_PER_MINUTE > 0) {
    app.use('/api/admin', rateLimitMiddleware({ limiter: adminApiLimiter, name: 'admin-api' }));
  } else {
    logger.warn('Admin API rate limiting is disabled (RATE_LIMIT_ADMIN_PER_MINUTE=0).');
  }

  if (RATE_LIMIT_DEVICE_PER_MINUTE > 0) {
    app.use('/aura', rateLimitMiddleware({ limiter: deviceApiLimiter, name: 'device-ota' }));
  } else {
    logger.warn('Device OTA rate limiting is disabled (RATE_LIMIT_DEVICE_PER_MINUTE=0).');
  }
};

/**
 * `trust proxy` must be set explicitly rather than assumed. Rate limiting and audit records key off
 * `req.ip`, so trusting an unvalidated `X-Forwarded-For` header would let any client spoof its own
 * source address. Off by default; set TRUST_PROXY when running behind nginx.
 */
export const configureSecuritySettings = (app: NestExpressApplication): void => {
  app.set('trust proxy', TRUST_PROXY);
  app.disable('x-powered-by');

  if (NODE_ENV === 'production' && TRUST_PROXY === false) {
    logger.warn(
      'TRUST_PROXY is not set. If this server runs behind a reverse proxy, client IPs (and therefore rate limits and audit records) will all be attributed to the proxy.',
    );
  }
};
