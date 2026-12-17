import { createHash, createPrivateKey, createPublicKey, createSign, createVerify, type KeyObject } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { SignatureDto, SigningKeyInfoDto, SigningStateDto } from '@aura/contracts';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ApiException } from '@/common/errors/api-exception';
import { generateUuidV7 } from '@/common/utils/id';
import { APP_CONFIG, type AppConfig } from '@/config/env.schema';
import { DatabaseService } from '@/infrastructure/database/database.service';
import { encodeFirmwareId, FirmwareFsService } from '@/infrastructure/storage/firmware-fs';
import { AuditService } from '@/modules/audit/audit.service';
import { mapSignatureRowToDto } from './signing.mapper';
import { SigningRepository } from './signing.repository';

interface LoadedKeyMaterial {
  privateKey: KeyObject;
  publicKey: KeyObject;
  publicKeyPem: string;
  keyFingerprint: string;
}

@Injectable()
export class SigningService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly database: DatabaseService,
    private readonly firmwareFs: FirmwareFsService,
    private readonly signingRepository: SigningRepository,
    private readonly auditService: AuditService,
  ) {}

  private loadKeyMaterial(): { material: LoadedKeyMaterial | null; reason?: string } {
    const keyPath = path.resolve(process.cwd(), this.config.signingKeyPath);
    if (!fs.existsSync(keyPath)) {
      return { material: null, reason: 'Signing key file not found' };
    }

    if (this.config.nodeEnv === 'production') {
      const mode = fs.statSync(keyPath).mode & 0o777;
      if (mode !== 0o600) {
        return { material: null, reason: `Signing key permissions must be 0600 in production (got 0${mode.toString(8)})` };
      }
    }

    try {
      const pem = fs.readFileSync(keyPath, 'utf8');
      const privateKey = createPrivateKey({
        key: pem,
        ...(this.config.signingKeyPassphrase ? { passphrase: this.config.signingKeyPassphrase } : {}),
      });
      const publicKey = createPublicKey(privateKey);
      const spkiDer = publicKey.export({ type: 'spki', format: 'der' });
      const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
      const keyFingerprint = createHash('sha256').update(spkiDer).digest('hex');
      return { material: { privateKey, publicKey, publicKeyPem, keyFingerprint } };
    } catch {
      return { material: null, reason: 'Failed to parse signing private key' };
    }
  }

  getKeyInfo(): SigningKeyInfoDto {
    const { material, reason } = this.loadKeyMaterial();
    if (!material) {
      return {
        algorithm: 'ecdsa-p256-sha256',
        available: false,
        keyFingerprint: null,
        publicKeyPem: null,
        reason,
      };
    }
    return {
      algorithm: 'ecdsa-p256-sha256',
      available: true,
      keyFingerprint: material.keyFingerprint,
      publicKeyPem: material.publicKeyPem,
    };
  }

  async computeShallowStates(
    entries: { firmwareId: string; expectedSha256?: string }[],
  ): Promise<Map<string, SigningStateDto>> {
    const sigMap = await this.signingRepository.findLatestForFirmwareIds(entries.map((e) => e.firmwareId));
    const result = new Map<string, SigningStateDto>();

    for (const entry of entries) {
      const sig = sigMap.get(entry.firmwareId);
      if (!sig) {
        result.set(entry.firmwareId, { state: 'unsigned', verified: false });
        continue;
      }

      if (entry.expectedSha256 && sig.artifactSha256 !== entry.expectedSha256) {
        result.set(entry.firmwareId, {
          state: 'stale',
          verified: false,
          reason: 'signature_digest_mismatch',
          keyFingerprint: sig.keyFingerprint,
          signedAt: sig.createdAt.toISOString(),
          signedByEmail: sig.signedByEmail,
        });
        continue;
      }

      result.set(entry.firmwareId, {
        state: 'signed',
        verified: false,
        keyFingerprint: sig.keyFingerprint,
        signedAt: sig.createdAt.toISOString(),
        signedByEmail: sig.signedByEmail,
      });
    }

    return result;
  }

  /**
   * Deep cryptographic verification: checks file presence, re-hashes bytes on disk,
   * compares digest, and cryptographically verifies ECDSA P-256 DER signature (Spec §3.4).
   */
  async verifyDeep(storageKey: string, expectedArtifactSha256?: string): Promise<SigningStateDto> {
    let resolved;
    try {
      resolved = this.firmwareFs.resolveStorageKey(storageKey);
    } catch (err) {
      if (err instanceof ApiException && err.getStatus() === HttpStatus.NOT_FOUND) {
        return { state: 'invalid', verified: true, reason: 'artifact_file_missing' };
      }
      throw err;
    }

    const firmwareId = encodeFirmwareId(resolved.storageKey);
    const { sha256: diskSha256 } = await this.firmwareFs.hashFileSha256(resolved.absolutePath);

    if (expectedArtifactSha256 && diskSha256 !== expectedArtifactSha256) {
      return { state: 'invalid', verified: true, reason: 'artifact_bytes_changed' };
    }

    const sig = await this.signingRepository.findLatestByFirmwareId(firmwareId);
    if (!sig) {
      return { state: 'unsigned', verified: true };
    }

    if (sig.artifactSha256 !== diskSha256) {
      return {
        state: 'stale',
        verified: true,
        reason: 'signature_digest_mismatch',
        keyFingerprint: sig.keyFingerprint,
        signedAt: sig.createdAt.toISOString(),
        signedByEmail: sig.signedByEmail,
      };
    }

    const { material } = this.loadKeyMaterial();
    if (!material) {
      return {
        state: 'invalid',
        verified: true,
        reason: 'signing_key_unavailable',
        keyFingerprint: sig.keyFingerprint,
      };
    }

    const sidecarPath = `${resolved.absolutePath}.sig`;
    let sigB64 = sig.signatureB64;
    if (fs.existsSync(sidecarPath)) {
      const sidecarContent = fs.readFileSync(sidecarPath, 'utf8').trim();
      if (sidecarContent !== sig.signatureB64) {
        return {
          state: 'invalid',
          verified: true,
          reason: 'signature_invalid',
          keyFingerprint: sig.keyFingerprint,
        };
      }
      sigB64 = sidecarContent;
    }

    const fileBytes = fs.readFileSync(resolved.absolutePath);
    const verifier = createVerify('SHA256');
    verifier.update(fileBytes);
    verifier.end();

    let valid = false;
    try {
      valid = verifier.verify(
        { key: material.publicKey, dsaEncoding: 'der' },
        Buffer.from(sigB64, 'base64'),
      );
    } catch {
      valid = false;
    }

    if (!valid) {
      return {
        state: 'invalid',
        verified: true,
        reason: 'signature_invalid',
        keyFingerprint: sig.keyFingerprint,
      };
    }

    return {
      state: 'signed',
      verified: true,
      keyFingerprint: sig.keyFingerprint,
      signedAt: sig.createdAt.toISOString(),
      signedByEmail: sig.signedByEmail,
    };
  }

  async signFirmware(
    storageKey: string,
    actor: { userId: string; email: string },
  ): Promise<SignatureDto> {
    const { material, reason } = this.loadKeyMaterial();
    if (!material) {
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'SIGNING_KEY_UNAVAILABLE',
        reason ?? 'Signing key unavailable',
      );
    }

    const resolved = this.firmwareFs.resolveStorageKey(storageKey);
    const firmwareId = encodeFirmwareId(resolved.storageKey);
    const { sha256, sizeBytes } = await this.firmwareFs.hashFileSha256(resolved.absolutePath);

    // Refuse re-signing an already validly signed (firmwareId, keyFingerprint, artifactSha256) (Spec §2.2)
    const existing = await this.signingRepository.findByFirmwareAndKey(firmwareId, material.keyFingerprint);
    if (existing && existing.artifactSha256 === sha256) {
      const check = await this.verifyDeep(resolved.storageKey);
      if (check.state === 'signed') {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'SIGNATURE_EXISTS',
          'Firmware is already validly signed with the active key',
        );
      }
    }

    const fileBytes = fs.readFileSync(resolved.absolutePath);
    const signer = createSign('SHA256');
    signer.update(fileBytes);
    signer.end();
    const signatureB64 = signer.sign({ key: material.privateKey, dsaEncoding: 'der' }).toString('base64');

    // Fail-closed audit inside transaction BEFORE writing sidecar (Spec §2.2, §3.4)
    const saved = await this.database.tx(async (tx) => {
      await this.auditService.record(
        {
          action: 'firmware.sign',
          result: 'success',
          targetType: 'firmware',
          targetId: firmwareId,
          metadata: {
            storageKey: resolved.storageKey,
            keyFingerprint: material.keyFingerprint,
            artifactSha256: sha256,
          },
        },
        { tx, failClosed: true },
      );

      return this.signingRepository.upsert(
        {
          id: generateUuidV7(),
          firmwareId,
          relativePath: resolved.storageKey,
          algorithm: 'ecdsa-p256-sha256',
          keyFingerprint: material.keyFingerprint,
          signatureB64,
          artifactSha256: sha256,
          size: sizeBytes,
          signedByUserId: actor.userId,
          signedByEmail: actor.email,
          createdAt: new Date(),
        },
        tx,
      );
    });

    // Atomic sidecar write: temp file + rename
    const sidecarPath = `${resolved.absolutePath}.sig`;
    const tmpPath = `${sidecarPath}.${generateUuidV7()}.tmp`;
    fs.writeFileSync(tmpPath, `${signatureB64}\n`, 'utf8');
    fs.renameSync(tmpPath, sidecarPath);

    return mapSignatureRowToDto(saved);
  }
}
