import { describe, expect, it } from 'vitest';
import {
  deriveHardwareVerification,
  validateManufacturingEvidencePayload,
} from '@/modules/manufacturing-credentials/manufacturing-credentials.policy';

describe('manufacturing-credentials policy (Spec §6.5)', () => {
  it('derives honest-state hardwareVerification strictly on server side', () => {
    // Mock provider is ALWAYS mock_only even if client claims manufacturing_data_verified
    expect(deriveHardwareVerification('mock', 'manufacturing_data_verified', true)).toBe('mock_only');
    expect(deriveHardwareVerification('mock', 'not_verified', false)).toBe('mock_only');

    // No real target -> mock_only
    expect(deriveHardwareVerification('esp-matter', 'manufacturing_data_verified', false)).toBe(
      'mock_only',
    );

    // Real hardware ladder
    expect(deriveHardwareVerification('esp-matter', 'manufacturing_data_verified', true)).toBe(
      'manufacturing_verified',
    );
    expect(deriveHardwareVerification('esp-matter', 'partition_read_back', true)).toBe(
      'hardware_tested',
    );
    expect(deriveHardwareVerification('esptool', 'identity_confirmed', true)).toBe('hardware_tested');
    expect(deriveHardwareVerification('esp-matter', 'not_verified', true)).toBe('software_tested');
  });

  it('rejects path separators in references and toolchain metadata, and invalid SHA-256 digests', () => {
    expect(() =>
      validateManufacturingEvidencePayload({
        credentialReference: 'mfg-SEN-000001-cred',
        artifacts: [
          {
            type: 'manufacturing_partition',
            reference: 'mfg-SEN-000001-bin',
            sizeBytes: 1024,
            sha256: 'a'.repeat(64),
          },
        ],
        toolchain: { esptool: 'esptool.py' },
      }),
    ).not.toThrow();

    expect(() =>
      validateManufacturingEvidencePayload({
        credentialReference: '../secret/key.pem',
      }),
    ).toThrow(/opaque single-segment/);

    expect(() =>
      validateManufacturingEvidencePayload({
        toolchain: { esptool: '/usr/local/bin/esptool.py' },
      }),
    ).toThrow(/path separators/);

    expect(() =>
      validateManufacturingEvidencePayload({
        artifacts: [
          {
            type: 'manufacturing_partition',
            reference: 'mfg-bin',
            sizeBytes: 128,
            sha256: 'not-a-sha256',
          },
        ],
      }),
    ).toThrow(/64-character lowercase hex/);
  });
});
