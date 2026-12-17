import { Global, Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import { UsersPolicy } from './users.policy';
import { UsersRepository } from './users.repository';
import { UsersService } from './users.service';

@Global()
@Module({
  controllers: [UsersController],
  providers: [UsersRepository, UsersPolicy, UsersService],
  exports: [UsersRepository, UsersPolicy, UsersService],
})
export class UsersModule {}
