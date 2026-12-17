import { randomBytes } from 'node:crypto';
import type {
  CredentialProfile,
  MatterCredentialKind,
  MatterIdentityVerificationStatus,
  MatterProviderInfoDto,
} from '@aura/contracts';
import { HttpStatus } from '@nestjs/common';
import { ApiException } from '@/common/errors/apiException';
import type { MatterIdentityRow } from './matterIdentities.schema';

export interface MatterIssueOutcome {
  credentialKind: MatterCredentialKind;
  credentialReference: string;
  certificateSerial: string | null;
  attestation: {
    issuerReference: string | null;
    chainVerified: boolean;
    detail?: string;
  };
}

export interface MatterVerifyOutcome {
  status: MatterIdentityVerificationStatus;
  chainVerified: boolean;
  steps: Array<{ step: string; ok: boolean; detail?: string }>;
}

export interface MatterCredentialProvider {
  readonly id: CredentialProfile;
  issue(identity: MatterIdentityRow): Promise<MatterIssueOutcome>;
  verify(identity: MatterIdentityRow): Promise<MatterVerifyOutcome>;
}

export const MATTER_PROVIDER_CATALOGUE: readonly MatterProviderInfoDto[] = [
  {
    id: 'mock',
    label: 'Mock Credential Provider',
    available: true,
    chainVerifiedCapable: false,
    description: 'Generates synthetic non-production references for software and CI verification.',
    honestStateNote: 'chainVerified is always false — never represents a real PAA/PAI certificate chain.',
  },
  {
    id: 'development',
    label: 'Development Test Attestation',
    available: true,
    chainVerifiedCapable: false,
    description: 'Links bench-local ESP-Matter development test attestation material.',
    honestStateNote:
      'Structural consistency only (certificateSerial=null, issuerReference=null, chainVerified=false).',
  },
  {
    id: 'production',
    label: 'Production PKI / HSM Provider',
    available: false,
    chainVerifiedCapable: true,
    description: 'Production Matter DAC/PAI attestation backed by a certified PKI/HSM.',
    honestStateNote:
      'Unavailable until production PKI/HSM adapter is deployed. Always returns 503 PRODUCTION_PROVIDER_UNAVAILABLE with zero fallback.',
  },
];

class MockMatterCredentialProvider implements MatterCredentialProvider {
  public readonly id = 'mock' as const;

  async issue(identity: MatterIdentityRow): Promise<MatterIssueOutcome> {
    const suffix = randomBytes(6).toString('hex');
    return {
      credentialKind: 'mock',
      credentialReference: `mock-dac-${identity.id.slice(0, 8)}-${suffix}`,
      certificateSerial: `MOCK-${suffix.toUpperCase()}`,
      attestation: {
        issuerReference: 'mock-pai-synthetic',
        chainVerified: false,
        detail: 'Synthetic mock attestation reference — not a real X.509 Matter DAC/PAI chain',
      },
    };
  }

  async verify(identity: MatterIdentityRow): Promise<MatterVerifyOutcome> {
    const ok = Boolean(identity.credentialReference && identity.hardwareBinding.macAddress);
    return {
      status: ok ? 'self_consistent' : 'failed',
      chainVerified: false,
      steps: [
        {
          step: 'reference_present',
          ok: Boolean(identity.credentialReference),
          detail: identity.credentialReference ?? 'missing',
        },
        {
          step: 'hardware_binding_present',
          ok: Boolean(identity.hardwareBinding.macAddress || identity.hardwareBinding.efuseId),
        },
        {
          step: 'paa_pai_chain_check',
          ok: true,
          detail: 'Skipped (mock provider — chainVerified=false)',
        },
      ],
    };
  }
}

class DevelopmentMatterCredentialProvider implements MatterCredentialProvider {
  public readonly id = 'development' as const;

  async issue(identity: MatterIdentityRow): Promise<MatterIssueOutcome> {
    const suffix = randomBytes(4).toString('hex');
    return {
      credentialKind: 'development',
      credentialReference: `dev-dac-${identity.id.slice(0, 8)}-${suffix}`,
      certificateSerial: null,
      attestation: {
        issuerReference: null,
        chainVerified: false,
        detail: 'Bench-local ESP-Matter development test attestation reference (no production PAA/PAI chain)',
      },
    };
  }

  async verify(identity: MatterIdentityRow): Promise<MatterVerifyOutcome> {
    const hasBinding = Boolean(
      identity.hardwareBinding.macAddress || identity.hardwareBinding.efuseId,
    );
    const hasRef = Boolean(identity.credentialReference);
    return {
      status: hasBinding && hasRef ? 'structural_only' : 'failed',
      chainVerified: false,
      steps: [
        { step: 'reference_present', ok: hasRef },
        { step: 'hardware_binding_present', ok: hasBinding },
        {
          step: 'paa_pai_chain_check',
          ok: true,
          detail: 'Development attestation — structural verification only (chainVerified=false)',
        },
      ],
    };
  }
}

class ProductionMatterCredentialProvider implements MatterCredentialProvider {
  public readonly id = 'production' as const;

  async issue(): Promise<MatterIssueOutcome> {
    throw new ApiException(
      HttpStatus.SERVICE_UNAVAILABLE,
      'PRODUCTION_PROVIDER_UNAVAILABLE',
      'Production Matter PKI/HSM credential provider is not configured; refusing to fall back to development or mock',
    );
  }

  async verify(): Promise<MatterVerifyOutcome> {
    throw new ApiException(
      HttpStatus.SERVICE_UNAVAILABLE,
      'PRODUCTION_PROVIDER_UNAVAILABLE',
      'Production Matter PKI/HSM verification is not configured',
    );
  }
}

const PROVIDERS: Record<CredentialProfile, MatterCredentialProvider> = {
  mock: new MockMatterCredentialProvider(),
  development: new DevelopmentMatterCredentialProvider(),
  production: new ProductionMatterCredentialProvider(),
};

export function getMatterCredentialProvider(id: CredentialProfile): MatterCredentialProvider {
  return PROVIDERS[id];
}
