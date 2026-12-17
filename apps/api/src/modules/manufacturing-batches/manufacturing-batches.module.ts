import { Global, Module } from '@nestjs/common';
import { ManufacturingBatchesController } from './manufacturing-batches.controller';
import { ManufacturingBatchesRepository } from './manufacturing-batches.repository';
import { ManufacturingBatchesService } from './manufacturing-batches.service';

@Global()
@Module({
  controllers: [ManufacturingBatchesController],
  providers: [ManufacturingBatchesRepository, ManufacturingBatchesService],
  exports: [ManufacturingBatchesRepository, ManufacturingBatchesService],
})
export class ManufacturingBatchesModule {}
