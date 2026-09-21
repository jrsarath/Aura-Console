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

/**
 * Flattens the validation tree into one message.
 *
 * Nested DTOs (`@ValidateNested`) report their failures as children of the property, and class-validator
 * leaves the parent without constraints when that happens. Reporting only the top level would therefore
 * produce an empty 400 message, so children are collected and prefixed with their path
 * (`matter.vendorId: Matter vendor id must be ...`). Flat errors keep the original wording.
 */
const formatErrors = (errors: ValidationError[], propertyPath = ''): string =>
  errors
    .flatMap(error => {
      const path = propertyPath.length > 0 ? `${propertyPath}.${error.property}` : error.property;
      const own = Object.values(error.constraints ?? {});

      return [...own, ...collectChildMessages(error.children, path)];
    })
    .filter(Boolean)
    .join(', ');

const collectChildMessages = (children: ValidationError[] | undefined, path: string): string[] => {
  if (!children || children.length === 0) return [];

  return children.flatMap(child => {
    const childPath = `${path}.${child.property}`;
    const own = Object.values(child.constraints ?? {}).map(message => `${childPath}: ${message}`);

    return [...own, ...collectChildMessages(child.children, childPath)];
  });
};
