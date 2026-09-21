import { Module } from '@nestjs/common';
import { AuditModule } from '@modules/audit/audit.module';
import { AuthModule } from '@modules/auth/auth.module';
import { FirmwareModule } from '@modules/firmware/firmware.module';
import { HealthModule } from '@modules/health/health.module';
import { LogsModule } from '@modules/logs/logs.module';
import { OtaModule } from '@modules/ota/ota.module';
import { SigningModule } from '@modules/signing/signing.module';
import { UsersModule } from '@modules/users/users.module';
import { WebUiModule } from '@modules/webui/webui.module';
import { DatabaseModule } from '@database/database.module';

/**
 * The application graph.
 *
 * Import order is load-bearing. Nest registers middleware and routes in the order modules appear here,
 * so the sequence below reproduces the previous `src/server.ts` array exactly:
 *
 * 1. `WebUiModule` — the `/admin/**` shell and its SPA fallback yield to everything else.
 * 2. `AuthModule` — owns the `/api/admin` auth chain, which runs before any admin route.
 * 3. `OtaModule` — device-facing `/aura/**`, deliberately unauthenticated.
 * 4. `HealthModule` — `/`, the liveness probe, last.
 *
 * The remaining feature modules expose only protected admin routes, so their position relative to the
 * four above does not affect behaviour; they are grouped after them for readability.
 */
@Module({
  imports: [DatabaseModule, WebUiModule, AuthModule, OtaModule, FirmwareModule, SigningModule, LogsModule, UsersModule, AuditModule, HealthModule],
})
export class AppModule {}

export default AppModule;
