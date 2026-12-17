import { Global, Module } from '@nestjs/common';
import { OtaDeploymentsController } from './ota-deployments.controller';
import { OtaDeploymentsRepository } from './ota-deployments.repository';
import { OtaDeploymentsService } from './ota-deployments.service';

@Global()
@Module({
  controllers: [OtaDeploymentsController],
  providers: [OtaDeploymentsRepository, OtaDeploymentsService],
  exports: [OtaDeploymentsRepository, OtaDeploymentsService],
})
export class OtaDeploymentsModule {}
