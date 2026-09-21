import { Module } from '@nestjs/common';
import AuditService from '@modules/audit/audit.service';

/**
 * The audit trail is a cross-cutting concern: authorization failures, authentication events, firmware
 * downloads, signing and operator management all record to it, so it is exported for every feature.
 */
@Module({
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}

export default AuditModule;
