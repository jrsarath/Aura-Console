/**
 * Pure TypeScript Matter 1.x QR Setup Payload codec (Base-38, 88-bit LSB-first).
 * Spec §5.1.3 & Matter Core Spec §5.1.3.1.
 */

const BASE38_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-.';
const BASE38_RADIX = 38;
const QR_PREFIX = 'MT:';

export const FORBIDDEN_MATTER_PASSCODES = new Set<number>([
  0, 11111111, 22222222, 33333333, 44444444, 55555555, 66666666, 77777777, 88888888, 99999999,
  12345678, 87654321,
]);

export interface MatterQrPayloadInput {
  version?: number;
  vendorId: number;
  productId: number;
  customFlow?: number;
  discoveryCapabilities: number;
  discriminator: number;
  passcode: number;
}

export interface DecodedMatterQrPayload {
  version: number;
  vendorId: number;
  productId: number;
  customFlow: number;
  discoveryCapabilities: number;
  discriminator: number;
  passcode: number;
}

export function isValidPasscode(passcode: number): boolean {
  return (
    Number.isInteger(passcode) &&
    passcode >= 1 &&
    passcode <= 99_999_998 &&
    !FORBIDDEN_MATTER_PASSCODES.has(passcode)
  );
}

function encodeBase38(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const remaining = bytes.length - i;
    const chunkLen = remaining >= 3 ? 3 : remaining;
    let value = 0;
    for (let j = 0; j < chunkLen; j += 1) {
      value += bytes[i + j]! * Math.pow(256, j);
    }
    const charCount = chunkLen === 3 ? 5 : chunkLen === 2 ? 4 : 2;
    for (let c = 0; c < charCount; c += 1) {
      out += BASE38_CHARS[value % BASE38_RADIX]!;
      value = Math.floor(value / BASE38_RADIX);
    }
  }
  return out;
}

function decodeBase38(encoded: string): Uint8Array {
  const bytes: number[] = [];
  let idx = 0;
  while (idx < encoded.length) {
    const remaining = encoded.length - idx;
    let charCount: number;
    let byteCount: number;
    if (remaining >= 5) {
      charCount = 5;
      byteCount = 3;
    } else if (remaining === 4) {
      charCount = 4;
      byteCount = 2;
    } else if (remaining === 2) {
      charCount = 2;
      byteCount = 1;
    } else {
      throw new Error(`Invalid Base-38 chunk length (${remaining})`);
    }

    let value = 0;
    let factor = 1;
    for (let c = 0; c < charCount; c += 1) {
      const ch = encoded[idx + c]!;
      const digit = BASE38_CHARS.indexOf(ch);
      if (digit < 0) {
        throw new Error(`Invalid Base-38 character "${ch}"`);
      }
      value += digit * factor;
      factor *= BASE38_RADIX;
    }

    const maxVal = Math.pow(256, byteCount);
    if (value >= maxVal) {
      throw new Error('Base-38 chunk overflows byte width');
    }

    for (let b = 0; b < byteCount; b += 1) {
      bytes.push((value >>> (8 * b)) & 0xff);
    }
    idx += charCount;
  }
  return new Uint8Array(bytes);
}

function writeBitsLsb(bytes: Uint8Array, bitOffset: number, bitLength: number, value: number): void {
  for (let i = 0; i < bitLength; i += 1) {
    const bit = (Math.floor(value / Math.pow(2, i)) & 1) !== 0;
    if (bit) {
      const pos = bitOffset + i;
      bytes[pos >> 3]! |= 1 << (pos & 7);
    }
  }
}

function readBitsLsb(bytes: Uint8Array, bitOffset: number, bitLength: number): number {
  let result = 0;
  for (let i = 0; i < bitLength; i += 1) {
    const pos = bitOffset + i;
    const bit = (bytes[pos >> 3]! >>> (pos & 7)) & 1;
    if (bit) {
      result += Math.pow(2, i);
    }
  }
  return result;
}

export function encodeQrPayload(input: MatterQrPayloadInput): string {
  const version = input.version ?? 0;
  const customFlow = input.customFlow ?? 0;

  if (!Number.isInteger(version) || version < 0 || version > 7) {
    throw new Error('version must be an integer 0..7');
  }
  if (!Number.isInteger(input.vendorId) || input.vendorId < 0 || input.vendorId > 0xffff) {
    throw new Error('vendorId must be 0..65535');
  }
  if (!Number.isInteger(input.productId) || input.productId < 0 || input.productId > 0xffff) {
    throw new Error('productId must be 0..65535');
  }
  if (!Number.isInteger(customFlow) || customFlow < 0 || customFlow > 3) {
    throw new Error('customFlow must be 0..3');
  }
  if (
    !Number.isInteger(input.discoveryCapabilities) ||
    input.discoveryCapabilities < 0 ||
    input.discoveryCapabilities > 0xff
  ) {
    throw new Error('discoveryCapabilities must be 0..255');
  }
  if (!Number.isInteger(input.discriminator) || input.discriminator < 0 || input.discriminator > 4095) {
    throw new Error('discriminator must be 0..4095');
  }
  if (!isValidPasscode(input.passcode)) {
    throw new Error('Invalid Matter passcode');
  }

  // 88 bits = 11 bytes
  const bytes = new Uint8Array(11);
  writeBitsLsb(bytes, 0, 3, version);
  writeBitsLsb(bytes, 3, 16, input.vendorId);
  writeBitsLsb(bytes, 19, 16, input.productId);
  writeBitsLsb(bytes, 35, 2, customFlow);
  writeBitsLsb(bytes, 37, 8, input.discoveryCapabilities);
  writeBitsLsb(bytes, 45, 12, input.discriminator);
  writeBitsLsb(bytes, 57, 27, input.passcode);
  // bits 84..87 remain 0 (padding)

  return `${QR_PREFIX}${encodeBase38(bytes)}`;
}

/**
 * Independent Matter QR payload decoder for validation (Spec §5.1).
 */
export function decodeQrPayload(qr: string): DecodedMatterQrPayload {
  const trimmed = qr.trim();
  if (!trimmed.startsWith(QR_PREFIX)) {
    throw new Error('Matter QR payload must start with "MT:"');
  }
  const encoded = trimmed.slice(QR_PREFIX.length);
  if (encoded.length < 19) {
    throw new Error('Matter QR payload is too short');
  }
  const bytes = decodeBase38(encoded);
  if (bytes.length < 11) {
    throw new Error('Decoded Matter QR payload is shorter than 88 bits');
  }

  const version = readBitsLsb(bytes, 0, 3);
  const vendorId = readBitsLsb(bytes, 3, 16);
  const productId = readBitsLsb(bytes, 19, 16);
  const customFlow = readBitsLsb(bytes, 35, 2);
  const discoveryCapabilities = readBitsLsb(bytes, 37, 8);
  const discriminator = readBitsLsb(bytes, 45, 12);
  const passcode = readBitsLsb(bytes, 57, 27);
  const padding = readBitsLsb(bytes, 84, 4);

  if (padding !== 0) {
    throw new Error('Non-zero padding bits in Matter QR payload');
  }
  if (!isValidPasscode(passcode)) {
    throw new Error('Decoded Matter passcode is invalid');
  }

  return {
    version,
    vendorId,
    productId,
    customFlow,
    discoveryCapabilities,
    discriminator,
    passcode,
  };
}
