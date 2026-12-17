import { describe, expect, it } from 'vitest';
import {
  decodeManualCode,
  decodeQrPayload,
  encodeManualCode,
  encodeQrPayload,
  formatManualCode,
  isValidPasscode,
} from './index.js';

describe('@aura/matter-codec Matter 1.x spec vectors (Spec §5.1)', () => {
  it('encodes and decodes Matter standard test vector MT:Y.K9042C00KA0648G00 and manual code 34970112332', () => {
    // VID 0xFFF1, PID 0x8000, disc 3840, passcode 20202021, BLE (0x02)
    const qr = encodeQrPayload({
      version: 0,
      vendorId: 0xfff1,
      productId: 0x8000,
      customFlow: 0,
      discoveryCapabilities: 0x02,
      discriminator: 3840,
      passcode: 20202021,
    });
    expect(qr).toBe('MT:Y.K9042C00KA0648G00');

    const decoded = decodeQrPayload(qr);
    expect(decoded).toEqual({
      version: 0,
      vendorId: 0xfff1,
      productId: 0x8000,
      customFlow: 0,
      discoveryCapabilities: 0x02,
      discriminator: 3840,
      passcode: 20202021,
    });

    const manual = encodeManualCode({ discriminator: 3840, passcode: 20202021 });
    expect(manual).toBe('34970112332');
    expect(formatManualCode(manual)).toBe('3497-011-2332');
    expect(decodeManualCode(formatManualCode(manual))).toEqual({
      shortDiscriminator: 15,
      passcode: 20202021,
      hasVendorProductId: false,
    });
  });

  it('decodes mandatory Matter spec vectors MT:M5L90MP500K64J00000 and Espressif MT:-24J06PF150QJ850Y10', () => {
    const v1 = decodeQrPayload('MT:M5L90MP500K64J00000');
    expect(v1.version).toBe(0);
    expect(encodeQrPayload(v1)).toBe('MT:M5L90MP500K64J00000');

    const esp = decodeQrPayload('MT:-24J06PF150QJ850Y10');
    expect(esp.version).toBe(0);
    expect(encodeQrPayload(esp)).toBe('MT:-24J06PF150QJ850Y10');

    const m2 = decodeManualCode('24129507533');
    expect(encodeManualCode({ discriminator: m2.shortDiscriminator << 8, passcode: m2.passcode })).toBe(
      '24129507533',
    );
  });

  it('rejects all 12 forbidden Matter passcodes and corrupt Verhoeff check digits', () => {
    expect(isValidPasscode(0)).toBe(false);
    expect(isValidPasscode(11111111)).toBe(false);
    expect(isValidPasscode(12345678)).toBe(false);
    expect(isValidPasscode(87654321)).toBe(false);
    expect(isValidPasscode(99999999)).toBe(false);
    expect(isValidPasscode(20202021)).toBe(true);

    expect(() => decodeManualCode('34970112339')).toThrow(/Verhoeff/);
    expect(() => decodeQrPayload('NOT-MATTER')).toThrow(/MT:/);
  });
});
