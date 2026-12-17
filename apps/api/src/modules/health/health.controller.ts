import { Controller, Get, HttpCode, Res } from '@nestjs/common';
import type { Response } from 'express';

/**
 * Surface 1 — Health (Spec §1.3).
 */
@Controller()
export class HealthController {
  @Get()
  @HttpCode(200)
  health(@Res() res: Response): void {
    res.status(200).end();
  }
}
