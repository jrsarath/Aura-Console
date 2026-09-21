import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api';

/**
 * TanStack Query configuration.
 *
 * Two behaviours here are deliberate rather than defaults:
 *  - Authorization failures are never retried. Retrying a 401 or 403 only delays the redirect or the
 *    error message, and a retry storm on a locked account is exactly what the server-side limiter is
 *    there to stop.
 *  - Operator data is not refetched on window focus. The dashboard is a monitoring view over an
 *    internal system; stale-while-revalidate on focus produces surprise reorderings in tables.
 */

let unauthenticatedHandler: (() => void) | null = null;

/**
 * Registered by the auth provider. Any 401 from any request funnels here, so a revoked or expired
 * session is handled once instead of in every caller.
 */
export const setUnauthenticatedHandler = (handler: (() => void) | null): void => {
  unauthenticatedHandler = handler;
};

const isUnauthenticated = (error: unknown): boolean => error instanceof ApiError && error.isUnauthenticated;

export const createQueryClient = (): QueryClient =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          if (error instanceof ApiError && error.status < 500) return false;
          return failureCount < 2;
        },
      },
      mutations: {
        retry: false,
      },
    },
    queryCache: new QueryCache({
      onError: error => {
        if (isUnauthenticated(error)) unauthenticatedHandler?.();
      },
    }),
    mutationCache: new MutationCache({
      onError: error => {
        if (isUnauthenticated(error)) unauthenticatedHandler?.();
      },
    }),
  });
