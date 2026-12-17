/**
 * Strictly nested three-role RBAC capability matrix (Spec §3.2).
 * Enforcement is server-authoritative via CapabilityGuard; client UI gating is ergonomic only.
 */
export const USER_ROLES = ['viewer', 'operator', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const VIEWER_CAPABILITIES = [
  'devices:read',
  'firmwares:read',
  'firmware-artifacts:read',
  'firmware-releases:read',
  'downloads:read',
  'signing:read',
  'products:read',
  'hardware-revisions:read',
  'manufacturing-profiles:read',
  'manufacturing-batches:read',
  'ota-deployments:read',
  'provisioning-jobs:read',
  'commissioning-sessions:read',
  'matter-fabrics:read',
  'matter-controllers:read',
  'onboarding-assets:read',
  'label-templates:read',
  'label-print-jobs:read',
  'diagnostics:read',
] as const;

export const OPERATOR_EXTRA_CAPABILITIES = [
  'devices:write',
  'firmwares:upload',
  'firmwares:delete',
  'firmware-artifacts:write',
  'firmware-releases:write',
  'signing:sign',
  'products:write',
  'hardware-revisions:write',
  'manufacturing-profiles:write',
  'manufacturing-batches:write',
  'ota-deployments:write',
  'provisioning-jobs:write',
  'manufacturing-credentials:read',
  'matter-identities:read',
  'matter-identities:write',
  'matter-identities:issue',
  'matter-identities:verify',
  'commissioning-sessions:write',
  'commissioning-sessions:reconcile',
  'onboarding-assets:write',
  'label-templates:write',
  'label-print-jobs:write',
  'diagnostics:write',
] as const;

export const ADMIN_EXTRA_CAPABILITIES = [
  'agent-credentials:read',
  'agent-credentials:write',
  'audit:read',
  'users:read',
  'users:manage',
  'signing:manage',
] as const;

export const ALL_CAPABILITIES = [
  ...VIEWER_CAPABILITIES,
  ...OPERATOR_EXTRA_CAPABILITIES,
  ...ADMIN_EXTRA_CAPABILITIES,
] as const;

export type Capability = (typeof ALL_CAPABILITIES)[number];

export const ROLE_CAPABILITIES: Readonly<Record<UserRole, readonly Capability[]>> = {
  viewer: [...VIEWER_CAPABILITIES],
  operator: [...VIEWER_CAPABILITIES, ...OPERATOR_EXTRA_CAPABILITIES],
  admin: [...VIEWER_CAPABILITIES, ...OPERATOR_EXTRA_CAPABILITIES, ...ADMIN_EXTRA_CAPABILITIES],
};

export function capabilitiesForRole(role: UserRole): readonly Capability[] {
  return ROLE_CAPABILITIES[role];
}

export function roleHasCapability(role: UserRole, capability: Capability): boolean {
  return ROLE_CAPABILITIES[role].includes(capability);
}
