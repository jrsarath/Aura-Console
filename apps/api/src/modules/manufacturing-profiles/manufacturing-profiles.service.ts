import { Injectable } from '@nestjs/common';
import type { ManufacturingProfileRecord } from '@aura/contracts';
import { HttpException } from '@common/exceptions/http.exception';
import type { LifecycleUpdate } from '@common/interfaces/lifecycle.interface';
import HardwareRevisionModel, { HardwareRevisionSource } from '@modules/hardware-revisions/hardware-revision.model';
import ProductModel, { ProductSource } from '@modules/products/product.model';
import { escapeRegex, Paged, RawPaginationQuery, parsePagination, toPage } from '@utils/pagination';
import { duplicateKeyFields, isDuplicateKeyError, isValidObjectId } from '@utils/mongo.util';
import { PROVISIONING_PROVIDER_PATTERN } from '@utils/identifiers.util';
import { normalizedText } from '@utils/util';
import ManufacturingProfileModel, {
  CommissioningFields,
  FirmwareReferenceFields,
  ManufacturingProfileParents,
  ManufacturingProfileSource,
  MatterConfigurationFields,
  ToolingFields,
  toManufacturingProfileRecord,
} from './manufacturing-profile.model';
import type {
  CreateManufacturingProfileDto,
  FirmwareReferenceDto,
  MatterConfigurationDto,
  ProfileCommissioningDto,
  ProfileToolingDto,
  UpdateManufacturingProfileDto,
} from './manufacturing-profile.dto';

export interface ManufacturingProfileListQuery extends RawPaginationQuery {
  search?: unknown;
  productId?: unknown;
  hardwareRevisionId?: unknown;
  active?: unknown;
}

/**
 * Manufacturing profile service.
 *
 * The one rule that needs enforcing in code is the product/revision relationship: the revision must
 * belong to the referenced product, or the profile would describe a combination that does not exist. It
 * is checked on create and again on update, and it is the only structural validation the schema cannot
 * express.
 *
 * `name` is operator-facing free text, so duplicates are detected exactly (after trimming) rather than
 * case-insensitively: "Factory" and "factory" are different profiles to the people reading the list.
 */
