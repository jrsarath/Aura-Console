import { createHash } from 'node:crypto';
import type { AgentReportableErrorCode } from '@aura/contracts';
import {
  ProviderFailureError,
  type ProviderExecutionContext,
  type ProviderSuccessResult,
  type ProvisioningProvider,
} from './types.js';

function deterministicMockMac(seed: string): string {
  const digest = createHash('sha256').update(`mock-mac:${seed}`).digest();
  // Set locally-administered unicast bit (0x02) and clear multicast bit (0x01)
  const b0 = ((digest[0]! | 0x02) & 0xfe).toString(16).padStart(2, '0');
  const rest = Array.from(digest.subarray(1, 6)).map((b) => b.toString(16).padStart(2, '0'));
  return [b0, ...rest].join(':').toUpperCase();
}

function deterministicMockEfuse(seed: string): string {
  return createHash('sha256').update(`mock-efuse:${seed}`).digest('hex').slice(0, 16).toUpperCase();
}

export class MockProvisioningProvider implements ProvisioningProvider {
  public readonly id = 'mock' as const;
  public readonly connectionType = 'mock';

  async run(ctx: ProviderExecutionContext): Promise<ProviderSuccessResult> {
    const failCode = ctx.env.AURA_MOCK_FAIL?.trim();
    if (failCode) {
      throw new ProviderFailureError(
        failCode as AgentReportableErrorCode,
        `Mock provider simulated failure (${failCode})`,
        {
          diagnostics: `Triggered by AURA_MOCK_FAIL=${failCode}`,
          manufacturing: {
            credentialProfile: 'mock',
            custody: 'none',
            verification: {
              status: 'not_verified',
              method: 'mock_simulated_failure',
              detail: `Simulated failure ${failCode}`,
              steps: [{ step: 'mock_simulation', ok: false, detail: failCode }],
            },
            target: {
              agentId: ctx.config.agentId,
              targetId: ctx.targetId,
              connectionType: 'mock',
              connectionLabel: ctx.connectionLabel,
            },
            artifacts: [],
          },
        },
      );
    }

    const macAddress =
      ctx.env.AURA_MOCK_MAC?.trim().toUpperCase() ||
      ctx.specification.expectedIdentity.macAddress ||
      deterministicMockMac(ctx.specification.publicDeviceId);

    const efuseId =
      ctx.env.AURA_MOCK_EFUSE?.trim().toUpperCase() ||
      ctx.specification.expectedIdentity.efuseId ||
      deterministicMockEfuse(ctx.specification.publicDeviceId);

    return {
      provider: 'mock',
      hardwareIdentity: { macAddress, efuseId },
      manufacturing: {
        credentialProfile: 'mock',
        toolVersion: 'mock-1.0.0',
        vendorId: ctx.specification.product.matterVendorId,
        credentialReference: `mock-cred-${ctx.specification.publicDeviceId}`,
        commissioningDataReference: `mock-comm-${ctx.specification.publicDeviceId}`,
        attestation: { kind: 'none', reference: `mock-att-${ctx.specification.publicDeviceId}` },
        custody: 'none',
        verification: {
          status: 'not_verified',
          method: 'mock_simulation',
          detail: 'Simulated provisioning run without attached hardware',
          steps: [
            { step: 'mock_identity_generate', ok: true, detail: `MAC=${macAddress}` },
            { step: 'mock_complete', ok: true, detail: 'Mock run recorded as mock_only' },
          ],
        },
        toolchain: { provider: 'mock', version: '1.0.0' },
        target: {
          agentId: ctx.config.agentId,
          targetId: ctx.targetId,
          connectionType: 'mock',
          connectionLabel: ctx.connectionLabel,
        },
        artifacts: [],
        preWriteIdentity: { macAddress, efuseId },
        postWriteIdentity: { macAddress, efuseId },
      },
      summary: {
        simulated: true,
        publicDeviceId: ctx.specification.publicDeviceId,
      },
    };
  }
}
