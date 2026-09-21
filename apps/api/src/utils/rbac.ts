import { Capability, UserRole } from '@common/interfaces/auth.interface';

/**
 * Role to capability mapping.
 *
 * Roles are strictly nested — each higher role contains everything below it — which keeps the
 * mental model simple and makes accidental privilege gaps easy to spot. `users:*`, `audit:read` and
 * `signing:manage` are admin-only because they expose other operators' activity or key custody.
 *
 * The product catalogue (`products`, `hardware-revisions`, `manufacturing-profiles`) follows the same
 * split as firmware: everyone who can see the portal can read the catalogue, and the working role can
 * maintain it. Editing a catalogue entry changes configuration only — no credential material and no
 * physical device state is reachable from these endpoints.
 */

const VIEWER_CAPABILITIES: readonly Capability[] = [
  'devices:read',
  'firmwares:read',
  'downloads:read',
  'signing:read',
  'products:read',
  'hardware-revisions:read',
  'manufacturing-profiles:read',
] as const;

const OPERATOR_CAPABILITIES: readonly Capability[] = [
  ...VIEWER_CAPABILITIES,
  'firmwares:upload',
  'firmwares:delete',
  'signing:sign',
  'products:write',
  'hardware-revisions:write',
  'manufacturing-profiles:write',
] as const;

const ADMIN_CAPABILITIES: readonly Capability[] = [...OPERATOR_CAPABILITIES, 'audit:read', 'users:read', 'users:manage', 'signing:manage'] as const;

export const ROLE_CAPABILITIES: Readonly<Record<UserRole, readonly Capability[]>> = Object.freeze({
  viewer: VIEWER_CAPABILITIES,
  operator: OPERATOR_CAPABILITIES,
  admin: ADMIN_CAPABILITIES,
});

export const USER_ROLES: readonly UserRole[] = ['viewer', 'operator', 'admin'] as const;

export const isUserRole = (value: unknown): value is UserRole => typeof value === 'string' && (USER_ROLES as readonly string[]).includes(value);

/**
 * Fails closed: an unknown or malformed role yields no capabilities rather than an error, so a bad
 * database row can never be mistaken for an authorized request.
 */
export const capabilitiesFor = (role: string | null | undefined): readonly Capability[] => {
  if (!isUserRole(role)) return [];
  return ROLE_CAPABILITIES[role];
};

export const hasCapability = (role: string | null | undefined, capability: Capability): boolean => capabilitiesFor(role).includes(capability);

export const hasAnyCapability = (role: string | null | undefined, capabilities: readonly Capability[]): boolean =>
  capabilities.some(capability => hasCapability(role, capability));
