import { Module } from '@nestjs/common';
import AuditModule from '@modules/audit/audit.module';
import FirmwareModule from '@modules/firmware/firmware.module';
import SigningController from '@modules/signing/signing.controller';

/**
 * The signing key itself is held by the process-wide `getSigningService()` singleton, so there is no
 * provider to register here — only the controller that exposes it and the collaborators it needs.
 */
@Module({
  imports: [AuditModule, FirmwareModule],
  controllers: [SigningController],
})
export class SigningModule {}

export default SigningModule;
