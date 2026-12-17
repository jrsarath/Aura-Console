import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequireCapability } from '@/common/auth/rbac';
import {
  IssueMatterIdentityDto,
  ListMatterIdentitiesQueryDto,
  RegisterMatterIdentityDto,
  RevokeMatterIdentityDto,
  UpdateMatterIdentityDto,
} from './matterIdentities.dto';
import { MatterIdentitiesService } from './matterIdentities.service';

@ApiTags('matter-identities')
@Controller('api/admin/matter-identities')
export class MatterIdentitiesController {
  constructor(private readonly service: MatterIdentitiesService) {}

  @Get('providers')
  @RequireCapability('matter-identities:read')
  listProviders() {
    return { items: this.service.listProviders() };
  }

  @Get()
  @RequireCapability('matter-identities:read')
  list(@Query() query: ListMatterIdentitiesQueryDto) {
    return this.service.list(query);
  }

  @Post()
  @RequireCapability('matter-identities:write')
  @HttpCode(HttpStatus.CREATED)
  register(@Body() body: RegisterMatterIdentityDto) {
    return this.service.register(body);
  }

  @Get('by-device/:deviceId')
  @RequireCapability('matter-identities:read')
  getCurrentByDevice(@Param('deviceId', new ParseUUIDPipe()) deviceId: string) {
    return this.service.getCurrentByDeviceId(deviceId);
  }

  @Get('by-device/:deviceId/history')
  @RequireCapability('matter-identities:read')
  async getHistoryByDevice(@Param('deviceId', new ParseUUIDPipe()) deviceId: string) {
    const items = await this.service.listHistoryByDeviceId(deviceId);
    return { items };
  }

  @Get(':id')
  @RequireCapability('matter-identities:read')
  getById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.getById(id);
  }

  @Patch(':id')
  @RequireCapability('matter-identities:write')
  update(@Param('id', new ParseUUIDPipe()) id: string, @Body() body: UpdateMatterIdentityDto) {
    return this.service.update(id, body);
  }

  @Post(':id/issue')
  @RequireCapability('matter-identities:issue')
  @HttpCode(HttpStatus.OK)
  issue(@Param('id', new ParseUUIDPipe()) id: string, @Body() body: IssueMatterIdentityDto) {
    return this.service.issue(id, body.provider);
  }

  @Post(':id/verify')
  @RequireCapability('matter-identities:verify')
  @HttpCode(HttpStatus.OK)
  verify(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.verify(id);
  }

  @Post(':id/revoke')
  @RequireCapability('matter-identities:write')
  @HttpCode(HttpStatus.OK)
  revoke(@Param('id', new ParseUUIDPipe()) id: string, @Body() body: RevokeMatterIdentityDto) {
    return this.service.revoke(id, body.reason);
  }
}
