import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { Auth } from '@common/decorators/auth.decorator';
import { RequireCapability } from '@common/decorators/require-capability.decorator';
import { CapabilityGuard } from '@common/guards/capability.guard';
import { AuthenticatedUser } from '@common/interfaces/auth.interface';
import AuditService from '@modules/audit/audit.service';
import { CreateManufacturingProfileDto, UpdateManufacturingProfileDto } from '@modules/manufacturing-profiles/manufacturing-profile.dto';
import ManufacturingProfilesService from '@modules/manufacturing-profiles/manufacturing-profiles.service';

export const MANUFACTURING_PROFILE_TARGET_TYPE = 'manufacturing-profile';

/**
 * Manufacturing profile catalogue. A profile is provisioning configuration for a product/revision
 * pair, never an individual device, so there is no delete route: the lifecycle is `active`.
 */
@Controller('api/admin/manufacturing-profiles')
@UseGuards(CapabilityGuard)
export class ManufacturingProfilesController {
  constructor(private readonly manufacturingProfilesService: ManufacturingProfilesService, private readonly auditService: AuditService) {}

  @Get()
  @RequireCapability('manufacturing-profiles:read')
  public async list(@Req() req: Request) {
    return this.manufacturingProfilesService.listManufacturingProfiles(req.query as Record<string, unknown>);
  }

  @Get(':id')
  @RequireCapability('manufacturing-profiles:read')
  public async get(@Param('id') id: string) {
    return this.manufacturingProfilesService.getManufacturingProfile(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireCapability('manufacturing-profiles:write')
  public async create(@Body() body: CreateManufacturingProfileDto, @Req() req: Request) {
    const profile = await this.manufacturingProfilesService.createManufacturingProfile(body);

    await this.auditService.record({
      action: 'manufacturingProfile.create',
      ...this.auditService.context(req),
      targetType: MANUFACTURING_PROFILE_TARGET_TYPE,
      targetId: profile.id,
      metadata: {
        productId: profile.productId,
        productCode: profile.productCode,
        hardwareRevisionId: profile.hardwareRevisionId,
        hardwareRevisionCode: profile.hardwareRevisionCode,
        name: profile.name,
      },
    });

    return profile;
  }

  @Patch(':id')
  @RequireCapability('manufacturing-profiles:write')
  public async update(
    @Param('id') id: string,
    @Body() body: UpdateManufacturingProfileDto,
    @Req() req: Request,
    @Auth('user') actor: AuthenticatedUser | undefined,
  ) {
    const { record, change } = await this.manufacturingProfilesService.updateManufacturingProfile(id, body);

    await this.auditService.record({
      action: `manufacturingProfile.${change}`,
      ...this.auditService.context(req),
      targetType: MANUFACTURING_PROFILE_TARGET_TYPE,
      targetId: record.id,
      metadata: { changes: body as Record<string, unknown>, active: record.active, actorId: actor?.id ?? null },
    });

    return record;
  }
}

export default ManufacturingProfilesController;
