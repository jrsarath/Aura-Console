import { Global, Module } from '@nestjs/common';
import { AgentCredentialsController } from './agent-credentials.controller';
import { AgentCredentialsRepository } from './agent-credentials.repository';
import { AgentCredentialsService } from './agent-credentials.service';

@Global()
@Module({
  controllers: [AgentCredentialsController],
  providers: [AgentCredentialsRepository, AgentCredentialsService],
  exports: [AgentCredentialsRepository, AgentCredentialsService],
})
export class AgentCredentialsModule {}
