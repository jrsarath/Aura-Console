/**
 * Typed handling of the MongoDB driver errors the services are expected to survive.
 *
 * The service layer pre-checks uniqueness so it can return a clear message, then catches the same
 * violation again here. The pre-check alone is not enough: two concurrent requests can both pass it,
 * and only the unique index sees the race. These helpers keep the fallback path honest instead of
 * reaching into an `any`-typed error object at each call site.
 */

import { Types } from 'mongoose';

export const DUPLICATE_KEY_CODE = 11000;

export interface DuplicateKeyError {
  code: typeof DUPLICATE_KEY_CODE;
  keyPattern?: Record<string, unknown>;
  keyValue?: Record<string, unknown>;
}

export const isDuplicateKeyError = (error: unknown): error is DuplicateKeyError =>
  typeof error === 'object' && error !== null && (error as { code?: unknown }).code === DUPLICATE_KEY_CODE;

/**
 * Guards path parameters before they reach a query. A malformed id would otherwise make Mongoose throw
 * a `CastError`, which the error filter can only turn into a 500 — the honest answer for
 * `/api/admin/products/not-an-id` is 404, not "something went wrong".
 *
 * Mongoose treats any 12-character string as valid, which is harmless here: the follow-up query simply
 * finds nothing and the caller still gets a 404.
 */
export const isValidObjectId = (value: unknown): value is string => typeof value === 'string' && Types.ObjectId.isValid(value);

/**
 * Comma-separated field list from the index that rejected the write (`code`, or `productId, code`).
 * Returns `null` when the driver did not report it.
 */
export const duplicateKeyFields = (error: DuplicateKeyError): string | null => {
  const fields = Object.keys(error.keyPattern ?? {});
  return fields.length > 0 ? fields.join(', ') : null;
};
