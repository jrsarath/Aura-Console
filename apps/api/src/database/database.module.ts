import { Global, Module } from '@nestjs/common';
import { DatabaseConnection } from '@database/database-connection.service';

/**
 * Global so that any provider can inject the connection lifecycle without re-importing this module —
 * the connection is a process-wide singleton, not a per-feature concern.
 */
@Global()
@Module({
  providers: [DatabaseConnection],
  exports: [DatabaseConnection],
})
export class DatabaseModule {}

export default DatabaseModule;
