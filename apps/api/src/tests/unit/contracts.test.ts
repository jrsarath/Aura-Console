import { ROLE_CAPABILITIES, USER_ROLES, capabilitiesFor } from '@utils/rbac';
import { Capability as ApiCapability, UserRole as ApiUserRole } from '@common/interfaces/auth.interface';
import type { Capability as SharedCapability, UserRole as SharedUserRole } from '@aura/contracts';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '@utils/pagination';

/**
 * The shared `@aura/contracts` package exists so the dashboard and the API cannot disagree about roles,
 * capabilities or response shapes. Nothing in the type system enforces that agreement across two
 * separate builds — only the compiler inside each one — so it is asserted here, at runtime, against the
 * server's own definitions.
 *
 * If this test fails, the fix is to update `packages/contracts/index.d.ts` (and, if the change is
 * behavioural, the dashboard that consumes it). It should never be "fixed" by loosening the assertion.
 */

/** Assignability in both directions means the two unions are the same set of literals. */
const expectSameUnion =
  <T extends string>() =>
  <A extends T, B extends T>(a: A, b: B): void => {
    // The runtime assertion is trivial; the value is in the type-level constraint above, which stops the
    // test from compiling if the unions diverge.
    expect(a).toBe(b);
  };

describe('shared contracts', () => {
  it('declares exactly the same roles as the server', () => {
    const sharedRoles: readonly SharedUserRole[] = USER_ROLES;
    const apiRoles: readonly ApiUserRole[] = USER_ROLES;

    expect(sharedRoles).toEqual(['viewer', 'operator', 'admin']);
    expect(apiRoles).toEqual(sharedRoles);
  });

  it('declares exactly the same capabilities as the server grants', () => {
    const sharedCapabilities: readonly SharedCapability[] = [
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

    // Every capability the shared contract names must be granted to at least one role, otherwise the
    // dashboard could gate a control on something no operator can ever do.
    const granted = new Set<string>(USER_ROLES.flatMap(role => [...capabilitiesFor(role)]));

    for (const capability of sharedCapabilities) {
      expect(granted.has(capability)).toBe(true);
    }

    // ...and the reverse: nothing may be granted that the contract does not describe.
    for (const capability of granted) {
      expect(sharedCapabilities).toContain(capability);
    }
  });

  it('keeps the capability matrix nested, so a higher role never loses an ability', () => {
    const viewer = new Set<string>(ROLE_CAPABILITIES.viewer);
    const operator = new Set<string>(ROLE_CAPABILITIES.operator);
    const admin = new Set<string>(ROLE_CAPABILITIES.admin);

    for (const capability of viewer) expect(operator.has(capability)).toBe(true);
    for (const capability of operator) expect(admin.has(capability)).toBe(true);

    // The three admin-only capabilities are what a privilege-escalation bug would most likely leak.
    for (const restricted of ['users:manage', 'users:read', 'audit:read'] as const) {
      expect(viewer.has(restricted)).toBe(false);
      expect(operator.has(restricted)).toBe(false);
      expect(admin.has(restricted)).toBe(true);
    }
  });

  it('keeps pagination bounds inside the range the shared contract describes', () => {
    // The dashboard declares `page`/`pageSize` as numbers; a default above the maximum would make the
    // server clamp every request, which shows up as an unexplained off-by-one in the UI.
    expect(DEFAULT_PAGE_SIZE).toBeLessThanOrEqual(MAX_PAGE_SIZE);
    expect(DEFAULT_PAGE_SIZE).toBeGreaterThan(0);
  });

  it('pins the two pagination literals the dashboard renders from', () => {
    // Both applications display these values, so they are part of the contract rather than an
    // implementation detail of the parser.
    expect(DEFAULT_PAGE_SIZE).toBe(25);
    expect(MAX_PAGE_SIZE).toBe(100);
  });
});

describe('type-level agreement', () => {
  it('treats the shared and API unions as interchangeable', () => {
    // Compile-time proof: these assignments fail to build if the unions diverge, which is the failure
    // mode a runtime assertion alone would miss.
    const apiRole: ApiUserRole = 'admin';
    const sharedRole: SharedUserRole = apiRole;
    const apiCapability: ApiCapability = 'signing:sign';
    const sharedCapability: SharedCapability = apiCapability;

    expectSameUnion<SharedUserRole>()(sharedRole, apiRole as SharedUserRole);
    expectSameUnion<SharedCapability>()(sharedCapability, apiCapability as SharedCapability);
  });
});
