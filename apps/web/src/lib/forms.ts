import { z } from 'zod';

/**
 * Form-field helpers shared by the catalogue dialogs.
 *
 * Every optional value is entered as text, so "not configured" arrives as an empty string while a real
 * value arrives as digits. These helpers keep that distinction explicit: an empty input is never coerced
 * to `0`, and a half-typed number is rejected here rather than being sent and rejected by the server.
 *
 * The parsed shape of a field is always the string the operator typed — all conversion happens in the
 * `to*` helpers at submit time. That keeps the form values and the schema the same type, which is what
 * lets `react-hook-form` and `zodResolver` agree without casts.
 */

/** Blank, or a whole number inside the range. Digits only: `1e3`, `+5` and `1.5` are rejected. */
export const optionalIntegerField = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .refine(value => value === '' || (/^\d+$/.test(value) && Number(value) >= min && Number(value) <= max), {
      message: `${label} must be a whole number between ${min} and ${max}`,
    });

export const optionalTextField = (label: string, maxLength: number) =>
  z.string().trim().max(maxLength, `${label} must be at most ${maxLength} characters`);

/** Absent when the operator left the field blank — how a create omits a value it does not have. */
export const toOptionalNumber = (value: string): number | undefined => (value === '' ? undefined : Number(value));

/** `null` when the operator cleared the field — how a PATCH asks the API to clear an optional value. */
export const toNullableNumber = (value: string): number | null => (value === '' ? null : Number(value));

export const toOptionalText = (value: string): string | undefined => (value === '' ? undefined : value);

export const toNullableText = (value: string): string | null => (value === '' ? null : value);
