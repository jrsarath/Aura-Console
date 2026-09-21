import { createPrivateKey, createPublicKey, KeyObject, sign as cryptoSign, verify as cryptoVerify } from 'crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'fs';
import { readFile } from 'fs/promises';
import { NODE_ENV, SIGNING_KEY_PASSPHRASE, SIGNING_KEY_PATH } from '@config';
import { HttpException } from '@common/exceptions/http.exception';
import { logger } from '@utils/logger';
import { hashFileSha256, publicKeyFingerprint, resolveBaseDir } from '@utils/safe-path';

/**
 * Detached ECDSA P-256 / SHA-256 signatures over firmware images.
 *
 * This module performs cryptography only — no database, no HTTP — so it can be tested against keys
 * generated on the fly. Persisting the resulting signature row and writing audit entries is the
 * caller's job.
 *
 * What this produces is the same primitive as
 * `openssl dgst -sha256 -sign firmware-signing.pem -out image.bin.sig image.bin`: a DER-encoded
 * signature over the raw image bytes. It is **not** the ESP-IDF Secure Boot v2 appended signature
 * block; see docs/webui-design.md §8 for why that is a separate, hardware-validated deliverable.
 *
 * Guarantees:
 * - Private key material is never returned, logged, or serialised. Only the public key and its
 *   fingerprint leave this module.
 * - Key files that are group/world readable are a hard startup-style failure in production.
 * - A passphrase-protected key requires `SIGNING_KEY_PASSPHRASE`; the absence of one is an error
 *   rather than a silent fallback.
 */

export const SIGNATURE_ALGORITHM = 'ecdsa-p256-sha256' as const;
export type SignatureAlgorithm = typeof SIGNATURE_ALGORITHM;

export const SIGNATURE_FILE_SUFFIX = '.sig';

/** Signing materialises the whole image in memory, so the size is bounded. */
export const MAX_SIGN_BYTES = 64 * 1024 * 1024;

export interface SigningKeyInfo {
  algorithm: SignatureAlgorithm;
  curve: string;
  fingerprint: string;
  publicKeyPem: string;
  keyPath: string;
  encrypted: boolean;
  loadedAt: string;
}

export interface SignResult {
  algorithm: SignatureAlgorithm;
  keyFingerprint: string;
  artifactSha256: string;
  signature: Buffer;
  signatureB64: string;
  size: number;
}

export interface VerifyResult {
  valid: boolean;
  keyFingerprint: string;
  artifactSha256: string;
  size: number;
}

export interface SigningServiceOptions {
  keyPath?: string;
  passphrase?: string;
  /** Explicit PKCS#8 PEM, used by tests instead of reading from disk. Bypasses the file checks. */
  privateKeyPem?: string;
  /** Overrides the production permission enforcement. */
  enforceFilePermissions?: boolean;
}

const ENCRYPTED_PEM_MARKER = '-----BEGIN ENCRYPTED PRIVATE KEY-----';

/**
 * Lazy singleton. Route classes are instantiated per request in this codebase, so loading the key in
 * a constructor would mean reading and parsing the PEM on every request.
 */
let instance: SigningService | null = null;

export default class SigningService {
  private privateKey: KeyObject | null = null;
  private publicKeyObject: KeyObject | null = null;
  private readonly resolvedKeyPath: string;
  private readonly configuredKeyPath: string;
  private readonly passphrase?: string;
  private readonly inlinePem?: string;
  private readonly enforceFilePermissions: boolean;
  private encrypted = false;
  private loadedAt: Date | null = null;
  private loadError: string | null = null;

  constructor(options: SigningServiceOptions = {}) {
    this.configuredKeyPath = options.keyPath ?? SIGNING_KEY_PATH;
    this.resolvedKeyPath = options.privateKeyPem ? '' : resolveBaseDir(this.configuredKeyPath);
    this.passphrase = options.passphrase ?? SIGNING_KEY_PASSPHRASE;
    this.inlinePem = options.privateKeyPem;
    this.enforceFilePermissions = options.enforceFilePermissions ?? NODE_ENV === 'production';
  }

  /** True when a usable key is present. Health/status surfaces use this instead of throwing. */
  public isConfigured(): boolean {
    try {
      this.load();
      return true;
    } catch {
      return false;
    }
  }

  /** Non-secret description of the active key. Throws 503 when no key is configured. */
  public getKeyInfo(): SigningKeyInfo {
    const { publicKey } = this.load();

    if (!this.loadedAt) this.loadedAt = new Date();

    return {
      algorithm: SIGNATURE_ALGORITHM,
      curve: publicKey.asymmetricKeyDetails?.namedCurve ?? 'prime256v1',
      fingerprint: publicKeyFingerprint(publicKey),
      publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
      keyPath: this.configuredKeyPath,
      encrypted: this.encrypted,
      loadedAt: this.loadedAt.toISOString(),
    };
  }

