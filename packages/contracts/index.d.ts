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
  | 'users:manage'
  | 'products:read'
  | 'products:write'
  | 'hardware-revisions:read'
  | 'hardware-revisions:write'
  | 'manufacturing-profiles:read'
  | 'manufacturing-profiles:write';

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

/* -------------------------------------------------------------------------- *
 * Product · hardware revision · manufacturing profile
 *
 * The first three entities of the Aura domain model. None of them represents an individual physical
 * device: a product is a device *family* definition, a hardware revision is a *design* revision, and a
 * manufacturing profile is the configuration a future provisioning run will be driven from. Device
 * identity (and everything downstream of it) is a later pass.
 *
 * The shapes here are flat and explicit on purpose. Nested configuration is present as nullable members
 * rather than optional ones, so the dashboard can render "not configured" without four levels of
 * optional chaining, and a PATCH that clears a section is visible in the payload.
 * -------------------------------------------------------------------------- */

/**
 * Lifecycle flag, not a deletion. `inactive` means "no longer manufactured or shipped"; the code stays
 * reserved and unique, so a retired product code can never be recycled into a different family.
 */
export type ProductStatus = 'active' | 'inactive';

/**
 * How a Matter commissioning code is produced — a *mode*, never a code. The discriminator and passcode
 * values belong to a future credential provider and deliberately have no field here.
 */
export type CommissioningMode = 'random' | 'fixed' | 'derived';

export interface ProductRecord {
  id: string;
  /** Short uppercase product code; the prefix of a future public device id (`<CODE>-<000001>`). */
  code: string;
  name: string;
  /** Derived from the name at creation and stable afterwards; it is an address, not a label. */
  slug: string;
  description: string | null;
  status: ProductStatus;
  /** Matter 16-bit vendor id. `null` until the vendor id is assigned. */
  matterVendorId: number | null;
  /** Count of hardware revisions, resolved server-side so the list view needs one request. */
  hardwareRevisionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductCreateRequest {
  code: string;
  name: string;
  description?: string;
  matterVendorId?: number;
}

/** PATCH semantics throughout: an omitted field is left unchanged, an explicit `null` clears it. */
export interface ProductUpdateRequest {
  name?: string;
  description?: string | null;
  matterVendorId?: number | null;
  status?: ProductStatus;
}

export interface HardwareRevisionRecord {
  id: string;
  productId: string;
  /** Denormalised for display; `productId` is what the filters use. */
  productCode: string;
  productName: string;
  code: string;
  name: string | null;
  chip: string;
  /** Flash size in **bytes** (4 MiB is `4194304`). */
  flashSize: number | null;
  partitionScheme: string | null;
  espIdfVersion: string | null;
  espMatterVersion: string | null;
  /** Soft lifecycle flag; there is no delete endpoint. */
  active: boolean;
  /** Count of manufacturing profiles on this revision. */
  manufacturingProfileCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface HardwareRevisionCreateRequest {
  productId: string;
  code: string;
  name?: string;
  chip: string;
  flashSize?: number;
  partitionScheme?: string;
  espIdfVersion?: string;
  espMatterVersion?: string;
}

/**
 * `productId` and `code` are absent on purpose: a revision belongs to exactly one product and is
 * identified by its code within it. Re-parenting one would orphan the manufacturing profiles and
 * firmware references that point at it, so it is not offered.
 */
export interface HardwareRevisionUpdateRequest {
  name?: string | null;
  chip?: string;
  flashSize?: number | null;
  partitionScheme?: string | null;
  espIdfVersion?: string | null;
  espMatterVersion?: string | null;
  active?: boolean;
}

/** Points at an artifact in the OTA firmware tree: `firmwares/<device>/<hardwareRevision>/<filename>`. */
export interface FirmwareReference {
  device: string;
  hardwareRevision: string;
  filename: string;
}

export interface MatterConfiguration {
  vendorId: number | null;
  productId: number | null;
  /** Matter device type id; `0` means unspecified. */
  deviceType: number | null;
}

export interface ProfileTooling {
  espIdfVersion: string | null;
  espMatterVersion: string | null;
}

export interface ProfileCommissioning {
  discriminatorMode: CommissioningMode | null;
  passcodeMode: CommissioningMode | null;
}

export interface ManufacturingProfileRecord {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  hardwareRevisionId: string;
  hardwareRevisionCode: string;
  name: string;
  description: string | null;
  /** Identifier of the provisioning provider; not a command and not a script path. */
  provisioningProvider: string;
  firmwareReference: FirmwareReference | null;
  matter: MatterConfiguration;
  tooling: ProfileTooling;
  commissioning: ProfileCommissioning;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ManufacturingProfileCreateRequest {
  productId: string;
  hardwareRevisionId: string;
  name: string;
  description?: string;
  provisioningProvider: string;
  firmwareReference?: FirmwareReference;
  matter?: Partial<MatterConfiguration>;
  tooling?: Partial<ProfileTooling>;
  commissioning?: Partial<ProfileCommissioning>;
}

/**
 * Sections are replaced wholesale — send the whole `matter` object, or `null` to clear the section.
 * Partial-merge semantics for nested objects would make "clear one field" indistinguishable from
 * "leave it alone" over JSON.
 */
export interface ManufacturingProfileUpdateRequest {
  name?: string;
  description?: string | null;
  provisioningProvider?: string;
  firmwareReference?: FirmwareReference | null;
  matter?: Partial<MatterConfiguration> | null;
  tooling?: Partial<ProfileTooling> | null;
  commissioning?: Partial<ProfileCommissioning> | null;
  active?: boolean;
}