@Injectable()
export default class ManufacturingProfilesService {
  public async listManufacturingProfiles(query: ManufacturingProfileListQuery = {}): Promise<Paged<ManufacturingProfileRecord>> {
    const pagination = parsePagination(query);
    const filter: Record<string, unknown> = {};

    const search = normalizedText(query.search);
    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ name: pattern }, { description: pattern }, { provisioningProvider: pattern }];
    }

    if (query.productId !== undefined && query.productId !== '') {
      if (!isValidObjectId(query.productId)) throw new HttpException(400, 'Product filter must be a valid product id');
      filter.productId = query.productId;
    }

    if (query.hardwareRevisionId !== undefined && query.hardwareRevisionId !== '') {
      if (!isValidObjectId(query.hardwareRevisionId)) throw new HttpException(400, 'Hardware revision filter must be a valid revision id');
      filter.hardwareRevisionId = query.hardwareRevisionId;
    }

    if (query.active !== undefined && query.active !== '') {
      const active = query.active === 'true' ? true : query.active === 'false' ? false : null;
      if (active === null) throw new HttpException(400, 'Active filter must be true or false');
      filter.active = active;
    }

    const [profiles, total] = await Promise.all([
      ManufacturingProfileModel.find(filter)
        .sort({ productId: 1, hardwareRevisionId: 1, name: 1 })
        .skip(pagination.skip)
        .limit(pagination.pageSize)
        .lean<ManufacturingProfileSource[]>(),
      ManufacturingProfileModel.countDocuments(filter),
    ]);

    const { products, revisions } = await this.loadParents(
      profiles.map(profile => profile.productId),
      profiles.map(profile => profile.hardwareRevisionId),
    );

    return toPage(
      profiles.map(profile =>
        toManufacturingProfileRecord(profile, parentsOf(products.get(String(profile.productId)), revisions.get(String(profile.hardwareRevisionId)))),
      ),
      total,
      pagination,
    );
  }

  public async getManufacturingProfile(profileId: string): Promise<ManufacturingProfileRecord> {
    const profile = await this.requireManufacturingProfile(profileId);

    const { products, revisions } = await this.loadParents([profile.productId], [profile.hardwareRevisionId]);

    return toManufacturingProfileRecord(
      profile,
      parentsOf(products.get(String(profile.productId)), revisions.get(String(profile.hardwareRevisionId))),
    );
  }

  public async createManufacturingProfile(input: CreateManufacturingProfileDto): Promise<ManufacturingProfileRecord> {
    const { product, revision } = await this.requireProductRevisionPair(input.productId, input.hardwareRevisionId);

    const name = input.name.trim();
    if (name.length === 0) throw new HttpException(400, 'Profile name is required');

    if (await ManufacturingProfileModel.exists({ productId: product._id, hardwareRevisionId: revision._id, name })) {
      throw new HttpException(409, `A manufacturing profile named "${name}" already exists for ${product.code} ${revision.code}`);
    }

    try {
      const created = await ManufacturingProfileModel.create({
        productId: product._id,
        hardwareRevisionId: revision._id,
        name,
        description: normalizedText(input.description),
        provisioningProvider: this.normalizeProvider(input.provisioningProvider),
        firmwareReference: toFirmwareReference(input.firmwareReference),
        matter: toMatterConfiguration(input.matter),
        tooling: toTooling(input.tooling),
        commissioning: toCommissioning(input.commissioning),
        active: true,
      });

      return toManufacturingProfileRecord(created, {
        productCode: product.code,
        productName: product.name,
        hardwareRevisionCode: revision.code,
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        const fields = duplicateKeyFields(error);
        throw new HttpException(409, `A manufacturing profile with the same ${fields ?? 'name'} already exists for this revision`);
      }
      throw error;
    }
  }

  public async updateManufacturingProfile(
    profileId: string,
    input: UpdateManufacturingProfileDto,
  ): Promise<LifecycleUpdate<ManufacturingProfileRecord>> {
    const profile = await this.requireManufacturingProfile(profileId);

    const wasActive = profile.active;

    if (input.name !== undefined) {
      const name = input.name.trim();
      if (name.length === 0) throw new HttpException(400, 'Profile name is required');

      if (name !== profile.name) {
        const clash = await ManufacturingProfileModel.exists({
          productId: profile.productId,
          hardwareRevisionId: profile.hardwareRevisionId,
          name,
          _id: { $ne: profile._id },
        });
        if (clash) throw new HttpException(409, `A manufacturing profile named "${name}" already exists for this revision`);
      }

      profile.name = name;
    }

    if (input.description !== undefined) profile.description = normalizedText(input.description);
    if (input.provisioningProvider !== undefined) profile.provisioningProvider = this.normalizeProvider(input.provisioningProvider);
    if (input.firmwareReference !== undefined) profile.firmwareReference = toFirmwareReference(input.firmwareReference);
    if (input.matter !== undefined) profile.matter = toMatterConfiguration(input.matter);
    if (input.tooling !== undefined) profile.tooling = toTooling(input.tooling);
    if (input.commissioning !== undefined) profile.commissioning = toCommissioning(input.commissioning);
    if (input.active !== undefined) profile.active = input.active;

    try {
      await profile.save();
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        const fields = duplicateKeyFields(error);
        throw new HttpException(409, `A manufacturing profile with the same ${fields ?? 'name'} already exists for this revision`);
      }
      throw error;
    }

    const isActive = profile.active;

    return {
      record: toManufacturingProfileRecord(profile, await this.loadParent(profile)),
      change: isActive === wasActive ? 'update' : isActive ? 'activate' : 'deactivate',
    };
  }

  /**
   * Providers are stored lowercase so two spellings of the same provider cannot become two providers.
   * Anything that is not an identifier is rejected here as well as in the DTO, because this string is
   * eventually resolved to an executable step — it must never be a command.
   */
  private normalizeProvider(value: string): string {
    const provider = value.trim().toLowerCase();
    if (!PROVISIONING_PROVIDER_PATTERN.test(provider))
      throw new HttpException(400, 'Provisioning provider must be an identifier, not a command or path');

    return provider;
  }

  private async requireManufacturingProfile(profileId: string) {
    if (!isValidObjectId(profileId)) throw new HttpException(404, 'Manufacturing profile not found');

    const profile = await ManufacturingProfileModel.findById(profileId);
    if (!profile) throw new HttpException(404, 'Manufacturing profile not found');

    return profile;
  }

  private async requireProductRevisionPair(productId: string, hardwareRevisionId: string) {
    if (!isValidObjectId(productId)) throw new HttpException(404, 'Product not found');
    if (!isValidObjectId(hardwareRevisionId)) throw new HttpException(404, 'Hardware revision not found');

    const [product, revision] = await Promise.all([ProductModel.findById(productId), HardwareRevisionModel.findById(hardwareRevisionId)]);

    if (!product) throw new HttpException(404, 'Product not found');
    if (!revision) throw new HttpException(404, 'Hardware revision not found');

    if (String(revision.productId) !== String(product._id)) {
      throw new HttpException(400, `Hardware revision ${revision.code} belongs to a different product`);
    }

    return { product, revision };
  }

  private async loadParent(profile: { productId: unknown; hardwareRevisionId: unknown }): Promise<ManufacturingProfileParents> {
    const { products, revisions } = await this.loadParents([profile.productId], [profile.hardwareRevisionId]);

    return parentsOf(products.get(String(profile.productId)), revisions.get(String(profile.hardwareRevisionId)));
  }

  /** Two queries per page instead of one per row: products and revisions are fetched in bulk. */
  private async loadParents(productIds: unknown[], revisionIds: unknown[]): Promise<ManufacturingProfileRelatives> {
    const products = new Map<string, ProductSource>();
    const revisions = new Map<string, HardwareRevisionSource>();

    if (productIds.length === 0 || revisionIds.length === 0) return { products, revisions };

    const [productSources, revisionSources] = await Promise.all([
      ProductModel.find({ _id: { $in: productIds } }).lean<ProductSource[]>(),
      HardwareRevisionModel.find({ _id: { $in: revisionIds } }).lean<HardwareRevisionSource[]>(),
    ]);

    for (const product of productSources) products.set(String(product._id), product);
    for (const revision of revisionSources) revisions.set(String(revision._id), revision);

    return { products, revisions };
  }
}

