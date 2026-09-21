import { Injectable } from '@nestjs/common';
import type { HardwareRevisionRecord } from '@aura/contracts';
import { HttpException } from '@common/exceptions/http.exception';
import type { LifecycleUpdate } from '@common/interfaces/lifecycle.interface';
import ManufacturingProfileModel from '@modules/manufacturing-profiles/manufacturing-profile.model';
import ProductModel, { ProductSource } from '@modules/products/product.model';
import { escapeRegex, Paged, RawPaginationQuery, parsePagination, toPage } from '@utils/pagination';
import { duplicateKeyFields, isDuplicateKeyError, isValidObjectId } from '@utils/mongo.util';
import { CHIP_PATTERN, HARDWARE_REVISION_CODE_PATTERN, normalizeRevisionCode } from '@utils/identifiers.util';
import { normalizedText } from '@utils/util';
import HardwareRevisionModel, { HardwareRevisionParents, HardwareRevisionSource, toHardwareRevisionRecord } from './hardware-revision.model';
import type { CreateHardwareRevisionDto, UpdateHardwareRevisionDto } from './hardware-revision.dto';

export interface HardwareRevisionListQuery extends RawPaginationQuery {
  search?: unknown;
  productId?: unknown;
  active?: unknown;
}

/**
 * Hardware revision service.
 *
 * The revision is where a design meets the build: chip, flash, partition table and toolchain versions.
 * `productId` and `code` are create-only, so the only moving parts on update are the technical details
 * and the `active` flag. Removing a revision is never offered — retiring one keeps the firmware tree and
 * manufacturing profiles that reference it pointing somewhere real.
 */
