import { ArgumentMetadata, BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate, ValidationError } from 'class-validator';

/**
 * Body validation, preserving the previous middleware's contract exactly.
 *
 * `whitelist` plus `forbidNonWhitelisted` is deliberate: a caller cannot smuggle extra properties (such
 * as `role`) past a DTO into a handler. The 400 message is the concatenation of the constraint
 * messages, which is what the dashboard displays.
 *
 * Applied globally so every body is checked, while query strings keep being parsed by the services that
 * own them (`@utils/pagination` and friends) — those are lenient by design and are not DTOs.
 */
@Injectable()
export class BodyValidationPipe implements PipeTransform {
  public async transform(value: unknown, metadata: ArgumentMetadata): Promise<unknown> {
    const { metatype, type } = metadata;

    if (type !== 'body' || !metatype || !isDto(metatype) || value === undefined || value === null) return value;

    const instance = plainToInstance(metatype, value);
    const errors = await validate(instance as object, {
      skipMissingProperties: false,
      whitelist: true,
      forbidNonWhitelisted: true,
    });

    if (errors.length > 0) throw new BadRequestException(formatErrors(errors));

    return instance;
  }
}

/** DTOs are the decorated classes; primitives and `Object` are passed through untouched. */
const isDto = (metatype: unknown): boolean => {
  if (typeof metatype !== 'function') return false;
  const primitives: unknown[] = [String, Boolean, Number, Array, Object, Buffer];
  return !primitives.includes(metatype);
};

/** `constraints` is optional on a `ValidationError`, so both shapes are handled. */
const formatErrors = (errors: ValidationError[]): string =>
  errors
    .map(error => Object.values(error.constraints ?? {}).join(', '))
    .filter(Boolean)
    .join(', ');
