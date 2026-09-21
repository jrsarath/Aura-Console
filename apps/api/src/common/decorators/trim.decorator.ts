import { Transform } from 'class-transformer';

/**
 * Trims a string before its validators run.
 *
 * Format rules are strict on purpose (a code has to be usable as a device-id prefix forever), but a
 * stray space from a copy-paste is a typo, not an attacker-controlled value. Trimming is normalisation,
 * not coercion: a value that is not a string is passed through untouched so the field's own validators
 * reject it instead of this decorator silently inventing something.
 */
export const Trim = (): PropertyDecorator => Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value));
