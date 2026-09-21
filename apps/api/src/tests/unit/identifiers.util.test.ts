import {
  CHIP_PATTERN,
  COMMISSIONING_MODES,
  FIRMWARE_REFERENCE_PART_PATTERN,
  FLASH_SIZE_MAX_BYTES,
  HARDWARE_REVISION_CODE_PATTERN,
  MATTER_DEVICE_TYPE_MAX,
  MATTER_DEVICE_TYPE_MIN,
  MATTER_PRODUCT_ID_MAX,
  MATTER_VENDOR_ID_MAX,
  PROVISIONING_PROVIDER_PATTERN,
  PRODUCT_CODE_PATTERN,
  isCommissioningMode,
  normalizeProductCode,
  normalizeRevisionCode,
  slugify,
} from '@utils/identifiers.util';

/**
 * These patterns are a stored-data contract: a product code becomes the prefix of a future public
 * device id, so a value that slips through here is a value the platform can never take back. The tests
 * therefore check the rejections as carefully as the acceptances.
 */

describe('product codes', () => {
  it('accepts short alphanumeric codes that start with a letter', () => {
    for (const code of ['AU', 'AURS', 'AUSP', 'AUSW', 'A1B2C3D4']) {
      expect(PRODUCT_CODE_PATTERN.test(code)).toBe(true);
    }
  });

  it('accepts any case, because the service uppercases before it stores', () => {
    expect(PRODUCT_CODE_PATTERN.test('aurs')).toBe(true);
    expect(normalizeProductCode('  aurs ')).toBe('AURS');
    expect(normalizeProductCode('AusP')).toBe('AUSP');
  });

  it('rejects codes a device-id parser could not round-trip', () => {
    // Leading digit or separator, embedded separators, whitespace, and out-of-range lengths.
    for (const code of ['1AURS', '-AURS', 'AUR-S', 'AUR S', 'AURS-', 'A', 'AURS12345', '', 'AURS/1']) {
      expect(PRODUCT_CODE_PATTERN.test(code)).toBe(false);
    }
  });
});

describe('hardware revision codes', () => {
  it('accepts the shapes operators actually use', () => {
    for (const code of ['REV-A', 'V2', '2024.1', 'rev_a', 'r1']) {
      expect(HARDWARE_REVISION_CODE_PATTERN.test(code)).toBe(true);
    }
  });

  it('rejects separators that would break the OTA path segment', () => {
    for (const code of ['/', '../A', 'REV A', '-REV', '.REV', 'REV/A', 'A'.repeat(33)]) {
      expect(HARDWARE_REVISION_CODE_PATTERN.test(code)).toBe(false);
    }
  });

  it('normalises to uppercase', () => {
    expect(normalizeRevisionCode(' rev-a ')).toBe('REV-A');
  });

  it('uses the same charset as the chip field', () => {
    expect(CHIP_PATTERN.source).toEqual(HARDWARE_REVISION_CODE_PATTERN.source);
    expect(CHIP_PATTERN.test('ESP32-C6')).toBe(true);
    expect(CHIP_PATTERN.test('esp32-c6')).toBe(true);
    expect(CHIP_PATTERN.test('../etc/passwd')).toBe(false);
  });
});

describe('provisioning providers', () => {
  it('accepts registry-style identifiers', () => {
    for (const provider of ['esptool', 'esp-matter', 'custom.aura.v1', 'idf_v5']) {
      expect(PROVISIONING_PROVIDER_PATTERN.test(provider)).toBe(true);
    }
  });

  it('rejects anything that could be read as a command or a path', () => {
    for (const provider of ['/bin/sh', 'esptool; rm -rf /', 'esptool && curl evil', '$(whoami)', 'esp matter', './esptool', '']) {
      expect(PROVISIONING_PROVIDER_PATTERN.test(provider)).toBe(false);
    }
  });
});

describe('firmware reference parts', () => {
  it('matches the charset the device-facing OTA routes accept', () => {
    expect(FIRMWARE_REFERENCE_PART_PATTERN.test('sensor')).toBe(true);
    expect(FIRMWARE_REFERENCE_PART_PATTERN.test('aura-sensor.bin')).toBe(true);
    expect(FIRMWARE_REFERENCE_PART_PATTERN.test('v1.2.3.bin')).toBe(true);
  });

  it('rejects traversal segments and absolute paths, so they cannot be persisted', () => {
    for (const part of ['..', '../..', '../../etc/passwd', '.hidden', '/etc/passwd', 'a/b', 'a\\b', '', 'x'.repeat(65)]) {
      expect(FIRMWARE_REFERENCE_PART_PATTERN.test(part)).toBe(false);
    }
  });
});

describe('matter identifier ranges', () => {
  it('treats vendor, product and device type ids as 16-bit values', () => {
    expect(MATTER_VENDOR_ID_MAX).toBe(65535);
    expect(MATTER_PRODUCT_ID_MAX).toBe(65535);
    expect(MATTER_DEVICE_TYPE_MIN).toBe(0);
    expect(MATTER_DEVICE_TYPE_MAX).toBe(65535);
  });
});

describe('flash sizes', () => {
  it('stores bytes, up to one gibibyte', () => {
    expect(FLASH_SIZE_MAX_BYTES).toBe(1073741824);
  });
});

describe('commissioning modes', () => {
  it('describes how a code is produced, never the code itself', () => {
    expect(COMMISSIONING_MODES).toEqual(['random', 'fixed', 'derived']);
  });

  it('recognises only the declared modes', () => {
    expect(isCommissioningMode('random')).toBe(true);
    expect(isCommissioningMode('fixed')).toBe(true);
    expect(isCommissioningMode('derived')).toBe(true);

    // A stored discriminator or passcode would be a secret in the wrong collection.
    for (const value of ['1234', '3840', '0001', 'RANDOM', '', undefined, null, 42, {}, []]) {
      expect(isCommissioningMode(value)).toBe(false);
    }
  });
});

describe('slugify', () => {
  it('reduces a display name to a url-safe slug', () => {
    expect(slugify('Aura Sensor')).toBe('aura-sensor');
    expect(slugify('  Aura   Plug  ')).toBe('aura-plug');
    expect(slugify('Aura/Switch (Gen 2)')).toBe('aura-switch-gen-2');
  });

  it('strips diacritics rather than transliterating them', () => {
    expect(slugify('Aurá Sénsör')).toBe('aura-sensor');
    expect(slugify('Ærø Plug')).toBe('r-plug');
  });

  it('falls back when a name yields nothing usable', () => {
    expect(slugify('!!!')).toBe('product');
    expect(slugify('', 'device')).toBe('device');
  });

  it('is deterministic and never leaves a trailing dash after truncation', () => {
    const long = `${'a'.repeat(79)} b c`;
    const slug = slugify(long);

    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug.endsWith('-')).toBe(false);
    expect(slugify(long)).toBe(slug);
  });
});
