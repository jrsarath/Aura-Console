import { Module } from '@nestjs/common';
import AuditModule from '@modules/audit/audit.module';
import AuthModule from '@modules/auth/auth.module';
import UsersController from '@modules/users/users.controller';

@Module({
  imports: [AuditModule, AuthModule],
  controllers: [UsersController],
})
export class UsersModule {}

export default UsersModule;
