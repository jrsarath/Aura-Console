import { assertSafeProvisioningSpecification } from '@aura/contracts';

/**
 * Agent-side mirror of the API specification firewall (Spec §7.1 invariant #1).
 * Rejects any specification containing shell/executable/path keys before touching hardware.
 */
export function validateJobSpecification(spec: unknown): void {
  if (spec === null || typeof spec !== 'object' || Array.isArray(spec)) {
    throw new Error('CONFIGURATION_INVALID: provisioning specification must be an object');
  }
  assertSafeProvisioningSpecification(spec);
}
