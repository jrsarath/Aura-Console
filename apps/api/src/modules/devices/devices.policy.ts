import {
  allowedTransitions,
  canTransition,
  DEVICE_TRANSITIONS,
  type DeviceStatus,
} from '@aura/contracts';
import { HttpStatus } from '@nestjs/common';
import { ApiException } from '@/common/errors/api-exception';

export const MAX_DEVICE_SEQUENCE = 999_999;

export function formatPublicDeviceId(productCode: string, sequence: number): string {
  if (sequence < 1 || sequence > MAX_DEVICE_SEQUENCE) {
    throw new ApiException(
      HttpStatus.CONFLICT,
      'SEQUENCE_EXHAUSTED',
      `Public device ID sequence exhausted for product ${productCode}`,
    );
  }
  return `${productCode}-${String(sequence).padStart(6, '0')}`;
}

/**
 * Normalizes an EUI-48 MAC address (accepts AA:BB:CC:DD:EE:FF, aa-bb-..., or 12 raw hex chars)
 * into canonical lowercase colon-separated form `aa:bb:cc:dd:ee:ff` (Spec §2.4).
 */
export function normalizeMacAddress(raw: string): string {
  const hex = raw.trim().replace(/[:-]/g, '').toLowerCase();
  if (!/^[0-9a-f]{12}$/.test(hex)) {
    throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Invalid EUI-48 MAC address');
  }
  return hex.match(/.{2}/g)!.join(':');
}

/**
 * Normalizes an ESP32 eFuse ID into canonical uppercase 12- or 16-character hex (Spec §2.4).
 */
export function normalizeEfuseId(raw: string): string {
  const cleaned = raw.trim().replace(/^0x/i, '').replace(/[:-]/g, '').toUpperCase();
  if (!/^[0-9A-F]{12}$/.test(cleaned) && !/^[0-9A-F]{16}$/.test(cleaned)) {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'VALIDATION_FAILED',
      'eFuse ID must be 12 or 16 hexadecimal characters',
    );
  }
  return cleaned;
}

export function normalizeSerialNumber(raw: string): string {
  const normalized = raw.trim().toUpperCase();
  if (normalized.length === 0 || normalized.length > 64) {
    throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Invalid serial number');
  }
  return normalized;
}

export function assertDeviceTransition(from: DeviceStatus, to: DeviceStatus): void {
  if (from === to) return;
  if (!canTransition(DEVICE_TRANSITIONS, from, to)) {
    throw new ApiException(
      HttpStatus.CONFLICT,
      'INVALID_TRANSITION',
      `Cannot transition device from "${from}" to "${to}"`,
      {
        details: {
          from,
          to,
          allowed: allowedTransitions(DEVICE_TRANSITIONS, from),
        },
      },
    );
  }
}
