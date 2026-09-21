import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { HttpException } from '@common/exceptions/http.exception';
import { Auth } from '@common/decorators/auth.decorator';
import { RequireCapability } from '@common/decorators/require-capability.decorator';
import { CapabilityGuard } from '@common/guards/capability.guard';
import { AuthenticatedUser } from '@common/interfaces/auth.interface';
import AuditService from '@modules/audit/audit.service';
import AuthService from '@modules/auth/auth.service';
import { CreateUserDto, ResetUserPasswordDto, UpdateUserDto } from '@modules/users/user.dto';

/**
 * Operator account administration. Every mutation is audited; role and status changes additionally
 * revoke the target's sessions inside `AuthService`.
 */
@Controller('api/admin/users')
@UseGuards(CapabilityGuard)
export class UsersController {
  constructor(private readonly authService: AuthService, private readonly auditService: AuditService) {}

  @Get()
  @RequireCapability('users:read')
  public async list(@Req() req: Request) {
    return this.authService.listUsers(req.query as Record<string, unknown>);
  }

  @Get(':id')
  @RequireCapability('users:read')
  public async get(@Param('id') id: string) {
    return this.authService.getUser(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireCapability('users:manage')
  public async create(@Body() body: CreateUserDto, @Req() req: Request) {
    const user = await this.authService.createUser(body);

    await this.auditService.record({
      action: 'user.create',
      ...this.auditService.context(req),
      targetType: 'user',
      targetId: user.id,
      metadata: { email: user.email, role: user.role },
    });

    return user;
  }

  @Patch(':id')
  @RequireCapability('users:manage')
  public async update(@Param('id') id: string, @Body() body: UpdateUserDto, @Req() req: Request, @Auth('user') actor: AuthenticatedUser | undefined) {
    if (!actor) throw new HttpException(401, 'Authentication required');

    const user = await this.authService.updateUser(id, body, actor.id);

    await this.auditService.record({
      action: 'user.update',
      ...this.auditService.context(req),
      targetType: 'user',
      targetId: user.id,
      metadata: { changes: body as Record<string, unknown>, role: user.role, status: user.status },
    });

    return user;
  }

  @Post(':id/password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireCapability('users:manage')
  public async resetPassword(@Param('id') id: string, @Body() body: ResetUserPasswordDto, @Req() req: Request): Promise<void> {
    const { newPassword } = body;

    await this.authService.resetUserPassword(id, newPassword);

    await this.auditService.record({
      action: 'user.password.reset',
      ...this.auditService.context(req),
      targetType: 'user',
      targetId: id,
    });
  }
}

export default UsersController;
