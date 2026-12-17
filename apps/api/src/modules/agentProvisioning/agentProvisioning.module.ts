import { Module } from '@nestjs/common';
import { ProvisioningJobsModule } from '@/modules/provisioningJobs/provisioningJobs.module';
import { AgentProvisioningController } from './agentProvisioning.controller';

@Module({
  imports: [ProvisioningJobsModule],
  controllers: [AgentProvisioningController],
})
export class AgentProvisioningModule {}
