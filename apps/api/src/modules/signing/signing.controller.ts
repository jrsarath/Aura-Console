import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, UseGuards, UseInterceptors } from '@nestjs/common';
import { Request } from 'express';
import { HttpException } from '@common/exceptions/http.exception';
import { Auth } from '@common/decorators/auth.decorator';
import { RequireCapability } from '@common/decorators/require-capability.decorator';
import { CapabilityGuard } from '@common/guards/capability.guard';
import { RateLimit } from '@common/guards/rate-limit.guard';
import { byAuthenticatedUser, signingLimiter } from '@common/rate-limit';
import { AuthenticatedUser } from '@common/interfaces/auth.interface';
import AuditService from '@modules/audit/audit.service';
import FirmwareInventoryService from '@modules/firmware/firmware-inventory.service';
import { SignFirmwareDto, VerifyFirmwareDto } from '@modules/signing/signing.dto';
import SignatureModel from '@modules/signing/signature.model';
import { getSigningService } from '@modules/signing/signing.service';

/**
 * Firmware signing endpoints.
 *
 * Boundaries worth stating explicitly:
 * - The private key never leaves `SigningService`. Responses carry only the public key, its
 *   fingerprint, and the artifact digest.
 * - Every signature response includes the SHA-256 of the exact bytes signed, because a signature
 *   without the digest it covers cannot be audited later.
 * - The audit write is **fail-closed**: if the trail cannot be written, the signature is not returned.
 *   For the highest-consequence action in the product, an unrecorded action is worse than a failed one.
 *
 * The limiter runs after the capability check and before validation, matching the previous router's
 * ordering: an unauthorized caller is rejected before a request is charged against the signing budget.
 */
@Controller('api/admin/signing')
@UseGuards(CapabilityGuard)
export class SigningController {
  constructor(private readonly inventory: FirmwareInventoryService, private readonly auditService: AuditService) {}

  /** Public key material and fingerprint. Never includes the private key. */
  @Get('key')
  @RequireCapability('signing:read')
  public getKey() {
    return getSigningService().getKeyInfo();
  }

  @Post('sign')
  @HttpCode(HttpStatus.CREATED)
  @RequireCapability('signing:sign')
  @UseInterceptors(RateLimit({ limiter: signingLimiter, key: byAuthenticatedUser, message: 'Too many signing requests. Please slow down.' }))
  public async sign(@Body() body: SignFirmwareDto, @Req() req: Request, @Auth('user') user: AuthenticatedUser | undefined) {
    if (!user) throw new HttpException(401, 'Authentication required');

    const { firmwareId } = body;
    const signing = getSigningService();

    // Containment is enforced inside `resolveById`; only a real file under the firmware root can
    // reach the signer.
    const { record, absolutePath } = await this.inventory.resolveById(firmwareId);

    const result = await signing.signFile(absolutePath);
    signing.writeSignatureFile(absolutePath, result.signature);

    // Upsert per (artifact, key) so re-signing with the same key replaces the record while a
    // signature from a rotated key is retained.
    await SignatureModel.findOneAndUpdate(
      { firmwareId: record.id, keyFingerprint: result.keyFingerprint },
      {
        $set: {
          relativePath: record.relativePath,
          algorithm: result.algorithm,
          signatureB64: result.signatureB64,
          artifactSha256: result.artifactSha256,
          size: result.size,
          signedByUserId: user.id,
          signedByEmail: user.email,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    await this.auditService.record(
      {
        action: 'firmware.sign',
        ...this.auditService.context(req),
        targetType: 'firmware',
        targetId: record.relativePath,
        metadata: {
          algorithm: result.algorithm,
          keyFingerprint: result.keyFingerprint,
          artifactSha256: result.artifactSha256,
          size: result.size,
        },
      },
      { failClosed: true },
    );

    return {
      firmware: {
        id: record.id,
        relativePath: record.relativePath,
        filename: record.filename,
        device: record.device,
        hardwareRevision: record.hardwareRevision,
        size: result.size,
      },
      algorithm: result.algorithm,
      keyFingerprint: result.keyFingerprint,
      artifactSha256: result.artifactSha256,
      signatureBase64: result.signatureB64,
      signedBy: user.email,
    };
  }

  /**
   * Verifies a signature against the bytes currently on disk. The signature is taken from, in order:
   * the request body, the `.sig` file next to the artifact, or the stored signature row.
   *
   * When a stored row exists, the artifact digest is compared with the one recorded at signing time.
   * A valid signature over different bytes means the file was replaced after signing — the single most
   * important thing this endpoint can tell an operator.
   */
  @Post('verify')
  @HttpCode(HttpStatus.OK)
  @RequireCapability('signing:read')
  public async verify(@Body() body: VerifyFirmwareDto, @Req() req: Request) {
    const { firmwareId, signatureBase64, publicKeyPem } = body;
    const signing = getSigningService();

    const { record, absolutePath } = await this.inventory.resolveById(firmwareId);
    const stored = await SignatureModel.findOne({ firmwareId: record.id }).sort({ createdAt: -1 }).lean();

    const signatureFromBody = typeof signatureBase64 === 'string' && signatureBase64.length > 0 ? Buffer.from(signatureBase64, 'base64') : null;
    const providedSignature = signatureFromBody ?? signing.readSignatureFile(absolutePath);
    const storedSignature = stored ? Buffer.from(String(stored.signatureB64), 'base64') : null;

    const signature = providedSignature ?? storedSignature;
    const source: 'request' | 'file' | 'database' = signatureFromBody ? 'request' : providedSignature ? 'file' : 'database';

    if (!signature || signature.length === 0) {
      throw new HttpException(404, 'No signature is available for this firmware');
    }

    const result =
      typeof publicKeyPem === 'string' && publicKeyPem.length > 0
        ? await signing.verifyFileWithPublicKey(absolutePath, signature, publicKeyPem)
        : await signing.verifyFile(absolutePath, signature);

    const payload = {
      valid: result.valid,
      source,
      algorithm: stored?.algorithm ?? 'ecdsa-p256-sha256',
      keyFingerprint: result.keyFingerprint,
      artifactSha256: result.artifactSha256,
      size: result.size,
      storedArtifactSha256: stored?.artifactSha256 ?? null,
      // False means the artifact changed since it was signed, even if the signature itself is valid.
      matchesStoredArtifact: stored ? stored.artifactSha256 === result.artifactSha256 : null,
    };

    await this.auditService.record({
      action: 'firmware.verify',
      result: result.valid ? 'success' : 'failure',
      ...this.auditService.context(req),
      targetType: 'firmware',
      targetId: record.relativePath,
      metadata: {
        source,
        valid: result.valid,
        artifactSha256: result.artifactSha256,
        matchesStoredArtifact: payload.matchesStoredArtifact,
      },
    });

    return payload;
  }
}

export default SigningController;
