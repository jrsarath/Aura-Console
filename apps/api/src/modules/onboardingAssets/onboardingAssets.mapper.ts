import type { MatterOnboardingAssetDto } from '@aura/contracts';
import type { MatterOnboardingAssetRow } from './onboardingAssets.schema';

export function toOnboardingAssetDto(row: MatterOnboardingAssetRow): MatterOnboardingAssetDto {
  return {
    id: row.id,
    deviceId: row.deviceId,
    matterIdentityId: row.matterIdentityId,
    assetKind: row.assetKind,
    status: row.status,
    isTestFixture: row.isTestFixture,
    payload: row.payload,
    formattedManualCode: row.formattedManualCode,
    decodedMetadata: row.decodedMetadata ?? null,
    blockReason: row.blockReason,
    validation: row.validation ?? null,
    generatedAt: row.generatedAt ? row.generatedAt.toISOString() : null,
    validatedAt: row.validatedAt ? row.validatedAt.toISOString() : null,
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
    supersededAt: row.supersededAt ? row.supersededAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
