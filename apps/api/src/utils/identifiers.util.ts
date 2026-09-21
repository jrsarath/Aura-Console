/**
 * Identifier vocabulary for the domain model: product codes, hardware revision codes and the other
 * short strings that are stored verbatim and read by humans.
 *
 * These patterns live in one place because they are a contract, not a formatting preference. A product
 * code becomes the prefix of a public device identifier in a later pass (`<CODE>-<000001>`), so it has
 * to be valid forever: uppercase, short, unambiguous and free of separators that a device-id parser
 * would have to guess about. Tightening or loosening a pattern here is a data migration.
 *
 * ## Public device identifiers (not implemented yet)
 *
 * A future Device record will carry a human-readable public id of the form
 * `<PRODUCT_CODE>-<SEQUENCE>` — for example `AURS-000001`, `AUSP-000001`. That identifier is a label
 * for people, not an identity for the platform:
 *
 * ```text
 * publicDeviceId != internal database id != serial number != MAC/eFuse identity != Matter identity
 * ```
 *
 * Each of those is a separate concept with its own lifecycle and its own trust properties. Nothing in
 * this module generates or derives any of the others, and nothing here should ever be used as a
 * cryptographic input. The products module only establishes the stable `code` that the future
 * generator will read.
 *
 * ## Uniqueness
 *
 * Codes are unique across the whole collection, including records that have been marked inactive. A
 * retired code stays reserved: reusing `AURS` for a different family would make historical device ids
 * ambiguous and make audit records about the old family indistinguishable from the new one.
 */

/**
 * Codes are accepted in any case and stored uppercase: the caller may paste `aurs`, the platform stores
 * `AURS`. What is rejected is anything that cannot become a canonical code, because the pattern is the
 * contract that a future device-id parser relies on.
 */
export const PRODUCT_CODE_PATTERN = /^[A-Za-z][A-Za-z0-9]{1,7}$/;
export const PRODUCT_CODE_MIN_LENGTH = 2;
export const PRODUCT_CODE_MAX_LENGTH = 8;

/** Revision codes are scoped to a product, so a looser charset is safe: `REV-A`, `V2`, `2024.1`. */
export const HARDWARE_REVISION_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/;
export const HARDWARE_REVISION_CODE_MAX_LENGTH = 32;

/** Silabs/Espressif style chip labels: `ESP32-C6`, `ESP32-S3`, `esp32c6`. */
export const CHIP_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/;
export const CHIP_MAX_LENGTH = 32;

/**
 * Provisioning providers are *identifiers*, never commands or paths. Lowercase with dots, dashes and
 * underscores so the value can be looked up in a provider registry (`esptool`, `esp-matter`,
 * `custom.aura.v1`) without ever being interpreted by a shell. Callers may type `ESP-Matter`; it is
 * canonicalised to lowercase before storage.
 */
export const PROVISIONING_PROVIDER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
export const PROVISIONING_PROVIDER_MAX_LENGTH = 64;

/**
 * One path segment of a firmware reference. Deliberately the same charset the device-facing OTA routes
 * accept: a traversal string therefore cannot even be stored as configuration, so a manufacturing
 * profile can never point outside the firmware root.
 */
export const FIRMWARE_REFERENCE_PART_PATTERN = /^(?!\.)[A-Za-z0-9._-]{1,64}$/;

export const MATTER_VENDOR_ID_MIN = 1;
export const MATTER_VENDOR_ID_MAX = 65535;
export const MATTER_PRODUCT_ID_MIN = 1;
export const MATTER_PRODUCT_ID_MAX = 65535;
export const MATTER_DEVICE_TYPE_MIN = 0;
export const MATTER_DEVICE_TYPE_MAX = 65535;

/** Flash is stored in bytes, so `4194304` is 4 MiB. Range: 1 byte to 1 GiB. */
export const FLASH_SIZE_MIN_BYTES = 1;
export const FLASH_SIZE_MAX_BYTES = 1024 * 1024 * 1024;

/**
 * Commissioning modes describe how a future credential provider will *produce* a Matter discriminator
 * or passcode. The values themselves are intentionally absent from this model: they are secrets that
 * belong to the provisioning run, not to a stored configuration record.
 */
export const COMMISSIONING_MODES = ['random', 'fixed', 'derived'] as const;
export type CommissioningMode = (typeof COMMISSIONING_MODES)[number];

export const isCommissioningMode = (value: unknown): value is CommissioningMode =>
  typeof value === 'string' && (COMMISSIONING_MODES as readonly string[]).includes(value);

/** Uppercases and trims a caller-supplied product code. Anything else is rejected by validation. */
export const normalizeProductCode = (value: string): string => value.trim().toUpperCase();

/** Uppercases and trims a caller-supplied hardware revision code. */
export const normalizeRevisionCode = (value: string): string => value.trim().toUpperCase();

/**
 * Lowercases, trims, and reduces a name to a URL-safe slug.
 *
 * Diacritics are stripped rather than transliterated, and runs of anything that is not a letter or
 * digit collapse to a single dash. A name that yields no usable characters falls back to `product`, and
 * uniqueness is enforced by the database index rather than by appending counters here — the caller
 * decides how to report the conflict.
 */
export const slugify = (value: string, fallback = 'product'): string => {
  const slug = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');

  return slug.length > 0 ? slug : fallback;
};
