import { Global, Module } from '@nestjs/common';
import { AgentCredentialsController } from './agentCredentials.controller';
import { AgentCredentialsRepository } from './agentCredentials.repository';
import { AgentCredentialsService } from './agentCredentials.service';

@Global()
@Module({
  controllers: [AgentCredentialsController],
  providers: [AgentCredentialsRepository, AgentCredentialsService],
  exports: [AgentCredentialsRepository, AgentCredentialsService],
})
export class AgentCredentialsModule {}
