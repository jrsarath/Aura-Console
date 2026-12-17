import { isUuid } from '@aura/contracts';
import { Body, Controller, Get, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { RequireCapability } from '@/common/auth/rbac';
import { ApiException } from '@/common/errors/api-exception';
import { CreateProductDto, ListProductsQueryDto, UpdateProductDto } from './products.dto';
import { ProductsService } from './products.service';

@Controller('api/admin/products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  @RequireCapability('products:read')
  async list(@Query() query: ListProductsQueryDto) {
    return this.productsService.list({ status: query.status, limit: query.limit, cursor: query.cursor });
  }

  @Get(':id')
  @RequireCapability('products:read')
  async getOne(@Param('id') id: string) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Product not found');
    }
    const product = await this.productsService.findById(id);
    if (!product) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Product not found');
    }
    return product;
  }

  @Post()
  @RequireCapability('products:write')
  async create(@Body() body: CreateProductDto) {
    return this.productsService.create(body);
  }

  @Patch(':id')
  @RequireCapability('products:write')
  async update(@Param('id') id: string, @Body() body: UpdateProductDto) {
    if (!isUuid(id)) {
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Product not found');
    }
    return this.productsService.update(id, body);
  }
}
