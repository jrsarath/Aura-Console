/**
 * Stable, machine-readable API error codes (Plan §4.3, ★2).
 * Clients (web UI, manufacturing agent) branch on `code`, never on `message`.
 */
export const API_ERROR_CODES = [
  // Generic / platform
  'INTERNAL',
  'VALIDATION_FAILED',
  'BAD_REQUEST',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'METHOD_NOT_ALLOWED',
  'PAYLOAD_TOO_LARGE',
  'RATE_LIMITED',
  'NOT_IMPLEMENTED',
  'SERVICE_UNAVAILABLE',
  'AUDIT_UNAVAILABLE',
  // Domain-generic
  'CONFLICT',
  'CONFLICT_DUPLICATE',
  'INVALID_TRANSITION',
  'IMMUTABLE_FIELD',
  'PARENT_MISMATCH',
  'SEQUENCE_EXHAUSTED',
  // Auth
  'INVALID_CREDENTIALS',
  'CSRF_INVALID',
  'ORIGIN_REJECTED',
  'PASSWORD_POLICY_VIOLATION',
  'LAST_ADMIN_PROTECTED',
  'SELF_MODIFICATION_FORBIDDEN',
  // Firmware / OTA
  'RELEASE_NOT_READY',
  'DELIVERY_GATE_FAILED',
  'SIGNATURE_EXISTS',
  'SIGNING_KEY_UNAVAILABLE',
  'ARTIFACT_DIGEST_MISMATCH',
  // Provisioning / manufacturing
  'NO_JOB_AVAILABLE',
  'IDENTITY_CONFLICT',
  'CONFIGURATION_INVALID',
  // Matter
  'PRODUCTION_PROVIDER_UNAVAILABLE',
  'CONTROLLER_INTEGRATION_UNAVAILABLE',
  'OUTCOME_REQUIRES_RECONCILIATION',
  'COMMISSIONING_DATA_BLOCKED',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export interface ApiFieldError {
  /** Dot path of the offending property, e.g. `matter.vendorId`. */
  path: string;
  messages: string[];
}

/** Uniform JSON error envelope returned by every surface except `GET /` and `/admin/**` static assets. */
export interface ApiErrorBody {
  statusCode: number;
  error: string;
  code: ApiErrorCode;
  message: string;
  details?: unknown;
  fieldErrors?: ApiFieldError[];
  requestId?: string;
}

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === 'string' && (API_ERROR_CODES as readonly string[]).includes(value);
}
