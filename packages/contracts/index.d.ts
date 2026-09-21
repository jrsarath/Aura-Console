/**
 * Types shared by the OTA API (`apps/api`) and the dashboard (`apps/web`).
 *
 * Types only — this package has no runtime code and no build step, so both a CommonJS NestJS build and
 * a bundler-based Vite build can consume it directly. Keep it dependency-free: importing a runtime
 * value here would force the API to compile a workspace package and the dashboard to bundle it.
 *
 * Each application still owns its own tsconfig `paths` entry; enforcing that the two agree is the job
 * of `tests/unit/contracts.test.ts` in the API, which asserts these unions match the server's own.
 */

export type UserRole = 'admin' | 'operator' | 'viewer';
export type UserStatus = 'active' | 'disabled';
export type DownloadStatus = 'success' | 'failed';

/**
 * The audit trail spells failure differently from the download trail.
 *
 * That difference is real and came from the API (`AuditResult` in `modules/audit/audit-log.model.ts`), so
 * it is represented rather than smoothed over: the dashboard's badge treats anything other than `success`
 * as a failure, which is why the two spellings render identically.
 */
export type AuditResult = 'success' | 'failure';

/**
 * Every protected route declares exactly one capability. Capabilities are granted to roles in
 * `apps/api/src/utils/rbac.ts` and enforced server-side; the browser only receives the list to decide
 * what to render.
 */
export type Capability =
  | 'devices:read'
  | 'firmwares:read'
  | 'firmwares:upload'
  | 'firmwares:delete'
  | 'downloads:read'
  | 'audit:read'
  | 'signing:read'
  | 'signing:sign'
  | 'signing:manage'
  | 'users:read'
  | 'users:manage';

export interface Paged<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface SessionResponse {
  user: SafeUser;
  capabilities: Capability[];
  session: {
    expiresAt: string;
    absoluteExpiresAt: string;
  };
}

export interface LoginResponse {
  user: SafeUser;
  capabilities: Capability[];
  csrfToken: string;
  expiresAt: string;
  absoluteExpiresAt: string;
}

export interface FirmwareSignatureInfo {
  algorithm: string;
  keyFingerprint: string;
  artifactSha256: string;
  signedByEmail: string | null;
  createdAt: string;
}

export interface FirmwareRecord {
  id: string;
  relativePath: string;
  device: string;
  hardwareRevision: string | null;
  filename: string;
  size: number;
  modifiedAt: string;
  signature: FirmwareSignatureInfo | null;
}

export interface DeviceDownloadSummary {
  device: string;
  downloadCount: number;
  failedCount: number;
  lastDownloadAt: string | null;
}

export interface DeviceSummary {
  device: string;
  firmwareCount: number;
  revisions: string[];
  latest: FirmwareRecord | null;
  totalBytes: number;
  downloads: DeviceDownloadSummary;
}

export interface DownloadRecord {
  id: string;
  device: string;
  hardwareRevision: string | null;
  filename: string;
  clientIp: string | null;
  userAgent: string | null;
  size: number | null;
  durationMs: number | null;
  status: DownloadStatus;
  errorMessage: string | null;
  createdAt: string;
}

export interface DownloadStats {
  days: number;
  totals: {
    total: number;
    success: number;
    failed: number;
    uniqueDevices: number;
    uniqueClientIps: number;
  };
  daily: Array<{ date: string; success: number; failed: number }>;
  topDevices: Array<{ key: string; count: number }>;
  topFirmwares: Array<{ key: string; count: number }>;
}

export interface AuditLogRecord {
  id: string;
  action: string;
  result: AuditResult;
  actorEmail: string | null;
  actorUserId: string | null;
  targetType: string | null;
  targetId: string | null;
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface SigningKeyInfo {
  algorithm: string;
  curve: string;
  fingerprint: string;
  publicKeyPem: string;
  keyPath: string;
  encrypted: boolean;
  loadedAt: string;
}

export interface SignFirmwareResponse {
  firmware: {
    id: string;
    relativePath: string;
    filename: string;
    device: string;
    hardwareRevision: string | null;
    size: number;
  };
  algorithm: string;
  keyFingerprint: string;
  artifactSha256: string;
  signatureBase64: string;
  signedBy: string;
}

export interface VerifyFirmwareResponse {
  valid: boolean;
  source: 'request' | 'file' | 'database';
  algorithm: string;
  keyFingerprint: string;
  artifactSha256: string;
  size: number;
  storedArtifactSha256: string | null;
  /** False means the artifact changed after it was signed, even if the signature is valid. */
  matchesStoredArtifact: boolean | null;
}

/** Query parameters accepted by the paginated list endpoints. */
export interface ListQuery {
  page?: number;
  pageSize?: number;
  [key: string]: string | number | undefined;
}
