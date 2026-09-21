import { ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { BodyValidationPipe } from '@common/pipes/validation.pipe';

/**
 * The request-body gate.
 *
 * Two behaviours are load-bearing and easy to lose when the pipe is adjusted:
 *
 * 1. **Unknown properties are rejected, not ignored.** Otherwise a caller could smuggle `role: "admin"`
 *    past a DTO into a handler that reads `req.body` directly.
 * 2. **Only bodies are validated.** Query strings are parsed by the services that own them
 *    (`@utils/pagination` clamps page sizes leniently), so transforming them here would change how
 *    pagination behaves — and a `page=abc` that used to fall back to page 1 would start returning 400.
 */

class ExampleDto {
  @IsEmail({}, { message: 'A valid email address is required' })
  @MaxLength(320)
  email: string;

  @IsString({ message: 'Password is required' })
  @MinLength(1, { message: 'Password is required' })
  password: string;
}

const body = (overrides: Partial<ArgumentMetadata> = {}): ArgumentMetadata => ({
  type: 'body',
  metatype: ExampleDto,
  data: undefined,
  ...overrides,
});

const pipe = new BodyValidationPipe();

describe('BodyValidationPipe', () => {
  it('accepts a well-formed body and hands the handler a DTO instance', async () => {
    const result = await pipe.transform({ email: 'ops@aura.test', password: 'a-long-enough-password' }, body());

    // An instance, not the raw object: that is what makes the declared property types real at runtime.
    expect(result).toBeInstanceOf(ExampleDto);
    expect(result).toMatchObject({ email: 'ops@aura.test' });
  });

  it('rejects a body that fails its constraints, with the DTO messages', async () => {
    await expect(pipe.transform({ email: 'not-an-email', password: 'x' }, body())).rejects.toBeInstanceOf(BadRequestException);

    await expect(pipe.transform({ email: 'not-an-email', password: 'x' }, body())).rejects.toThrow(/valid email address/);
  });

  it('rejects unknown properties, so a caller cannot smuggle fields into the handler', async () => {
    await expect(pipe.transform({ email: 'ops@aura.test', password: 'a-long-enough-password', role: 'admin' }, body())).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects a body that is missing a required field', async () => {
    await expect(pipe.transform({ email: 'ops@aura.test' }, body())).rejects.toBeInstanceOf(BadRequestException);
  });

  it('leaves query strings and route params untouched', async () => {
    // The lenient values the list endpoints rely on must survive: `page=abc` reaches
    // `parsePagination`, which falls back to page 1 rather than failing the request.
    const query = { page: 'abc', pageSize: '1000000' };

    await expect(pipe.transform(query, body({ type: 'query', metatype: ExampleDto }))).resolves.toEqual(query);
    await expect(pipe.transform({ id: 'not-an-object-id' }, body({ type: 'param', metatype: ExampleDto }))).resolves.toEqual({
      id: 'not-an-object-id',
    });
  });

  it('passes primitives and absent bodies through', async () => {
    // A handler that takes a raw `@Body()` (no DTO) must keep working.
    await expect(pipe.transform({ anything: true }, body({ metatype: Object }))).resolves.toEqual({ anything: true });
    await expect(pipe.transform(undefined, body())).resolves.toBeUndefined();
    await expect(pipe.transform({}, body({ metatype: undefined }))).resolves.toEqual({});
  });
});
