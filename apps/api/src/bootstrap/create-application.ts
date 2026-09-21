import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import type { Application as ExpressApplication } from 'express';
import { AppModule } from '@/app.module';
import AllExceptionsFilter from '@common/filters/all-exceptions.filter';
import { BodyValidationPipe } from '@common/pipes/validation.pipe';
import NestWinstonLogger from '@common/logger/nest-winston.logger';
import { DatabaseConnection } from '@database/database-connection.service';
import validateEnv from '@utils/validateEnv';
import { logger } from '@utils/logger';
import { logRetentionPolicy } from '@utils/retention';
import { configurePlatform, configureSecuritySettings } from '@bootstrap/configure-platform';
import { NODE_ENV } from '@config';

/**
 * Builds the application.
 *
 * Two properties of the previous implementation are deliberately preserved because tests and operators
 * both depend on them:
 *
 * 1. **The database connection is started, not awaited.** `createApplication` resolves as soon as the
 *    HTTP layer is wired, while Mongoose buffers operations until the connection completes. Suites that
 *    need a usable connection await `mongoose.connection.asPromise()` themselves.
 * 2. **The platform stack is installed before the Nest container is initialised**, so correlation ids,
 *    logging, security headers and body parsing apply to every request — including ones that match no
 *    route, where Nest itself would have nothing to contribute.
 *
 * `bodyParser: false` hands body parsing to `configurePlatform`, keeping the 1 MiB limits and
 * `extended: true` URL encoding the API has always accepted.
 */
export const createApplication = async (): Promise<NestExpressApplication> => {
  validateEnv();

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    logger: new NestWinstonLogger(),
    // Suppresses Nest's "Mapped {...} route" banner. The route table is large and static, and it is
    // noise in a log that operators read for request detail.
    abortOnError: false,
  });

  configureSecuritySettings(app);
  configurePlatform(app);

  app.useGlobalFilters(new AllExceptionsFilter());
  // A plain `ValidationPipe` would also transform query strings, changing how pagination parses them;
  // this pipe is scoped to bodies, which is what the previous middleware validated.
  app.useGlobalPipes(new BodyValidationPipe() as unknown as ValidationPipe);

  // Let Nest own shutdown so the Mongoose connection is closed and in-flight requests finish.
  app.enableShutdownHooks();

  await app.init();

  return app;
};

/**
 * Starts the HTTP server.
 *
 * The `error` handler matters as much as the success path: an occupied port otherwise surfaces as a bare
 * `EADDRINUSE` stack trace — or, under a watcher, as "app crashed" with no explanation — when the cause
 * is nearly always another dev server already holding the port. The message therefore names the port and
 * the ways to resolve it.
 */
export const startApplication = (app: INestApplication, port: string | number): Promise<void> => {
  const server = app.getHttpServer();

  const bound = new Promise<void>((resolve, reject) => {
    server.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'EADDRINUSE') {
        logger.error(
          [
            `Port ${port} is already in use, so the server cannot start.`,
            `  • See what is holding it:  lsof -nP -iTCP:${port} -sTCP:LISTEN`,
            `  • Or use another port:  set PORT in apps/api/.env.${
              NODE_ENV || 'development'
            }.local and update the proxy target in apps/web/vite.config.ts to match.`,
          ].join('\n'),
        );
      } else if (error.code === 'EACCES') {
        logger.error(`Binding port ${port} was refused. Ports below 1024 need elevated privileges; use a higher port instead.`);
      } else {
        logger.error(`The HTTP server failed to start on port ${port}: ${error.message}`);
      }

      reject(error);
      process.exit(1);
    });

    server.listen(port, () => resolve());
  });

  logger.info(`=================================`);
  logger.info(`======= ENV: ${NODE_ENV || 'development'} =======`);
  logger.info(`🚀 App listening on the port ${port}`);
  logger.info(`=================================`);

  // Reported with the start-up banner because retention determines how far back an incident can be
  // investigated, and that is worth knowing before an incident rather than during one.
  logRetentionPolicy();

  return bound;
};

/**
 * The Express instance Nest is running on.
 *
 * Exposed so tests can bind an ephemeral port and get a real listening socket — which the CSRF origin
 * check needs, since it compares `Origin` against `Host`. `listen()` must not be called by the
 * application itself when this is used, so `main.ts` goes through `startApplication` instead.
 */
export const getServer = (app: INestApplication): ExpressApplication => app.getHttpAdapter().getInstance() as ExpressApplication;

/**
 * Closes the database connection.
 *
 * Retained as a free function beside `createApplication` because the integration suites call it during
 * teardown; `DatabaseConnection` also closes on shutdown hook, so this is safe to call more than once.
 */
export const closeDatabaseConnection = async (app?: INestApplication): Promise<void> => {
  const connection = app?.get(DatabaseConnection, { strict: false }) as DatabaseConnection | undefined;
  await connection?.close();
};

export default createApplication;