interface ManufacturingProfileRelatives {
  products: Map<string, ProductSource>;
  revisions: Map<string, HardwareRevisionSource>;
}

/** Missing relatives fall back to explicit placeholders so a dangling reference is visible, not blank. */
const parentsOf = (product?: ProductSource | null, revision?: HardwareRevisionSource | null): ManufacturingProfileParents => ({
  productCode: product?.code ?? 'UNKNOWN',
  productName: product?.name ?? 'Unknown product',
  hardwareRevisionCode: revision?.code ?? 'UNKNOWN',
});

const toFirmwareReference = (value?: FirmwareReferenceDto | null): FirmwareReferenceFields | null =>
  value
    ? {
        device: value.device.trim(),
        hardwareRevision: value.hardwareRevision.trim(),
        filename: value.filename.trim(),
      }
    : null;

const toMatterConfiguration = (value?: MatterConfigurationDto | null): MatterConfigurationFields | null =>
  value
    ? {
        vendorId: value.vendorId ?? null,
        productId: value.productId ?? null,
        deviceType: value.deviceType ?? null,
      }
    : null;

const toTooling = (value?: ProfileToolingDto | null): ToolingFields | null =>
  value
    ? {
        espIdfVersion: normalizedText(value.espIdfVersion),
        espMatterVersion: normalizedText(value.espMatterVersion),
      }
    : null;

const toCommissioning = (value?: ProfileCommissioningDto | null): CommissioningFields | null =>
  value
    ? {
        discriminatorMode: value.discriminatorMode ?? null,
        passcodeMode: value.passcodeMode ?? null,
      }
    : null;
