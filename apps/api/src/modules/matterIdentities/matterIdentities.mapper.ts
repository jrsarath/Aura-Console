import type { MatterIdentityDto } from '@aura/contracts';
import type { MatterIdentityRow } from './matterIdentities.schema';

export function toMatterIdentityDto(row: MatterIdentityRow): MatterIdentityDto {
  return {
    id: row.id,
    deviceId: row.deviceId,
    status: row.status,
    identityType: row.identityType,
    current: row.current,
    supersedesId: row.supersedesId,
    provider: row.provider,
    credentialProfile: row.credentialProfile,
    credentialKind: row.credentialKind,
    credentialReference: row.credentialReference,
    credentialVersion: row.credentialVersion,
    certificateSerial: row.certificateSerial,
    verificationStatus: row.verificationStatus,
    registeredBy: row.registeredBy,
    matter: row.matter,
    hardwareBinding: row.hardwareBinding,
    attestation: row.attestation ?? null,
    verification: row.verification ?? null,
    lastError: row.lastError ?? null,
    issuedAt: row.issuedAt ? row.issuedAt.toISOString() : null,
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
    supersededAt: row.supersededAt ? row.supersededAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
