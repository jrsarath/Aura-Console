import { model, Schema, Document, Types } from 'mongoose';
import type { CommissioningMode, ManufacturingProfileRecord, MatterConfiguration, ProfileCommissioning, ProfileTooling } from '@aura/contracts';
import {
  FIRMWARE_REFERENCE_PART_PATTERN,
  MATTER_DEVICE_TYPE_MAX,
  MATTER_DEVICE_TYPE_MIN,
  MATTER_PRODUCT_ID_MAX,
  MATTER_PRODUCT_ID_MIN,
  MATTER_VENDOR_ID_MAX,
  MATTER_VENDOR_ID_MIN,
  PROVISIONING_PROVIDER_MAX_LENGTH,
} from '@utils/identifiers.util';

/**
 * A manufacturing profile is *configuration*, not hardware: it describes how one product/hardware
 * revision combination is manufactured and provisioned — which provider runs the step, which
 * firmware artifact it flashes today, which Matter identities it targets, and which toolchain the
 * build assumes.
 *
 * A future provisioning run will be driven from a profile like this one, which is why the record is a
 * stable, versioned, auditable configuration boundary rather than a bag of flags on the revision.
 * Everything downstream (batches, devices, provisioning jobs) is a later pass; nothing here creates
 * one.
 *
 * ## What must never be stored here
 *
 * There is no field for a Matter discriminator, a setup passcode, a SPAKE2+ verifier, a DAC/PAI/PAA
 * certificate or a private key, and there must never be one. Credential *material* belongs to a future
 * credential provider and to the provisioning run that consumes it — those are secrets with their own
 * custody rules, and this collection is ordinary operator-visible configuration. The optional
 * `matter` ids are public identifiers, and `commissioning` holds *modes* (`random`, `fixed`,
 * `derived`) that describe how a code will be produced, never the code itself.
 *
 * `provisioningProvider` is an identifier looked up in a provider registry — `esptool`, `esp-matter`,
 * `custom.aura.v1`. It is never a command, a path or a script: the API must not accept instructions to
 * execute. `firmwareReference` is likewise restricted to the same single path segment charset the
 * device-facing OTA routes accept, so a traversal string cannot even be persisted as configuration.
 *
 * Uniqueness is `(productId, hardwareRevisionId, name)`. Two profiles for the same revision are normal
 * (for example a factory variant and a rework variant); two profiles with the same name for the same
 * revision are a mistake. Names are compared exactly, after trimming, because `name` is operator-facing
 * free text.
 */

export interface FirmwareReferenceFields {
  device: string;
  hardwareRevision: string;
  filename: string;
}

export interface MatterConfigurationFields {
  vendorId?: number | null;
  productId?: number | null;
  deviceType?: number | null;
}

export interface ToolingFields {
  espIdfVersion?: string | null;
  espMatterVersion?: string | null;
}

export interface CommissioningFields {
  discriminatorMode?: CommissioningMode | null;
  passcodeMode?: CommissioningMode | null;
}

