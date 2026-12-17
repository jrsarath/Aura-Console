import { Module } from '@nestjs/common';
import { ProvisioningJobsModule } from '@/modules/provisioning-jobs/provisioning-jobs.module';
import { AgentProvisioningController } from './agent-provisioning.controller';

@Module({
  imports: [ProvisioningJobsModule],
  controllers: [AgentProvisioningController],
})
export class AgentProvisioningModule {}
