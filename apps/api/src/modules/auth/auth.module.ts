import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { CapabilityGuard } from '@/common/auth/rbac';
import { AuthController } from './auth.controller';
import { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';

@Global()
@Module({
  controllers: [AuthController],
  providers: [
    AuthRepository,
    AuthService,
    {
      provide: APP_GUARD,
      useClass: CapabilityGuard,
    },
  ],
  exports: [AuthRepository, AuthService],
})
export class AuthModule {}