export interface ManufacturingProfileFields {
  productId: Types.ObjectId;
  hardwareRevisionId: Types.ObjectId;
  name: string;
  description?: string | null;
  provisioningProvider: string;
  firmwareReference?: FirmwareReferenceFields | null;
  matter?: MatterConfigurationFields | null;
  tooling?: ToolingFields | null;
  commissioning?: CommissioningFields | null;
  active: boolean;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface IManufacturingProfile extends ManufacturingProfileFields, Document {}

/** Structural input for `toManufacturingProfileRecord`: a hydrated document or a `.lean()` result. */
export type ManufacturingProfileSource = ManufacturingProfileFields & { _id: unknown };

const firmwareReferenceSchema = new Schema<FirmwareReferenceFields>(
  {
    // `match` mirrors the OTA path-segment charset at the persistence layer, so a traversal string
    // cannot be stored even if a future code path forgets the DTO.
    device: { type: String, required: true, trim: true, maxlength: 64, match: FIRMWARE_REFERENCE_PART_PATTERN },
    hardwareRevision: { type: String, required: true, trim: true, maxlength: 64, match: FIRMWARE_REFERENCE_PART_PATTERN },
    filename: { type: String, required: true, trim: true, maxlength: 64, match: FIRMWARE_REFERENCE_PART_PATTERN },
  },
  { _id: false },
);

const matterSchema = new Schema<MatterConfigurationFields>(
  {
    vendorId: { type: Number, default: null, min: MATTER_VENDOR_ID_MIN, max: MATTER_VENDOR_ID_MAX },
    productId: { type: Number, default: null, min: MATTER_PRODUCT_ID_MIN, max: MATTER_PRODUCT_ID_MAX },
    deviceType: { type: Number, default: null, min: MATTER_DEVICE_TYPE_MIN, max: MATTER_DEVICE_TYPE_MAX },
  },
  { _id: false },
);

const toolingSchema = new Schema<ToolingFields>(
  {
    espIdfVersion: { type: String, default: null, trim: true, maxlength: 40 },
    espMatterVersion: { type: String, default: null, trim: true, maxlength: 40 },
  },
  { _id: false },
);

const commissioningSchema = new Schema<CommissioningFields>(
  {
    discriminatorMode: { type: String, default: null, enum: ['random', 'fixed', 'derived', null] },
    passcodeMode: { type: String, default: null, enum: ['random', 'fixed', 'derived', null] },
  },
  { _id: false },
);

const manufacturingProfileSchema: Schema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    hardwareRevisionId: { type: Schema.Types.ObjectId, ref: 'HardwareRevision', required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: null, maxlength: 2000 },
    provisioningProvider: { type: String, required: true, trim: true, lowercase: true, maxlength: PROVISIONING_PROVIDER_MAX_LENGTH },
    firmwareReference: { type: firmwareReferenceSchema, default: null },
    matter: { type: matterSchema, default: null },
    tooling: { type: toolingSchema, default: null },
    commissioning: { type: commissioningSchema, default: null },
    active: { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
);

manufacturingProfileSchema.index({ productId: 1, hardwareRevisionId: 1, name: 1 }, { unique: true });
// The product filter is already served by the leftmost prefix of the index above; a revision-only
// filter is not, and the UI offers it as a top-level control.
manufacturingProfileSchema.index({ hardwareRevisionId: 1 });

const manufacturingProfileModel = model<IManufacturingProfile>('ManufacturingProfile', manufacturingProfileSchema);

export default manufacturingProfileModel;

const toIso = (value: Date | null | undefined): string | null => (value instanceof Date ? value.toISOString() : null);

/** Sections are normalised to objects with nullable members so the dashboard renders one shape. */
const toMatterConfiguration = (matter?: MatterConfigurationFields | null): MatterConfiguration => ({
  vendorId: matter?.vendorId ?? null,
  productId: matter?.productId ?? null,
  deviceType: matter?.deviceType ?? null,
});

const toProfileTooling = (tooling?: ToolingFields | null): ProfileTooling => ({
  espIdfVersion: tooling?.espIdfVersion ?? null,
  espMatterVersion: tooling?.espMatterVersion ?? null,
});

const toProfileCommissioning = (commissioning?: CommissioningFields | null): ProfileCommissioning => ({
  discriminatorMode: commissioning?.discriminatorMode ?? null,
  passcodeMode: commissioning?.passcodeMode ?? null,
});

export interface ManufacturingProfileParents {
  productCode: string;
  productName: string;
  hardwareRevisionCode: string;
}

export const toManufacturingProfileRecord = (
  profile: ManufacturingProfileSource,
  parents: ManufacturingProfileParents,
): ManufacturingProfileRecord => ({
  id: String(profile._id),
  productId: String(profile.productId),
  productCode: parents.productCode,
  productName: parents.productName,
  hardwareRevisionId: String(profile.hardwareRevisionId),
  hardwareRevisionCode: parents.hardwareRevisionCode,
  name: profile.name,
  description: profile.description ?? null,
  provisioningProvider: profile.provisioningProvider,
  firmwareReference: profile.firmwareReference
    ? {
        device: profile.firmwareReference.device,
        hardwareRevision: profile.firmwareReference.hardwareRevision,
        filename: profile.firmwareReference.filename,
      }
    : null,
  matter: toMatterConfiguration(profile.matter),
  tooling: toProfileTooling(profile.tooling),
  commissioning: toProfileCommissioning(profile.commissioning),
  active: profile.active,
  createdAt: toIso(profile.createdAt) ?? new Date(0).toISOString(),
  updatedAt: toIso(profile.updatedAt) ?? new Date(0).toISOString(),
});
