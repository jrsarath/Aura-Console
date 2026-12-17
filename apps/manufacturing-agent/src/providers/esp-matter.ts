import { randomInt } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ManufacturingVerificationStepDto } from '@aura/contracts';
import { SafeExecError } from '../exec/safe-exec.js';
import { computeFileSha256 } from '../storage/job-dir.js';
import { readEspIdentity } from './esptool.js';
import {
  ProviderFailureError,
  type ProviderExecutionContext,
  type ProviderSuccessResult,
  type ProvisioningProvider,
} from './types.js';

const INVALID_MATTER_PASSCODES = new Set([
  0, 11111111, 22222222, 33333333, 44444444, 55555555, 66666666, 77777777, 88888888, 99999999,
  12345678, 87654321,
]);

function generateLocalMatterDiscriminator(): number {
  return randomInt(0, 4096);
}

function generateLocalMatterPasscode(): number {
  while (true) {
    const candidate = randomInt(1, 99_999_999);
    if (!INVALID_MATTER_PASSCODES.has(candidate)) {
      return candidate;
    }
  }
}

/**
 * 7-Step ESP-Matter Manufacturing Provider (Spec §7.2):
 * - Eagerly refuses `production` credentialProfile (never falls back to development/mock).
 * - Keeps discriminator, passcode, and local commissioning artifacts strictly in 0o700 bench jobDir.
 * - Clean-room fix #3: records actual Step 1 `before` identity in `preWriteIdentity` and Step 7 `after` in `postWriteIdentity`.
 */
export class EspMatterProvisioningProvider implements ProvisioningProvider {
  public readonly id = 'esp-matter' as const;
  public readonly connectionType = 'usb-serial';

