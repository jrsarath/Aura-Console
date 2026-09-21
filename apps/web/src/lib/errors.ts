import { ApiError } from '@/lib/api';

/**
 * Turns any thrown value into something safe to show an operator.
 *
 * The server already avoids leaking internals (unexpected errors become a generic message), so this
 * mainly prevents `undefined` or a raw stack from reaching the screen.
 */
export const errorMessage = (error: unknown): string => {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message.length > 0) return error.message;
  return 'Something went wrong.';
};

/** Details worth showing alongside the message when a request was rejected. */
export const errorRequestId = (error: unknown): string | undefined => (error instanceof ApiError ? error.requestId : undefined);

export const isUnauthenticatedError = (error: unknown): boolean => error instanceof ApiError && error.isUnauthenticated;
