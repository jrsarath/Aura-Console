/**
 * Closed domain taxonomies and lifecycle vocabularies (Spec §2, §5, §6, §7).
 */

export const HTTP_SURFACES = ['health', 'web-ui', 'admin-api', 'agent-api', 'device-api'] as const;
export type HttpSurface = (typeof HTTP_SURFACES)[number];

export const DEVICE_STATUSES = [
  'registered',
  'provisioning_ready',
  'provisioned',
  'verified',
  'ready',
  'retired',
] as const;
export type DeviceStatus = (typeof DEVICE_STATUSES)[number];

export const PROVISIONING_STATUSES = ['not_started', 'pending', 'completed', 'failed'] as const;
export type ProvisioningStatus = (typeof PROVISIONING_STATUSES)[number];

export const COMMISSIONING_STATUSES = [
  'not_started',
  'available',
  'pending',
  'commissioning',
  'commissioned',
  'failed',
  'outcome_unknown',
] as const;
export type CommissioningStatus = (typeof COMMISSIONING_STATUSES)[number];

export const FIRMWARE_CHANNELS = ['stable', 'beta', 'development'] as const;
export type FirmwareChannel = (typeof FIRMWARE_CHANNELS)[number];

export const FIRMWARE_RELEASE_STATUSES = ['draft', 'testing', 'released', 'retired'] as const;
export type FirmwareReleaseStatus = (typeof FIRMWARE_RELEASE_STATUSES)[number];

export const CREDENTIAL_PROFILES = ['mock', 'development', 'production'] as const;
export type CredentialProfile = (typeof CREDENTIAL_PROFILES)[number];

export const AGENT_PROVIDERS = ['mock', 'esptool', 'esp-matter'] as const;
export type AgentProvider = (typeof AGENT_PROVIDERS)[number];

export const HARDWARE_VERIFICATION_LEVELS = [
  'mock_only',
  'software_tested',
  'hardware_tested',
  'manufacturing_verified',
] as const;
export type HardwareVerificationLevel = (typeof HARDWARE_VERIFICATION_LEVELS)[number];

export const MATTER_IDENTITY_STATUSES = [
  'registered',
  'failed',
  'credential_issued',
  'verified',
  'superseded',
  'revoked',
] as const;
export type MatterIdentityStatus = (typeof MATTER_IDENTITY_STATUSES)[number];

export const AGENT_REPORTABLE_ERROR_CODES = [
  'TOOL_NOT_FOUND',
  'TOOL_VERSION_UNSUPPORTED',
  'TOOL_INVOCATION_FAILED',
  'TARGET_NOT_CONNECTED',
  'TARGET_BUSY',
  'IDENTITY_READ_FAILED',
  'IDENTITY_MISMATCH',
  'ARTIFACT_MISSING',
  'ARTIFACT_HASH_MISMATCH',
  'READBACK_FAILED',
  'MANUFACTURING_DATA_MISMATCH',
  'VERIFICATION_FAILED',
  'TIMEOUT',
  'CONFIGURATION_INVALID',
  'PROVISIONING_TOOL_FAILED',
] as const;
export type AgentReportableErrorCode = (typeof AGENT_REPORTABLE_ERROR_CODES)[number];

export const DIAGNOSTIC_CATEGORIES = [
  'boot',
  'firmware_startup',
  'network_status',
  'ota_event',
  'provisioning_error',
  'runtime_warning',
  'runtime_error',
  'operator_note',
] as const;
export type DiagnosticCategory = (typeof DIAGNOSTIC_CATEGORIES)[number];

export const DIAGNOSTIC_SEVERITIES = ['info', 'warning', 'error', 'critical'] as const;
export type DiagnosticSeverity = (typeof DIAGNOSTIC_SEVERITIES)[number];

export const DEVICE_HEALTH_STATUSES = ['healthy', 'warning', 'error', 'stale', 'unknown'] as const;
export type DeviceHealthStatus = (typeof DEVICE_HEALTH_STATUSES)[number];

export const DEVICE_FRESHNESS_STATES = ['fresh', 'stale', 'unknown'] as const;
export type DeviceFreshnessState = (typeof DEVICE_FRESHNESS_STATES)[number];

export const RESET_REASONS = [
  'power_on',
  'software_reset',
  'panic',
  'wdt_reset',
  'brownout',
  'deepsleep',
  'other',
] as const;
export type ResetReason = (typeof RESET_REASONS)[number];