  async run(ctx: ProviderExecutionContext): Promise<ProviderSuccessResult> {
    const credentialProfile = ctx.specification.profile.espMatter?.credentialProfile ?? 'development';
    if (credentialProfile === 'production') {
      throw new ProviderFailureError(
        'CONFIGURATION_INVALID',
        'Production Matter attestation PKI is not configured on this bench; refusing to fall back to development or mock',
      );
    }

    if (!ctx.config.serialPort) {
      throw new ProviderFailureError(
        'TARGET_NOT_CONNECTED',
        'AURA_AGENT_SERIAL_PORT is required for esp-matter provider',
      );
    }

    const steps: ManufacturingVerificationStepDto[] = [];
    const targetInfo = {
      agentId: ctx.config.agentId,
      targetId: ctx.targetId,
      connectionType: this.connectionType,
      connectionLabel: ctx.connectionLabel,
    };

    // Step 1: Read pre-write identity from attached board
    const beforeIdentity = await readEspIdentity(
      ctx.execFile,
      ctx.config.serialPort,
      ctx.config.toolTimeoutMs,
    );
    steps.push({ step: 'pre_write_identity', ok: true, detail: beforeIdentity.macAddress });

    if (
      ctx.specification.expectedIdentity.macAddress &&
      ctx.specification.expectedIdentity.macAddress.toUpperCase() !== beforeIdentity.macAddress
    ) {
      throw new ProviderFailureError(
        'IDENTITY_MISMATCH',
        `Board MAC ${beforeIdentity.macAddress} does not match expected ${ctx.specification.expectedIdentity.macAddress}`,
        {
          manufacturing: {
            credentialProfile,
            custody: 'agent-local',
            target: targetInfo,
            preWriteIdentity: beforeIdentity,
          },
        },
      );
    }

    // Step 2: Generate local CSPRNG Matter discriminator & passcode (NEVER transmitted to API)
    const localDiscriminator = generateLocalMatterDiscriminator();
    const localPasscode = generateLocalMatterPasscode();
    const vendorId = ctx.specification.product.matterVendorId ?? 0xfff1;
    const productId =
      typeof ctx.specification.profile.matter?.productId === 'number'
        ? ctx.specification.profile.matter.productId
        : 0x8000;
    const deviceType =
      typeof ctx.specification.profile.matter?.deviceType === 'number'
        ? ctx.specification.profile.matter.deviceType
        : null;
    const partitionLabel =
      ctx.specification.profile.espMatter?.manufacturingPartitionLabel ?? 'fctry';

    // Step 3: Invoke esp-matter-mfg-tool into 0o700 jobDir
    const mfgBinFileName = `${ctx.specification.publicDeviceId}-mfg.bin`;
    const mfgBinPath = path.join(ctx.jobDir, mfgBinFileName);
    const readbackBinPath = path.join(ctx.jobDir, `${ctx.specification.publicDeviceId}-readback.bin`);

    try {
      await ctx.execFile(
        'esp-matter-mfg-tool',
        [
          '-v',
          String(vendorId),
          '-p',
          String(productId),
          '--discriminator',
          String(localDiscriminator),
          '--passcode',
          String(localPasscode),
          '--outdir',
          ctx.jobDir,
          '--outfile',
          mfgBinPath,
          ...(ctx.specification.serialNumber ? ['--serial-num', ctx.specification.serialNumber] : []),
        ],
        { timeoutMs: ctx.config.toolTimeoutMs, cwd: ctx.jobDir },
      );
      steps.push({ step: 'generate_manufacturing_partition', ok: true });
    } catch (err) {
      const code = err instanceof SafeExecError ? err.code : 'PROVISIONING_TOOL_FAILED';
      const diagnostics = err instanceof SafeExecError ? err.diagnostics : undefined;
      throw new ProviderFailureError(code, 'esp-matter-mfg-tool failed to generate partition', {
        diagnostics,
        manufacturing: {
          credentialProfile,
          custody: 'agent-local',
          target: targetInfo,
          preWriteIdentity: beforeIdentity,
        },
      });
    }

    // Step 4: Verify generated artifact exists and compute streaming SHA-256
    if (!fs.existsSync(mfgBinPath)) {
      throw new ProviderFailureError(
        'ARTIFACT_MISSING',
        'Generated manufacturing partition binary was not found on bench disk',
        {
          manufacturing: {
            credentialProfile,
            custody: 'agent-local',
            target: targetInfo,
            preWriteIdentity: beforeIdentity,
          },
        },
      );
    }
    const generatedHash = await computeFileSha256(mfgBinPath);
    steps.push({ step: 'hash_generated_partition', ok: true, detail: generatedHash.sha256.slice(0, 12) });

    // Step 5: Flash manufacturing partition via esptool write_flash
    try {
      await ctx.execFile(
        'esptool.py',
        [
          '--port',
          ctx.config.serialPort,
          'write_flash',
          ctx.config.mfgPartitionAddress,
          mfgBinPath,
        ],
        { timeoutMs: ctx.config.toolTimeoutMs, cwd: ctx.jobDir },
      );
      steps.push({ step: 'flash_manufacturing_partition', ok: true, detail: ctx.config.mfgPartitionAddress });
    } catch (err) {
      const code = err instanceof SafeExecError ? err.code : 'PROVISIONING_TOOL_FAILED';
      const diagnostics = err instanceof SafeExecError ? err.diagnostics : undefined;
      throw new ProviderFailureError(code, 'esptool write_flash failed for manufacturing partition', {
        diagnostics,
        manufacturing: {
          credentialProfile,
          custody: 'agent-local',
          target: targetInfo,
          preWriteIdentity: beforeIdentity,
        },
      });
    }

    // Step 6: Read back flashed partition and compare SHA-256 byte-for-byte
    try {
      await ctx.execFile(
        'esptool.py',
        [
          '--port',
          ctx.config.serialPort,
          'read_flash',
          ctx.config.mfgPartitionAddress,
          String(generatedHash.sizeBytes),
          readbackBinPath,
        ],
        { timeoutMs: ctx.config.toolTimeoutMs, cwd: ctx.jobDir },
      );
    } catch (err) {
      const diagnostics = err instanceof SafeExecError ? err.diagnostics : undefined;
      throw new ProviderFailureError('READBACK_FAILED', 'esptool read_flash failed during verification', {
        diagnostics,
        manufacturing: {
          credentialProfile,
          custody: 'agent-local',
          target: targetInfo,
          preWriteIdentity: beforeIdentity,
        },
      });
    }

    if (!fs.existsSync(readbackBinPath)) {
      throw new ProviderFailureError('READBACK_FAILED', 'Read-back binary file was not created');
    }
    const readbackHash = await computeFileSha256(readbackBinPath);
    if (readbackHash.sha256 !== generatedHash.sha256) {
      throw new ProviderFailureError(
        'MANUFACTURING_DATA_MISMATCH',
        'Read-back manufacturing partition SHA-256 does not match generated binary',
        {
          manufacturing: {
            credentialProfile,
            custody: 'agent-local',
            target: targetInfo,
            preWriteIdentity: beforeIdentity,
          },
        },
      );
    }
    steps.push({ step: 'readback_verify_sha256', ok: true, detail: readbackHash.sha256.slice(0, 12) });

    // Step 7: Re-read post-write identity and confirm consistency
    const afterIdentity = await readEspIdentity(
      ctx.execFile,
      ctx.config.serialPort,
      ctx.config.toolTimeoutMs,
    );
    if (afterIdentity.macAddress !== beforeIdentity.macAddress) {
      throw new ProviderFailureError(
        'IDENTITY_MISMATCH',
        `Post-write MAC ${afterIdentity.macAddress} changed from pre-write MAC ${beforeIdentity.macAddress}`,
        {
          manufacturing: {
            credentialProfile,
            custody: 'agent-local',
            target: targetInfo,
            preWriteIdentity: beforeIdentity,
            postWriteIdentity: afterIdentity,
          },
        },
      );
    }
    steps.push({ step: 'post_write_identity', ok: true, detail: afterIdentity.macAddress });

    const opaqueBase = `mfg-${ctx.specification.publicDeviceId}`;
    return {
      provider: 'esp-matter',
      hardwareIdentity: afterIdentity,
      manufacturing: {
        credentialProfile,
        vendorId,
        productId,
        deviceType,
        manufacturingPartitionLabel: partitionLabel,
        credentialReference: `${opaqueBase}-cred`,
        commissioningDataReference: `${opaqueBase}-comm`,
        artifactReference: `${opaqueBase}-bin`,
        attestation: {
          kind: credentialProfile === 'development' ? 'development' : 'none',
          reference: `${opaqueBase}-att`,
        },
        custody: 'agent-local',
        verification: {
          status: 'manufacturing_data_verified',
          method: 'esp_matter_flash_readback_sha256',
          detail: `Partition ${partitionLabel} verified byte-for-byte (${generatedHash.sizeBytes} bytes)`,
          steps,
        },
        toolchain: {
          esptool: 'esptool.py',
          espMatterMfgTool: 'esp-matter-mfg-tool',
        },
        target: targetInfo,
        artifacts: [
          {
            type: 'manufacturing_partition',
            reference: `${opaqueBase}-bin`,
            sizeBytes: generatedHash.sizeBytes,
            sha256: generatedHash.sha256,
          },
        ],
        preWriteIdentity: beforeIdentity,
        postWriteIdentity: afterIdentity,
      },
      summary: {
        partitionLabel,
        partitionSizeBytes: generatedHash.sizeBytes,
        verified: true,
      },
    };
  }
}
