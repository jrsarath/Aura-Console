import { Module } from '@nestjs/common';
import AuditModule from '@modules/audit/audit.module';
import ProductsController from '@modules/products/products.controller';
import ProductsService from '@modules/products/products.service';

@Module({
  imports: [AuditModule],
  controllers: [ProductsController],
  providers: [ProductsService],
  exports: [ProductsService],
})
export class ProductsModule {}

export default ProductsModule;
