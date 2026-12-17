import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { Logger } from 'pino';
import { AppModule } from '@/app.module';
import { configurePlatform } from '@/bootstrap/configure-platform';
import { APP_CONFIG, type AppConfig } from '@/config/env.schema';
import { APP_LOGGER } from '@/infrastructure/logger/logger';
import { RATE_LIMITER, type RateLimiterStore } from '@/infrastructure/rate-limit/rate-limiter';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get<AppConfig>(APP_CONFIG);
  const logger = app.get<Logger>(APP_LOGGER);
  const rateLimiter = app.get<RateLimiterStore>(RATE_LIMITER);

  configurePlatform(app, config, { rateLimiter, logger });
  app.enableShutdownHooks();

  await app.listen(config.port);
  logger.info({ port: config.port, nodeEnv: config.nodeEnv }, 'Aura Console API listening');
}

void bootstrap();
