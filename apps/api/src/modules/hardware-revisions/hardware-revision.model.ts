import { model, Schema, Document, Types } from 'mongoose';
import type { HardwareRevisionRecord } from '@aura/contracts';
import { CHIP_MAX_LENGTH, FLASH_SIZE_MAX_BYTES, FLASH_SIZE_MIN_BYTES } from '@utils/identifiers.util';

/**
 * A hardware revision is one physical design of a product: the board, the chip and the toolchain that
 * builds for it. `REV-A` and `REV-B` of the same product are different revisions with different
 * firmware; they are still the same product family.
 *
 * A revision belongs to exactly one product and is identified by its `code` within that product, which
 * is why the unique index is compound. `productId` and `code` are immutable after creation: a revision
 * is referenced by manufacturing profiles and by the firmware tree (`firmwares/<device>/<revision>/`),
 * so re-parenting or renaming one would silently point those references at the wrong design.
 *
 * `flashSize` is stored in **bytes** (`4194304` is 4 MiB) because that is what partition tables and
 * esptool use; a human-readable size is a presentation concern.
 *
 * Lifecycle is the `active` flag. There is no delete endpoint, and a retired revision still holds its
 * `(productId, code)` slot — see the note in `product.model.ts`.
 */

export interface HardwareRevisionFields {
  productId: Types.ObjectId;
  code: string;
  name?: string | null;
  chip: string;
  flashSize?: number | null;
  partitionScheme?: string | null;
  espIdfVersion?: string | null;
  espMatterVersion?: string | null;
  active: boolean;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface IHardwareRevision extends HardwareRevisionFields, Document {}

/** Structural input for `toHardwareRevisionRecord`: a hydrated document or a `.lean()` result. */
export type HardwareRevisionSource = HardwareRevisionFields & { _id: unknown };

const hardwareRevisionSchema: Schema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 32 },
    name: { type: String, default: null, trim: true, maxlength: 120 },
    chip: { type: String, required: true, trim: true, maxlength: CHIP_MAX_LENGTH },
    flashSize: { type: Number, default: null, min: FLASH_SIZE_MIN_BYTES, max: FLASH_SIZE_MAX_BYTES },
    partitionScheme: { type: String, default: null, trim: true, maxlength: 64 },
    espIdfVersion: { type: String, default: null, trim: true, maxlength: 40 },
    espMatterVersion: { type: String, default: null, trim: true, maxlength: 40 },
    active: { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
);

// Serves both "revisions of a product" (leftmost prefix) and the per-product code uniqueness rule.
hardwareRevisionSchema.index({ productId: 1, code: 1 }, { unique: true });

const hardwareRevisionModel = model<IHardwareRevision>('HardwareRevision', hardwareRevisionSchema);

export default hardwareRevisionModel;

const toIso = (value: Date | null | undefined): string | null => (value instanceof Date ? value.toISOString() : null);

export interface HardwareRevisionParents {
  productCode: string;
  productName: string;
}

/**
 * JSON-safe projection. The parent product's code and name are denormalised into the response so the
 * table can be rendered without a second request; `productId` remains the identifier the filters use.
 */
export const toHardwareRevisionRecord = (
  revision: HardwareRevisionSource,
  parents: HardwareRevisionParents,
  manufacturingProfileCount: number,
): HardwareRevisionRecord => ({
  id: String(revision._id),
  productId: String(revision.productId),
  productCode: parents.productCode,
  productName: parents.productName,
  code: revision.code,
  name: revision.name ?? null,
  chip: revision.chip,
  flashSize: revision.flashSize ?? null,
  partitionScheme: revision.partitionScheme ?? null,
  espIdfVersion: revision.espIdfVersion ?? null,
  espMatterVersion: revision.espMatterVersion ?? null,
  active: revision.active,
  manufacturingProfileCount,
  createdAt: toIso(revision.createdAt) ?? new Date(0).toISOString(),
  updatedAt: toIso(revision.updatedAt) ?? new Date(0).toISOString(),
});
