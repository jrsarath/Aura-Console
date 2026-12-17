import { isUuid } from '@aura/contracts';
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { RequireCapability, type AdminAuthenticatedRequest } from '@/common/auth/rbac';
import { ApiException } from '@/common/errors/api-exception';
import { CreateUserDto, ListUsersQueryDto, ResetUserPasswordDto, UpdateUserDto } from './users.dto';
import { UsersService } from './users.service';

@Controller('api/admin/users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @RequireCapability('users:read')
  async list(@Query() query: ListUsersQueryDto) {
    return this.usersService.list({ limit: query.limit, cursor: query.cursor });
  }

  @Get(':id')
  @RequireCapability('users:read')
  async getOne(@Param('id') id: string) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Operator not found');
    }
    const user = await this.usersService.findById(id);
    if (!user) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Operator not found');
    }
    return user;
  }

  @Post()
  @RequireCapability('users:manage')
  async create(@Body() body: CreateUserDto) {
    return this.usersService.create(body);
  }

  @Patch(':id')
  @RequireCapability('users:manage')
  async update(@Param('id') id: string, @Body() body: UpdateUserDto, @Req() req: AdminAuthenticatedRequest) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Operator not found');
    }
    return this.usersService.update(id, req.operator!.userId, body);
  }

  @Post(':id/password')
  @HttpCode(200)
  @RequireCapability('users:manage')
  async resetPassword(@Param('id') id: string, @Body() body: ResetUserPasswordDto) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Operator not found');
    }
    return this.usersService.resetPassword(id, body.password);
  }
}