@Injectable()
export default class HardwareRevisionsService {
  public async listHardwareRevisions(query: HardwareRevisionListQuery = {}): Promise<Paged<HardwareRevisionRecord>> {
    const pagination = parsePagination(query);
    const filter: Record<string, unknown> = {};

    const search = normalizedText(query.search);
    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ code: pattern }, { name: pattern }, { chip: pattern }, { partitionScheme: pattern }];
    }

    if (query.productId !== undefined && query.productId !== '') {
      if (!isValidObjectId(query.productId)) throw new HttpException(400, 'Product filter must be a valid product id');
      filter.productId = query.productId;
    }

    if (query.active !== undefined && query.active !== '') {
      const active = query.active === 'true' ? true : query.active === 'false' ? false : null;
      if (active === null) throw new HttpException(400, 'Active filter must be true or false');
      filter.active = active;
    }

    const [revisions, total] = await Promise.all([
      HardwareRevisionModel.find(filter)
        .sort({ productId: 1, code: 1 })
        .skip(pagination.skip)
        .limit(pagination.pageSize)
        .lean<HardwareRevisionSource[]>(),
      HardwareRevisionModel.countDocuments(filter),
    ]);

    const [parents, profileCounts] = await Promise.all([
      this.loadParents(revisions.map(revision => revision.productId)),
      this.countManufacturingProfiles(revisions.map(revision => revision._id)),
    ]);

    return toPage(
      revisions.map(revision =>
        toHardwareRevisionRecord(revision, parentsOf(parents.get(String(revision.productId))), profileCounts.get(String(revision._id)) ?? 0),
      ),
      total,
      pagination,
    );
  }

  public async getHardwareRevision(revisionId: string): Promise<HardwareRevisionRecord> {
    const revision = await this.requireHardwareRevision(revisionId);

    const [parent, manufacturingProfileCount] = await Promise.all([
      ProductModel.findById(revision.productId),
      ManufacturingProfileModel.countDocuments({ hardwareRevisionId: revision._id }),
    ]);

    return toHardwareRevisionRecord(revision, parentsOf(parent), manufacturingProfileCount);
  }

  public async createHardwareRevision(input: CreateHardwareRevisionDto): Promise<HardwareRevisionRecord> {
    const product = await this.requireProduct(input.productId);

    const code = normalizeRevisionCode(input.code);
    if (!HARDWARE_REVISION_CODE_PATTERN.test(code)) {
      throw new HttpException(400, 'Revision code contains unsupported characters');
    }

    const chip = input.chip.trim();
    if (!CHIP_PATTERN.test(chip)) throw new HttpException(400, 'Chip contains unsupported characters');

    if (await HardwareRevisionModel.exists({ productId: product._id, code })) {
      throw new HttpException(409, `Revision ${code} already exists for ${product.code}`);
    }

    try {
      const created = await HardwareRevisionModel.create({
        productId: product._id,
        code,
        name: normalizedText(input.name),
        chip,
        flashSize: input.flashSize ?? null,
        partitionScheme: normalizedText(input.partitionScheme),
        espIdfVersion: normalizedText(input.espIdfVersion),
        espMatterVersion: normalizedText(input.espMatterVersion),
        active: true,
      });

      return toHardwareRevisionRecord(created, parentsOf(product), 0);
    } catch (error) {
      // Two concurrent creates of the same code: the compound unique index is the tiebreaker.
      if (isDuplicateKeyError(error)) {
        const fields = duplicateKeyFields(error);
        throw new HttpException(409, `A revision with the same ${fields ?? 'code'} already exists for this product`);
      }
      throw error;
    }
  }

  public async updateHardwareRevision(revisionId: string, input: UpdateHardwareRevisionDto): Promise<LifecycleUpdate<HardwareRevisionRecord>> {
    const revision = await this.requireHardwareRevision(revisionId);

    const wasActive = revision.active;

    if (input.name !== undefined) revision.name = normalizedText(input.name);

    if (input.chip !== undefined) {
      const chip = input.chip.trim();
      if (!CHIP_PATTERN.test(chip)) throw new HttpException(400, 'Chip contains unsupported characters');
      revision.chip = chip;
    }

    if (input.flashSize !== undefined) revision.flashSize = input.flashSize ?? null;
    if (input.partitionScheme !== undefined) revision.partitionScheme = normalizedText(input.partitionScheme);
    if (input.espIdfVersion !== undefined) revision.espIdfVersion = normalizedText(input.espIdfVersion);
    if (input.espMatterVersion !== undefined) revision.espMatterVersion = normalizedText(input.espMatterVersion);
    if (input.active !== undefined) revision.active = input.active;

    await revision.save();

    const isActive = revision.active;
    const parent = await ProductModel.findById(revision.productId);

    return {
      record: toHardwareRevisionRecord(
        revision,
        parentsOf(parent),
        await ManufacturingProfileModel.countDocuments({ hardwareRevisionId: revision._id }),
      ),
      change: isActive === wasActive ? 'update' : isActive ? 'activate' : 'deactivate',
    };
  }

  private async requireHardwareRevision(revisionId: string) {
    if (!isValidObjectId(revisionId)) throw new HttpException(404, 'Hardware revision not found');

    const revision = await HardwareRevisionModel.findById(revisionId);
    if (!revision) throw new HttpException(404, 'Hardware revision not found');

    return revision;
  }

  private async requireProduct(productId: string) {
    if (!isValidObjectId(productId)) throw new HttpException(404, 'Product not found');

    const product = await ProductModel.findById(productId);
    if (!product) throw new HttpException(404, 'Product not found');

    return product;
  }

  /** One query per page to denormalise parent codes and names for display. */
  private async loadParents(productIds: unknown[]): Promise<Map<string, ProductSource>> {
    if (productIds.length === 0) return new Map<string, ProductSource>();

    const products = await ProductModel.find({ _id: { $in: productIds } }).lean<ProductSource[]>();

    return new Map(products.map(product => [String(product._id), product]));
  }

  /** One aggregation per page instead of a count query per row. */
  private async countManufacturingProfiles(revisionIds: unknown[]): Promise<Map<string, number>> {
    if (revisionIds.length === 0) return new Map<string, number>();

    const rows = await ManufacturingProfileModel.aggregate<{ _id: unknown; count: number }>([
      { $match: { hardwareRevisionId: { $in: revisionIds } } },
      { $group: { _id: '$hardwareRevisionId', count: { $sum: 1 } } },
    ]);

    return new Map(rows.map(row => [String(row._id), row.count]));
  }
}

/**
 * A revision's product always exists — nothing in the API deletes one and the two ids are immutable.
 * The fallback covers rows written outside the API (a deleted product, a restored dump) so a damaged
 * reference degrades to visible placeholder text instead of failing the whole page.
 */
const parentsOf = (product?: { code: string; name: string } | null): HardwareRevisionParents => ({
  productCode: product?.code ?? 'UNKNOWN',
  productName: product?.name ?? 'Unknown product',
});
