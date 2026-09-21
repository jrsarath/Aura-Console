import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { Auth } from '@common/decorators/auth.decorator';
import { RequireCapability } from '@common/decorators/require-capability.decorator';
import { CapabilityGuard } from '@common/guards/capability.guard';
import { AuthenticatedUser } from '@common/interfaces/auth.interface';
import AuditService from '@modules/audit/audit.service';
import { CreateHardwareRevisionDto, UpdateHardwareRevisionDto } from '@modules/hardware-revisions/hardware-revision.dto';
import HardwareRevisionsService from '@modules/hardware-revisions/hardware-revisions.service';

export const HARDWARE_REVISION_TARGET_TYPE = 'hardware-revision';

/**
 * Hardware revision catalogue. Revisions are listed and filtered globally (`?productId=`) rather than
 * nested under a product route, because the same table is used from the product detail view and from
 * the revision overview.
 */
@Controller('api/admin/hardware-revisions')
@UseGuards(CapabilityGuard)
export class HardwareRevisionsController {
  constructor(private readonly hardwareRevisionsService: HardwareRevisionsService, private readonly auditService: AuditService) {}

  @Get()
  @RequireCapability('hardware-revisions:read')
  public async list(@Req() req: Request) {
    return this.hardwareRevisionsService.listHardwareRevisions(req.query as Record<string, unknown>);
  }

  @Get(':id')
  @RequireCapability('hardware-revisions:read')
  public async get(@Param('id') id: string) {
    return this.hardwareRevisionsService.getHardwareRevision(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireCapability('hardware-revisions:write')
  public async create(@Body() body: CreateHardwareRevisionDto, @Req() req: Request) {
    const revision = await this.hardwareRevisionsService.createHardwareRevision(body);

    await this.auditService.record({
      action: 'hardwareRevision.create',
      ...this.auditService.context(req),
      targetType: HARDWARE_REVISION_TARGET_TYPE,
      targetId: revision.id,
      metadata: { productId: revision.productId, productCode: revision.productCode, code: revision.code, chip: revision.chip },
    });

    return revision;
  }

  @Patch(':id')
  @RequireCapability('hardware-revisions:write')
  public async update(
    @Param('id') id: string,
    @Body() body: UpdateHardwareRevisionDto,
    @Req() req: Request,
    @Auth('user') actor: AuthenticatedUser | undefined,
  ) {
    const { record, change } = await this.hardwareRevisionsService.updateHardwareRevision(id, body);

    await this.auditService.record({
      action: `hardwareRevision.${change}`,
      ...this.auditService.context(req),
      targetType: HARDWARE_REVISION_TARGET_TYPE,
      targetId: record.id,
      metadata: { changes: body as Record<string, unknown>, active: record.active, actorId: actor?.id ?? null },
    });

    return record;
  }
}

export default HardwareRevisionsController;
