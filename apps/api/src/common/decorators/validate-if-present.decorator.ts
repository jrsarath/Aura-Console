import { ValidateIf } from 'class-validator';

/**
 * Applies the remaining decorators on a property only when the request actually sent it.
 *
 * `@IsOptional()` is not usable for a field that must not accept `null`: it skips validation for both
 * `null` and `undefined`, so `{"name": null}` would reach the service layer and be interpreted as
 * "clear the name" on a field that has no meaningful empty state. This decorator narrows the skip to
 * `undefined` (property absent), leaving `null` to fail the field's own validators — which is how the
 * update DTOs express "an omitted field is unchanged, an explicit `null` clears a nullable field".
 *
 * Nullable fields keep using `@IsOptional()`, where `null` is a legitimate value.
 */
export const ValidateIfPresent = (): PropertyDecorator => ValidateIf((_object: unknown, value: unknown) => value !== undefined);
