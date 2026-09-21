import { model, Schema, Document } from 'mongoose';
import type { ProductRecord, ProductStatus } from '@aura/contracts';
import { MATTER_VENDOR_ID_MAX, MATTER_VENDOR_ID_MIN } from '@utils/identifiers.util';

/**
 * A product is a device *family* definition — "Aura Sensor", "Aura Plug" — not an individual unit and
 * not a stock item. It is the root of the domain: hardware revisions hang off it, manufacturing
 * profiles hang off those, and a future device id is built from its `code`.
 *
 * `code` is the short professional identifier (`AURS`) that a future device id generator prefixes:
 * `AURS-000001`. It is deliberately separate from any cryptographic identity and from the database id;
 * see `@utils/identifiers.util` for the identity rules.
 *
 * ## Uniqueness and the lifecycle
 *
 * There is no delete endpoint — a product that is no longer sold is marked `inactive`. Uniqueness for
 * `code` and `slug` deliberately covers inactive records too (no `partialFilterExpression`): a retired
 * code must stay reserved, because reusing `AURS` for another family would make historical device ids
 * and audit records ambiguous. The same reasoning applies to hardware revision codes and manufacturing
 * profile names within their parent product.
 */

export interface ProductFields {
  code: string;
  name: string;
  slug: string;
  description?: string | null;
  status: ProductStatus;
  matterVendorId?: number | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface IProduct extends ProductFields, Document {}

/** Structural input for `toProductRecord`: a hydrated document or a `.lean()` result. */
export type ProductSource = ProductFields & { _id: unknown };

const productSchema: Schema = new Schema(
  {
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 8 },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 80 },
    description: { type: String, default: null, maxlength: 2000 },
    status: { type: String, enum: ['active', 'inactive'], required: true, default: 'active' },
    matterVendorId: { type: Number, default: null, min: MATTER_VENDOR_ID_MIN, max: MATTER_VENDOR_ID_MAX },
  },
  { timestamps: true },
);

productSchema.index({ code: 1 }, { unique: true });
productSchema.index({ slug: 1 }, { unique: true });

const productModel = model<IProduct>('Product', productSchema);

export default productModel;

const toIso = (value: Date | null | undefined): string | null => (value instanceof Date ? value.toISOString() : null);

/** JSON-safe projection. `hardwareRevisionCount` is resolved by the caller (one query per page). */
export const toProductRecord = (product: ProductSource, hardwareRevisionCount: number): ProductRecord => ({
  id: String(product._id),
  code: product.code,
  name: product.name,
  slug: product.slug,
  description: product.description ?? null,
  status: product.status,
  matterVendorId: product.matterVendorId ?? null,
  hardwareRevisionCount,
  createdAt: toIso(product.createdAt) ?? new Date(0).toISOString(),
  updatedAt: toIso(product.updatedAt) ?? new Date(0).toISOString(),
});
