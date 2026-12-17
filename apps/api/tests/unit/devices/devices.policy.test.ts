import { BATCH_STATUSES, BATCH_TRANSITIONS, canTransition, DEVICE_STATUSES, DEVICE_TRANSITIONS } from '@aura/contracts';
import { describe, expect, it } from 'vitest';
import {
  assertDeviceTransition,
  formatPublicDeviceId,
  normalizeEfuseId,
  normalizeMacAddress,
} from '@/modules/devices/devices.policy';
import { deriveProductSlug } from '@/modules/products/products.mapper';

describe('M4 & M5 Policies and State Machines (Spec §2.3, §2.4)', () => {
  it('normalizes MAC addresses and eFuse IDs strictly', () => {
    expect(normalizeMacAddress('AA:BB:CC:DD:EE:FF')).toBe('aa:bb:cc:dd:ee:ff');
    expect(normalizeMacAddress('aa-bb-cc-dd-ee-ff')).toBe('aa:bb:cc:dd:ee:ff');
    expect(normalizeMacAddress('aabbccddeeff')).toBe('aa:bb:cc:dd:ee:ff');
    expect(() => normalizeMacAddress('not-a-mac')).toThrow(/MAC/);

    expect(normalizeEfuseId('0xaabbccddeeff')).toBe('AABBCCDDEEFF');
    expect(normalizeEfuseId('0123456789abcdef')).toBe('0123456789ABCDEF');
    expect(() => normalizeEfuseId('1234')).toThrow(/eFuse/);
  });

  it('formats 6-digit zero-padded publicDeviceId and rejects sequence > 999999', () => {
    expect(formatPublicDeviceId('AURS', 1)).toBe('AURS-000001');
    expect(formatPublicDeviceId('AURA5', 42)).toBe('AURA5-000042');
    expect(() => formatPublicDeviceId('AURS', 1_000_000)).toThrow(/exhausted/i);
  });

  it('derives lowercase slugs cleanly', () => {
    expect(deriveProductSlug('Aura Smart Switch v2')).toBe('aura-smart-switch-v2');
  });

  it('enforces exact Batch and Device transition tables over full cartesian product', () => {
    const allowedBatchPairs = new Set(['draft->active', 'draft->cancelled', 'active->completed', 'active->cancelled']);
    for (const from of BATCH_STATUSES) {
      for (const to of BATCH_STATUSES) {
        expect(canTransition(BATCH_TRANSITIONS, from, to)).toBe(allowedBatchPairs.has(`${from}->${to}`));
      }
    }

    const allowedDevicePairs = new Set([
      'registered->provisioning_ready',
      'registered->retired',
      'provisioning_ready->provisioned',
      'provisioning_ready->registered',
      'provisioning_ready->retired',
      'provisioned->verified',
      'provisioned->provisioning_ready',
      'provisioned->retired',
      'verified->ready',
      'verified->provisioned',
      'verified->retired',
      'ready->retired',
    ]);
    for (const from of DEVICE_STATUSES) {
      for (const to of DEVICE_STATUSES) {
        if (from === to) continue;
        const ok = allowedDevicePairs.has(`${from}->${to}`);
        expect(canTransition(DEVICE_TRANSITIONS, from, to)).toBe(ok);
        if (ok) {
          expect(() => assertDeviceTransition(from, to)).not.toThrow();
        } else {
          expect(() => assertDeviceTransition(from, to)).toThrow(/Cannot transition device/);
        }
      }
    }
  });
});
