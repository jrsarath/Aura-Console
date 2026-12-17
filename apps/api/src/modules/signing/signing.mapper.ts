import type { SignatureDto } from '@aura/contracts';
import type { SignatureRow } from './signing.schema';

export function mapSignatureRowToDto(row: SignatureRow): SignatureDto {
  return {
    id: row.id,
    firmwareId: row.firmwareId,
    relativePath: row.relativePath,
    algorithm: 'ecdsa-p256-sha256',
    keyFingerprint: row.keyFingerprint,
    signatureB64: row.signatureB64,
    artifactSha256: row.artifactSha256,
    size: row.size,
    signedByUserId: row.signedByUserId,
    signedByEmail: row.signedByEmail,
    createdAt: row.createdAt.toISOString(),
  };
}
