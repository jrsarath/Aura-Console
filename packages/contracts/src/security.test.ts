import { describe, expect, it } from 'vitest';
import {
  assertSafePathSegment,
  assertSafeProvisioningSpecification,
  capabilitiesForRole,
  findForbiddenSpecificationKey,
  isPublicDeviceId,
  isSafeManufacturingReference,
  roleHasCapability,
} from './index.js';

describe('@aura/contracts security & RBAC invariants', () => {
  it('enforces nested three-role RBAC hierarchy', () => {
    const viewer = capabilitiesForRole('viewer');
    const operator = capabilitiesForRole('operator');
    const admin = capabilitiesForRole('admin');

    expect(viewer.every((cap) => operator.includes(cap))).toBe(true);
    expect(operator.every((cap) => admin.includes(cap))).toBe(true);

    expect(roleHasCapability('viewer', 'manufacturing-credentials:read')).toBe(false);
    expect(roleHasCapability('operator', 'manufacturing-credentials:read')).toBe(true);
    expect(roleHasCapability('operator', 'agent-credentials:read')).toBe(false);
    expect(roleHasCapability('admin', 'agent-credentials:write')).toBe(true);
  });

  it('rejects forbidden execution keys anywhere in a provisioning specification', () => {
    expect(
      findForbiddenSpecificationKey({
        jobId: 'job-1',
        matter: { vendorId: 0xfff1, productId: 0x8000 },
      }),
    ).toBeNull();

    expect(
      findForbiddenSpecificationKey({
        jobId: 'job-1',
        nested: [{ Command: 'esptool' }],
      }),
    ).toBe('nested[0].Command');

    expect(() =>
      assertSafeProvisioningSpecification({
        tooling: { executable: '/usr/bin/esptool' },
      }),
    ).toThrow(/CONFIGURATION_INVALID/);
  });

  it('validates opaque single-segment manufacturing references and public device IDs', () => {
    expect(isSafeManufacturingReference('mfg-partition_01.bin')).toBe(true);
    expect(isSafeManufacturingReference('../secret.pem')).toBe(false);
    expect(isSafeManufacturingReference('/etc/passwd')).toBe(false);

    expect(isPublicDeviceId('AURS-000001')).toBe(true);
    expect(isPublicDeviceId('AURA5-000001')).toBe(true);
    expect(isPublicDeviceId('aurs-000001')).toBe(false);
  });

  it('rejects unsafe filesystem path segments', () => {
    expect(() => assertSafePathSegment('climate')).not.toThrow();
    expect(() => assertSafePathSegment('..')).toThrow();
    expect(() => assertSafePathSegment('.hidden')).toThrow();
    expect(() => assertSafePathSegment('a/b')).toThrow();
  });
});
