/**
 * Pure TypeScript Matter 1.x 11-digit Manual Pairing Code codec (Spec §5.1).
 */
import { isValidPasscode } from './qr.js';
import { computeVerhoeffCheckDigit, validateVerhoeffCheckDigit } from './verhoeff.js';

export interface ManualCodeInput {
  discriminator: number;
  passcode: number;
}

export interface DecodedManualCode {
  shortDiscriminator: number;
  passcode: number;
  hasVendorProductId: boolean;
  vendorId?: number;
  productId?: number;
}

export function encodeManualCode(input: ManualCodeInput): string {
  if (!Number.isInteger(input.discriminator) || input.discriminator < 0 || input.discriminator > 4095) {
    throw new Error('discriminator must be 0..4095');
  }
  if (!isValidPasscode(input.passcode)) {
    throw new Error('Invalid Matter passcode');
  }

  const shortDiscriminator = (input.discriminator >>> 8) & 0xf;
  const chunk1 = (shortDiscriminator >>> 2) & 0x3; // vidPidPresent = 0
  const chunk2 = ((shortDiscriminator & 0x3) << 14) | (input.passcode & 0x3fff);
  const chunk3 = (input.passcode >>> 14) & 0x1fff;

  const payload =
    String(chunk1) + String(chunk2).padStart(5, '0') + String(chunk3).padStart(4, '0');
  const checkDigit = computeVerhoeffCheckDigit(payload);
  return `${payload}${checkDigit}`;
}

export function formatManualCode(rawDigits: string): string {
  const digits = rawDigits.replace(/[-\s]/g, '');
  if (digits.length === 11) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 7)}-${digits.slice(7, 11)}`;
  }
  if (digits.length === 21) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 7)}-${digits.slice(7, 11)}-${digits.slice(11, 15)}-${digits.slice(15, 18)}-${digits.slice(18, 21)}`;
  }
  throw new Error(`Manual pairing code must be 11 or 21 digits (got ${digits.length})`);
}

export function decodeManualCode(rawCode: string): DecodedManualCode {
  const digits = rawCode.replace(/[-\s]/g, '');
  if (digits.length !== 11 && digits.length !== 21) {
    throw new Error(`Manual pairing code must be 11 or 21 digits (got ${digits.length})`);
  }
  if (!validateVerhoeffCheckDigit(digits)) {
    throw new Error('Manual pairing code failed Verhoeff check digit validation');
  }

  const chunk1 = Number.parseInt(digits.slice(0, 1), 10);
  const chunk2 = Number.parseInt(digits.slice(1, 6), 10);
  const chunk3 = Number.parseInt(digits.slice(6, 10), 10);

  const hasVendorProductId = ((chunk1 >>> 2) & 1) === 1;
  if (hasVendorProductId && digits.length !== 21) {
    throw new Error('Manual code sets VID/PID bit but is not 21 digits');
  }
  if (!hasVendorProductId && digits.length !== 11) {
    throw new Error('21-digit manual code must set VID/PID bit');
  }

  const shortDiscHigh = chunk1 & 0x3;
  const shortDiscLow = (chunk2 >>> 14) & 0x3;
  const shortDiscriminator = (shortDiscHigh << 2) | shortDiscLow;
  const passcode = (chunk3 << 14) | (chunk2 & 0x3fff);

  if (!isValidPasscode(passcode)) {
    throw new Error('Decoded manual code passcode is invalid');
  }

  if (hasVendorProductId) {
    const vendorId = Number.parseInt(digits.slice(10, 15), 10);
    const productId = Number.parseInt(digits.slice(15, 20), 10);
    return { shortDiscriminator, passcode, hasVendorProductId, vendorId, productId };
  }

  return { shortDiscriminator, passcode, hasVendorProductId };
}
