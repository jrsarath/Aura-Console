import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { Auth } from '@common/decorators/auth.decorator';
import { RequireCapability } from '@common/decorators/require-capability.decorator';
import { CapabilityGuard } from '@common/guards/capability.guard';
import { AuthenticatedUser } from '@common/interfaces/auth.interface';
import AuditService from '@modules/audit/audit.service';
import { CreateProductDto, UpdateProductDto } from '@modules/products/product.dto';
import ProductsService from '@modules/products/products.service';

export const PRODUCT_TARGET_TYPE = 'product';

/**
 * Product catalogue. A product is a device family definition, so there is no delete route: the
 * lifecycle is `status`, and deactivating is the reversible operation the UI exposes.
 */
@Controller('api/admin/products')
@UseGuards(CapabilityGuard)
export class ProductsController {
  constructor(private readonly productsService: ProductsService, private readonly auditService: AuditService) {}

  @Get()
  @RequireCapability('products:read')
  public async list(@Req() req: Request) {
    return this.productsService.listProducts(req.query as Record<string, unknown>);
  }

  @Get(':id')
  @RequireCapability('products:read')
  public async get(@Param('id') id: string) {
    return this.productsService.getProduct(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireCapability('products:write')
  public async create(@Body() body: CreateProductDto, @Req() req: Request) {
    const product = await this.productsService.createProduct(body);

    await this.auditService.record({
      action: 'product.create',
      ...this.auditService.context(req),
      targetType: PRODUCT_TARGET_TYPE,
      targetId: product.id,
      metadata: { code: product.code, name: product.name, status: product.status },
    });

    return product;
  }

  @Patch(':id')
  @RequireCapability('products:write')
  public async update(
    @Param('id') id: string,
    @Body() body: UpdateProductDto,
    @Req() req: Request,
    @Auth('user') actor: AuthenticatedUser | undefined,
  ) {
    const { record, change } = await this.productsService.updateProduct(id, body);

    await this.auditService.record({
      action: `product.${change}`,
      ...this.auditService.context(req),
      targetType: PRODUCT_TARGET_TYPE,
      targetId: record.id,
      metadata: { changes: body as Record<string, unknown>, status: record.status, actorId: actor?.id ?? null },
    });

    return record;
  }
}

export default ProductsController;