  /**
   * Loads and validates the key, memoised after the first success. A failed load is not cached as a
   * success — the error is retained so the caller gets a precise, non-secret reason.
   */
  private load(): { privateKey: KeyObject; publicKey: KeyObject } {
    if (this.privateKey && this.publicKeyObject) {
      return { privateKey: this.privateKey, publicKey: this.publicKeyObject };
    }

    if (this.loadError) throw new HttpException(503, this.loadError);

    try {
      const pem = this.readPem();
      this.encrypted = pem.includes(ENCRYPTED_PEM_MARKER);

      if (this.encrypted && !this.passphrase) {
        throw new Error('signing key is passphrase-protected but SIGNING_KEY_PASSPHRASE is not set');
      }

      const privateKey = createPrivateKey(this.encrypted ? { key: pem, passphrase: this.passphrase } : { key: pem });

      if (privateKey.asymmetricKeyType !== 'ec') {
        throw new Error(`unsupported signing key type "${privateKey.asymmetricKeyType}" — expected an EC P-256 key`);
      }

      const curve = privateKey.asymmetricKeyDetails?.namedCurve;
      if (curve !== 'prime256v1') {
        throw new Error(`unsupported curve "${curve}" — expected prime256v1 (P-256)`);
      }

      this.privateKey = privateKey;
      this.publicKeyObject = createPublicKey(privateKey);
      this.loadedAt = new Date();

      logger.info(`Firmware signing key loaded (${publicKeyFingerprint(this.publicKeyObject)})`);

      return { privateKey: this.privateKey, publicKey: this.publicKeyObject };
    } catch (error) {
      // The message must never echo key material; only the reason.
      this.loadError = `Signing key unavailable: ${(error as Error).message}`;
      throw new HttpException(503, this.loadError);
    }
  }

  private readPem(): string {
    if (this.inlinePem) return this.inlinePem;

    if (!existsSync(this.resolvedKeyPath)) {
      throw new Error(`no key file at ${this.configuredKeyPath}`);
    }

    const stats = statSync(this.resolvedKeyPath);
    const overlyPermissive = (stats.mode & 0o077) !== 0;

    if (overlyPermissive) {
      const message = `key file ${this.configuredKeyPath} is group/world readable (expected mode 0600)`;
      if (this.enforceFilePermissions) throw new Error(message);
      logger.warn(`${message} — allowed because NODE_ENV is not production`);
    }

    return readFileSync(this.resolvedKeyPath, 'utf8');
  }

  /** Signs the exact bytes on disk and returns the signature plus the digest that binds them. */
  public async signFile(absolutePath: string): Promise<SignResult> {
    const { privateKey, publicKey } = this.load();

    const stats = statSync(absolutePath);
    if (stats.size > MAX_SIGN_BYTES) {
      throw new HttpException(413, `Firmware is too large to sign (limit ${MAX_SIGN_BYTES} bytes)`);
    }

    const data = await readFile(absolutePath);

    // ECDSA signs the SHA-256 digest of the message; Node performs the hashing when an algorithm is
    // given, and DER is the wire format openssl and espsecure expect.
    const signature = cryptoSign('sha256', data, { key: privateKey, dsaEncoding: 'der' });

    return {
      algorithm: SIGNATURE_ALGORITHM,
      keyFingerprint: publicKeyFingerprint(publicKey),
      artifactSha256: await hashFileSha256(absolutePath),
      signature,
      signatureB64: signature.toString('base64'),
      size: stats.size,
    };
  }

  /** Verifies a signature against the current key. Never throws for a bad signature — returns false. */
  public async verifyFile(absolutePath: string, signature: Buffer): Promise<VerifyResult> {
    const { publicKey } = this.load();

    const data = await readFile(absolutePath);
    const valid = cryptoVerify('sha256', data, { key: publicKey, dsaEncoding: 'der' }, signature);

    return {
      valid,
      keyFingerprint: publicKeyFingerprint(publicKey),
      artifactSha256: await hashFileSha256(absolutePath),
      size: statSync(absolutePath).size,
    };
  }

  /** Verifies against an explicitly supplied public key, e.g. to check an externally produced `.sig`. */
  public async verifyFileWithPublicKey(absolutePath: string, signature: Buffer, publicKeyPem: string): Promise<VerifyResult> {
    const publicKey = createPublicKey(publicKeyPem);
    const data = await readFile(absolutePath);
    const valid = cryptoVerify('sha256', data, { key: publicKey, dsaEncoding: 'der' }, signature);

    return {
      valid,
      keyFingerprint: publicKeyFingerprint(publicKey),
      artifactSha256: await hashFileSha256(absolutePath),
      size: statSync(absolutePath).size,
    };
  }

  /** Writes `<image>.sig` next to the image. Mode 0644 — signatures are public material. */
  public writeSignatureFile(absolutePath: string, signature: Buffer): string {
    const target = `${absolutePath}${SIGNATURE_FILE_SUFFIX}`;
    writeFileSync(target, signature, { mode: 0o644 });
    return target;
  }

  /** Reads the stored `.sig` for an image, or null when it has never been signed. */
  public readSignatureFile(absolutePath: string): Buffer | null {
    const target = `${absolutePath}${SIGNATURE_FILE_SUFFIX}`;
    if (!existsSync(target)) return null;

    return readFileSync(target);
  }

  /** Drops loaded key material. Best-effort; used by key rotation and tests. */
  public reset(): void {
    this.privateKey = null;
    this.publicKeyObject = null;
    this.loadedAt = null;
    this.loadError = null;
  }
}

export const getSigningService = (): SigningService => {
  if (!instance) instance = new SigningService();
  return instance;
};

/** Test seam: replaces the process-wide signer. */
export const setSigningService = (service: SigningService | null): void => {
  instance = service;
};
