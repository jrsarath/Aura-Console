import { Controller, Get, HttpCode, HttpStatus } from '@nestjs/common';

/**
 * Liveness probe. Returns 200 with an empty body, exactly as before.
 *
 * `@HttpCode` matters: Nest would otherwise answer a GET with 200 by default, which happens to match,
 * but stating it keeps the contract explicit if the method is ever changed.
 */
@Controller()
export class HealthController {
  @Get()
  @HttpCode(HttpStatus.OK)
  public index(): void {
    // Intentionally empty: the status code is the entire response.
  }
}

export default HealthController;
