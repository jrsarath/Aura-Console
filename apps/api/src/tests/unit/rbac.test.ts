import { Capability } from '@common/interfaces/auth.interface';
import { capabilitiesFor, hasAnyCapability, hasCapability, isUserRole, ROLE_CAPABILITIES, USER_ROLES } from '@utils/rbac';

describe('rbac', () => {
  const ALL_CAPABILITIES: Capability[] = [
    'devices:read',
    'firmwares:read',
    'firmwares:upload',
    'firmwares:delete',
    'downloads:read',
    'audit:read',
    'signing:read',
    'signing:sign',
    'signing:manage',
    'users:read',
    'users:manage',
    'products:read',
    'products:write',
    'hardware-revisions:read',
    'hardware-revisions:write',
    'manufacturing-profiles:read',
    'manufacturing-profiles:write',
  ];

  it('grants viewers read-only operational access and nothing more', () => {
    expect(capabilitiesFor('viewer').slice().sort()).toEqual([
      'devices:read',
      'downloads:read',
      'firmwares:read',
      'hardware-revisions:read',
      'manufacturing-profiles:read',
      'products:read',
      'signing:read',
    ]);
  });

  it('adds signing and firmware mutation for operators, but never administration', () => {
    expect(hasCapability('operator', 'signing:sign')).toBe(true);
    expect(hasCapability('operator', 'firmwares:upload')).toBe(true);
    expect(hasCapability('operator', 'products:write')).toBe(true);
    expect(hasCapability('operator', 'hardware-revisions:write')).toBe(true);
    expect(hasCapability('operator', 'manufacturing-profiles:write')).toBe(true);

    expect(hasCapability('operator', 'users:manage')).toBe(false);
    expect(hasCapability('operator', 'audit:read')).toBe(false);
    expect(hasCapability('operator', 'signing:manage')).toBe(false);
  });

  it('grants every capability to admins', () => {
    for (const capability of ALL_CAPABILITIES) {
      expect(hasCapability('admin', capability)).toBe(true);
    }
  });

  it('nests roles strictly, so a higher role is a superset of the lower one', () => {
    const viewer = new Set(ROLE_CAPABILITIES.viewer);
    const operator = new Set(ROLE_CAPABILITIES.operator);
    const admin = new Set(ROLE_CAPABILITIES.admin);

    for (const capability of viewer) expect(operator.has(capability)).toBe(true);
    for (const capability of operator) expect(admin.has(capability)).toBe(true);
  });

  it('fails closed for unknown, malformed or missing roles', () => {
    const unknown: unknown[] = [undefined, null, '', 'superuser', 'Admin', 'root', 0, {}, []];

    for (const role of unknown) {
      expect(capabilitiesFor(role as string)).toEqual([]);
      expect(hasCapability(role as string, 'devices:read')).toBe(false);
      expect(hasCapability(role as string, 'users:manage')).toBe(false);
    }
  });

  it('only recognises the three documented role names', () => {
    expect(USER_ROLES).toEqual(['viewer', 'operator', 'admin']);

    expect(isUserRole('admin')).toBe(true);
    expect(isUserRole('Admin')).toBe(false);
    expect(isUserRole('superadmin')).toBe(false);
    expect(isUserRole(undefined)).toBe(false);
    expect(isUserRole(42)).toBe(false);
  });

  it('hasAnyCapability short-circuits to true when one capability matches', () => {
    expect(hasAnyCapability('viewer', ['users:manage', 'devices:read'])).toBe(true);
    expect(hasAnyCapability('viewer', ['users:manage', 'audit:read'])).toBe(false);
    expect(hasAnyCapability('nope', ['devices:read'])).toBe(false);
  });

  it('exposes the capability list as immutable data', () => {
    expect(Object.isFrozen(ROLE_CAPABILITIES)).toBe(true);
  });
});
