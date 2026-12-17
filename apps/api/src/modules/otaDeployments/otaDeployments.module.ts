import { Global, Module } from '@nestjs/common';
import { OtaDeploymentsController } from './otaDeployments.controller';
import { OtaDeploymentsRepository } from './otaDeployments.repository';
import { OtaDeploymentsService } from './otaDeployments.service';

@Global()
@Module({
  controllers: [OtaDeploymentsController],
  providers: [OtaDeploymentsRepository, OtaDeploymentsService],
  exports: [OtaDeploymentsRepository, OtaDeploymentsService],
})
export class OtaDeploymentsModule {}
