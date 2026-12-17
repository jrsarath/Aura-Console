import 'reflect-metadata';
import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '@/app.module';
import { configurePlatform } from '@/bootstrap/configure-platform';
import { APP_CONFIG, loadAppConfig, type AppConfig } from '@/config/env.schema';
import { APP_LOGGER, createAppLogger } from '@/infrastructure/logger/logger';
import {
  InMemorySlidingWindowRateLimiter,
  RATE_LIMITER,
  type RateLimiterStore,
} from '@/infrastructure/rate-limit/rate-limiter';

export interface CreateTestAppOptions {
  env?: Record<string, string | undefined>;
  extraControllers?: Type<unknown>[];
  rateLimiter?: RateLimiterStore;
}

export interface TestAppHandle {
  app: INestApplication;
  config: AppConfig;
  rateLimiter: RateLimiterStore;
}

export async function createTestApp(options: CreateTestAppOptions = {}): Promise<TestAppHandle> {
  const config = loadAppConfig({ NODE_ENV: 'test', ...options.env });
  const rateLimiter = options.rateLimiter ?? new InMemorySlidingWindowRateLimiter();
  const logger = createAppLogger(config);

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: options.extraControllers ?? [],
  })
    .overrideProvider(APP_CONFIG)
    .useValue(config)
    .overrideProvider(APP_LOGGER)
    .useValue(logger)
    .overrideProvider(RATE_LIMITER)
    .useValue(rateLimiter)
    .compile();

  const app = moduleRef.createNestApplication();
  configurePlatform(app, config, { rateLimiter, logger });
  await app.init();

  return { app, config, rateLimiter };
}
