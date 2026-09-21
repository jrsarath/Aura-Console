/**
 * Types mirroring the admin API contracts.
 *
 * The role, status, capability and shared response shapes come from `@aura/contracts`, the same package
 * the server imports, so the two applications cannot drift on what a capability is called or what a page
 * of results looks like. Everything here is dashboard-only, or a narrowed view of a shared shape.
 *
 * These are deliberately narrow: anything the API does not return is absent, so the compiler catches a
 * component that reaches for a field the server never sends.
 */

export type {
  AuditLogRecord,
  Capability,
  CommissioningMode,
  DeviceDownloadSummary,
  DeviceSummary,
  DownloadRecord,
  DownloadStats,
  DownloadStatus,
  FirmwareRecord,
  FirmwareReference,
  FirmwareSignatureInfo,
  HardwareRevisionCreateRequest,
  HardwareRevisionRecord,
  HardwareRevisionUpdateRequest,
  ListQuery,
  LoginResponse,
  ManufacturingProfileCreateRequest,
  ManufacturingProfileRecord,
  ManufacturingProfileUpdateRequest,
  MatterConfiguration,
  Paged,
  ProductCreateRequest,
  ProductRecord,
  ProductStatus,
  ProductUpdateRequest,
  ProfileCommissioning,
  ProfileTooling,
  SafeUser,
  SessionResponse,
  SignFirmwareResponse,
  SigningKeyInfo,
  UserRole,
  UserStatus,
  VerifyFirmwareResponse,
} from '@aura/contracts';
