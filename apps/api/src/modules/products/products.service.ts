import { Injectable } from '@nestjs/common';
import type { ProductRecord, ProductStatus } from '@aura/contracts';
import { HttpException } from '@common/exceptions/http.exception';
import type { LifecycleUpdate } from '@common/interfaces/lifecycle.interface';
import HardwareRevisionModel from '@modules/hardware-revisions/hardware-revision.model';
import { escapeRegex, Paged, RawPaginationQuery, toPage, parsePagination } from '@utils/pagination';
import { duplicateKeyFields, isDuplicateKeyError, isValidObjectId } from '@utils/mongo.util';
import { normalizeProductCode, PRODUCT_CODE_PATTERN, slugify } from '@utils/identifiers.util';
import { normalizedText } from '@utils/util';
import ProductModel, { ProductSource, toProductRecord } from './product.model';
import type { CreateProductDto, UpdateProductDto } from './product.dto';

export interface ProductListQuery extends RawPaginationQuery {
  search?: unknown;
  status?: unknown;
}

/**
 * Products service. A product is a family definition, so the write surface is deliberately narrow: the
 * caller can rename it, describe it, record the Matter vendor id, and flip it between active and
 * inactive. `code`, `slug` and the record's identity never change after creation.
 */
@Injectable()
export default class ProductsService {
  public async listProducts(query: ProductListQuery = {}): Promise<Paged<ProductRecord>> {
    const pagination = parsePagination(query);
    const filter: Record<string, unknown> = {};

    const search = normalizedText(query.search);
    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ code: pattern }, { name: pattern }, { slug: pattern }, { description: pattern }];
    }

    if (query.status !== undefined && query.status !== '') {
      if (query.status !== 'active' && query.status !== 'inactive') {
        throw new HttpException(400, 'Status filter must be active or inactive');
      }
      filter.status = query.status;
    }

    const [products, total] = await Promise.all([
      ProductModel.find(filter).sort({ code: 1 }).skip(pagination.skip).limit(pagination.pageSize).lean<ProductSource[]>(),
      ProductModel.countDocuments(filter),
    ]);

    const counts = await this.countHardwareRevisions(products.map(product => product._id));

    return toPage(
      products.map(product => toProductRecord(product, counts.get(String(product._id)) ?? 0)),
      total,
      pagination,
    );
  }

  public async getProduct(productId: string): Promise<ProductRecord> {
    const product = await this.requireProduct(productId);

    return toProductRecord(product, await HardwareRevisionModel.countDocuments({ productId: product._id }));
  }

  public async createProduct(input: CreateProductDto): Promise<ProductRecord> {
    const code = normalizeProductCode(input.code);
    if (!PRODUCT_CODE_PATTERN.test(code)) {
      throw new HttpException(400, 'Product code must be uppercase letters and digits, starting with a letter');
    }

    const name = input.name.trim();
    if (name.length === 0) throw new HttpException(400, 'Product name is required');

    /**
     * The slug is derived once and then frozen. Two names that differ only in punctuation produce the
     * same slug, so a conflict is reported rather than silently suffixed: an address that quietly
     * becomes `aura-sensor-2` is worse than a clear error on the second product.
     */
    const slug = slugify(name, `product-${code.toLowerCase()}`);

    if (await ProductModel.exists({ code })) throw new HttpException(409, `A product with code ${code} already exists`);
    if (await ProductModel.exists({ slug })) throw new HttpException(409, `A product with the slug "${slug}" already exists`);

    try {
      const created = await ProductModel.create({
        code,
        name,
        slug,
        description: normalizedText(input.description),
        status: 'active',
        matterVendorId: input.matterVendorId ?? null,
      });

      return toProductRecord(created, 0);
    } catch (error) {
      // The pre-checks above can be raced by a concurrent create; the unique indexes are the real guard.
      if (isDuplicateKeyError(error)) {
        const fields = duplicateKeyFields(error);
        throw new HttpException(409, `A product with the same ${fields ?? 'identifier'} already exists`);
      }
      throw error;
    }
  }

  /**
   * Returns the record together with whether the call actually moved the lifecycle, so the controller
   * audits `product.activated` only when the flag changed rather than on every edit that mentions it.
   */
  public async updateProduct(productId: string, input: UpdateProductDto): Promise<LifecycleUpdate<ProductRecord>> {
    const product = await this.requireProduct(productId);

    const name = input.name === undefined ? undefined : input.name.trim();
    if (name !== undefined && name.length === 0) throw new HttpException(400, 'Product name is required');

    const status: ProductStatus | undefined = input.status;
    const wasActive = product.status === 'active';

    if (name !== undefined) product.name = name;
    if (input.description !== undefined) product.description = normalizedText(input.description);
    if (input.matterVendorId !== undefined) product.matterVendorId = input.matterVendorId ?? null;
    if (status !== undefined) product.status = status;

    try {
      await product.save();
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        const fields = duplicateKeyFields(error);
        throw new HttpException(409, `A product with the same ${fields ?? 'identifier'} already exists`);
      }
      throw error;
    }

    const isActive = status === undefined ? wasActive : status === 'active';

    return {
      record: toProductRecord(product, await HardwareRevisionModel.countDocuments({ productId: product._id })),
      change: isActive === wasActive ? 'update' : isActive ? 'activate' : 'deactivate',
    };
  }

  private async requireProduct(productId: string) {
    if (!isValidObjectId(productId)) throw new HttpException(404, 'Product not found');

    const product = await ProductModel.findById(productId);
    if (!product) throw new HttpException(404, 'Product not found');

    return product;
  }

  /** One aggregation per page instead of a count query per row. */
  private async countHardwareRevisions(productIds: unknown[]): Promise<Map<string, number>> {
    if (productIds.length === 0) return new Map<string, number>();

    const rows = await HardwareRevisionModel.aggregate<{ _id: unknown; count: number }>([
      { $match: { productId: { $in: productIds } } },
      { $group: { _id: '$productId', count: { $sum: 1 } } },
    ]);

    return new Map(rows.map(row => [String(row._id), row.count]));
  }
}
