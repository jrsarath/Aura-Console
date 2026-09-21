import { Module } from '@nestjs/common';
import { AuditModule } from '@modules/audit/audit.module';
import { AuthModule } from '@modules/auth/auth.module';
import { FirmwareModule } from '@modules/firmware/firmware.module';
import { HardwareRevisionsModule } from '@modules/hardware-revisions/hardware-revisions.module';
import { HealthModule } from '@modules/health/health.module';
import { LogsModule } from '@modules/logs/logs.module';
import { ManufacturingProfilesModule } from '@modules/manufacturing-profiles/manufacturing-profiles.module';
import { OtaModule } from '@modules/ota/ota.module';
import { ProductsModule } from '@modules/products/products.module';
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
 * four above does not affect behaviour; they are grouped after them for readability. The product
 * catalogue (`ProductsModule`, `HardwareRevisionsModule`, `ManufacturingProfilesModule`) is the
 * product definition layer — it describes device families and how they are built, never individual
 * devices.
 */
@Module({
  imports: [
    DatabaseModule,
    WebUiModule,
    AuthModule,
    OtaModule,
    FirmwareModule,
    SigningModule,
    LogsModule,
    UsersModule,
    AuditModule,
    ProductsModule,
    HardwareRevisionsModule,
    ManufacturingProfilesModule,
    HealthModule,
  ],
})
export class AppModule {}

export default AppModule;
