/**
 * Augments Express's `Request` with the correlation id attached by `requestContext`.
 *
 * Declaration merging is used (rather than an `AuthenticatedRequest` cast everywhere) so that
 * middleware and controllers can read `req.requestId` without casts.
 */
declare global {
  namespace Express {
    interface Request {
      requestId?: string;
    }
  }
}

export {};
