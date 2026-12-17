/**
 * Cross-plane security boundaries and identifier validation patterns (Spec §1.4, §2.4, §7.1).
 */

/** Opaque single-path-segment reference allowed across bench -> control plane boundary. */
export const MANUFACTURING_REFERENCE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

/** Product code (2-8 uppercase alphanumeric, starts with letter). */
export const PRODUCT_CODE_PATTERN = /^[A-Z][A-Z0-9]{1,7}$/;

/** Server-minted public device ID (<PRODUCT_CODE>-<6-digit sequence>). */
export const PUBLIC_DEVICE_ID_PATTERN = /^[A-Z][A-Z0-9]{1,7}-\d{6}$/;

/** Manufacturing agent identifier (lowercase slug, 2-64 chars). */
export const AGENT_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{1,63}$/;

/**
 * Keys that MUST NEVER appear anywhere inside a provisioning job specification,
 * enforced on BOTH the API (control plane) and Manufacturing Agent (execution plane).
 */
export const SPECIFICATION_FORBIDDEN_KEYS = [
  'command',
  'cmd',
  'shell',
  'script',
  'exec',
  'execute',
  'args',
  'argv',
  'binary',
  'executable',
  'path',
  'filepath',
  'cwd',
  'env',
  'sudo',
  'bash',
  'sh',
] as const;

const FORBIDDEN_KEY_SET = new Set<string>(SPECIFICATION_FORBIDDEN_KEYS);

export function isSafeManufacturingReference(value: string): boolean {
  return MANUFACTURING_REFERENCE_PATTERN.test(value);
}

export function isPublicDeviceId(value: string): boolean {
  return PUBLIC_DEVICE_ID_PATTERN.test(value);
}

/**
 * Recursively scans a provisioning specification object for forbidden execution keys.
 * Returns the dot-path of the first forbidden key found, or null when safe.
 */
export function findForbiddenSpecificationKey(
  value: unknown,
  prefix = '',
  seen = new WeakSet<object>(),
): string | null {
  if (value === null || typeof value !== 'object') {
    return null;
  }

  if (seen.has(value)) {
    return null;
  }
  seen.add(value);

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const hit = findForbiddenSpecificationKey(value[i], `${prefix}[${i}]`, seen);
      if (hit !== null) {
        return hit;
      }
    }
    return null;
  }

  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    const keyPath = prefix ? `${prefix}.${key}` : key;
    if (FORBIDDEN_KEY_SET.has(key.toLowerCase())) {
      return keyPath;
    }
    const hit = findForbiddenSpecificationKey(nested, keyPath, seen);
    if (hit !== null) {
      return hit;
    }
  }

  return null;
}

export function assertSafeProvisioningSpecification(spec: unknown): void {
  const violation = findForbiddenSpecificationKey(spec);
  if (violation !== null) {
    throw new Error(`CONFIGURATION_INVALID: forbidden specification key "${violation}"`);
  }
}

export function assertSafePathSegment(segment: string): void {
  if (
    segment.length === 0 ||
    segment === '.' ||
    segment === '..' ||
    segment.startsWith('.') ||
    segment.includes('/') ||
    segment.includes('\\') ||
    segment.includes('\0')
  ) {
    throw new Error(`Invalid path segment: "${segment}"`);
  }
}
