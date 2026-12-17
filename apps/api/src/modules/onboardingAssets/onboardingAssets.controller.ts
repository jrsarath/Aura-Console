import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequireCapability } from '@/common/auth/rbac';
import { GenerateOnboardingAssetsDto, ListOnboardingAssetsQueryDto } from './onboardingAssets.dto';
import { OnboardingAssetsService } from './onboardingAssets.service';

@ApiTags('onboarding-assets')
@Controller('api/admin/onboarding-assets')
export class OnboardingAssetsController {
  constructor(private readonly service: OnboardingAssetsService) {}

  @Get()
  @RequireCapability('onboarding-assets:read')
  async list(@Query() query: ListOnboardingAssetsQueryDto) {
    const items = await this.service.list(query);
    return { items };
  }

  @Get('summary/:deviceId')
  @RequireCapability('onboarding-assets:read')
  getSummary(@Param('deviceId', new ParseUUIDPipe()) deviceId: string) {
    return this.service.getDeviceSummary(deviceId);
  }

  @Get(':id')
  @RequireCapability('onboarding-assets:read')
  getById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.getById(id);
  }

  @Post('generate')
  @RequireCapability('onboarding-assets:write')
  @HttpCode(HttpStatus.CREATED)
  generate(@Body() body: GenerateOnboardingAssetsDto) {
    return this.service.generate(body);
  }

  @Post(':id/validate')
  @RequireCapability('onboarding-assets:write')
  @HttpCode(HttpStatus.OK)
  validate(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.validate(id);
  }

  @Post(':id/revoke')
  @RequireCapability('onboarding-assets:write')
  @HttpCode(HttpStatus.OK)
  revoke(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.revoke(id);
  }
}
