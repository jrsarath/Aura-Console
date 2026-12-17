import { Global, Module } from '@nestjs/common';
import { ManufacturingBatchesController } from './manufacturingBatches.controller';
import { ManufacturingBatchesRepository } from './manufacturingBatches.repository';
import { ManufacturingBatchesService } from './manufacturingBatches.service';

@Global()
@Module({
  controllers: [ManufacturingBatchesController],
  providers: [ManufacturingBatchesRepository, ManufacturingBatchesService],
  exports: [ManufacturingBatchesRepository, ManufacturingBatchesService],
})
export class ManufacturingBatchesModule {}
