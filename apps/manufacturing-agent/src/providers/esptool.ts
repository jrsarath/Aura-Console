import { SafeExecError, type ExecFileFn } from '../exec/safe-exec.js';
import {
  ProviderFailureError,
  type ProviderExecutionContext,
  type ProviderSuccessResult,
  type ProvisioningProvider,
} from './types.js';

const MAC_OUTPUT_PATTERN = /MAC:\s*([0-9a-f]{2}(?::[0-9a-f]{2}){5})/i;

export async function readEspIdentity(
  execFile: ExecFileFn,
  port: string | undefined,
  timeoutMs: number,
): Promise<{ macAddress: string; efuseId: string | null }> {
  const args: string[] = [];
  if (port) {
    args.push('--port', port);
  }
  args.push('read_mac');

  try {
    const { stdout, stderr } = await execFile('esptool.py', args, { timeoutMs });
    const combined = `${stdout}\n${stderr}`;
    const match = combined.match(MAC_OUTPUT_PATTERN);
    if (!match) {
      throw new ProviderFailureError(
        'IDENTITY_READ_FAILED',
        'Could not parse MAC address from esptool read_mac output',
        { diagnostics: combined },
      );
    }
    const macAddress = match[1]!.toUpperCase();
    return { macAddress, efuseId: null };
  } catch (err) {
    if (err instanceof ProviderFailureError) throw err;
    if (err instanceof SafeExecError) {
      throw new ProviderFailureError(err.code, err.message, { diagnostics: err.diagnostics });
    }
    throw new ProviderFailureError(
      'IDENTITY_READ_FAILED',
      err instanceof Error ? err.message : 'Failed to read hardware identity',
    );
  }
}

export class EsptoolProvisioningProvider implements ProvisioningProvider {
  public readonly id = 'esptool' as const;
  public readonly connectionType = 'usb-serial';

  async run(ctx: ProviderExecutionContext): Promise<ProviderSuccessResult> {
    if (!ctx.config.serialPort) {
      throw new ProviderFailureError(
        'TARGET_NOT_CONNECTED',
        'AURA_AGENT_SERIAL_PORT is required for esptool provider',
      );
    }

    const identity = await readEspIdentity(
      ctx.execFile,
      ctx.config.serialPort,
      ctx.config.toolTimeoutMs,
    );

    if (
      ctx.specification.expectedIdentity.macAddress &&
      ctx.specification.expectedIdentity.macAddress.toUpperCase() !== identity.macAddress
    ) {
      throw new ProviderFailureError(
        'IDENTITY_MISMATCH',
        `Board MAC ${identity.macAddress} does not match expected ${ctx.specification.expectedIdentity.macAddress}`,
      );
    }

    return {
      provider: 'esptool',
      hardwareIdentity: identity,
      manufacturing: {
        credentialProfile: 'development',
        custody: 'none',
        verification: {
          status: 'identity_confirmed',
          method: 'esptool_read_mac',
          detail: `Confirmed MAC ${identity.macAddress} over ${ctx.connectionLabel}`,
          steps: [{ step: 'read_mac', ok: true, detail: identity.macAddress }],
        },
        toolchain: { esptool: 'esptool.py' },
        target: {
          agentId: ctx.config.agentId,
          targetId: ctx.targetId,
          connectionType: this.connectionType,
          connectionLabel: ctx.connectionLabel,
        },
        artifacts: [],
        preWriteIdentity: identity,
        postWriteIdentity: identity,
      },
      summary: {
        macAddress: identity.macAddress,
      },
    };
  }
}
