import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { HttpException } from '@common/exceptions/http.exception';
import { SlidingWindowRateLimiter } from '@utils/rate-limit';

/**
 * Applies one sliding-window limiter to a single handler.
 *
 * Nest's `MiddlewareConsumer.forRoutes` can only select a controller or a path prefix, but several of
 * the limits here belong to individual handlers (login on two axes, signing on a third). An
 * interceptor keeps those limits attached to the route that needs them without widening the surface.
 *
 * The response headers and the 429 shape match the previous middleware implementation exactly, because
 * both are part of the contract the dashboard relies on.
 */
export interface RateLimitOptions {
  limiter: SlidingWindowRateLimiter;
  key: (req: Request) => string;
  message?: string;
}

export const RateLimit = ({ limiter, key, message }: RateLimitOptions) => {
  @Injectable()
  class RateLimitInterceptor implements NestInterceptor {
    public intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
      const http = context.switchToHttp();
      const req = http.getRequest<Request>();
      const res = http.getResponse<Response>();

      const result = limiter.check(key(req));

      res.setHeader('X-RateLimit-Limit', String(result.limit));
      res.setHeader('X-RateLimit-Remaining', String(result.remaining));

      if (!result.allowed) {
        res.setHeader('Retry-After', String(Math.max(1, Math.ceil(result.retryAfterMs / 1000))));
        throw new HttpException(429, message ?? 'Too many requests. Please slow down.');
      }

      return next.handle();
    }
  }

  return RateLimitInterceptor;
};
