import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AgentApiClient } from './apiClient.js';
import { loadAgentConfig } from './config.js';
import type { ExecFileFn } from './exec/safeExec.js';
import { probeToolchain } from './toolchain/probe.js';

export interface PreflightCheckItem {
  name: string;
  ok: boolean;
  detail: string;
}

export interface PreflightResult {
  ok: boolean;
  checks: PreflightCheckItem[];
}

export async function runPreflight(
  env: Record<string, string | undefined> = process.env,
  execFile?: ExecFileFn,
): Promise<PreflightResult> {
  const checks: PreflightCheckItem[] = [];

  // 1. Config validation
  let config;
  try {
    config = loadAgentConfig(env);
    checks.push({
      name: 'config',
      ok: true,
      detail: `agentId=${config.agentId}, provider=${config.provider}, apiUrl=${config.apiUrl}`,
    });
  } catch (err) {
    checks.push({
      name: 'config',
      ok: false,
      detail: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, checks };
  }

  // 2. Partition alignment check (4096-byte sector aligned)
  const parsedAddr = Number.parseInt(config.mfgPartitionAddress, 16);
  const addrAligned = Number.isFinite(parsedAddr) && parsedAddr > 0 && parsedAddr % 4096 === 0;
  const sizeAligned = config.mfgPartitionSizeBytes % 4096 === 0;
  checks.push({
    name: 'partition_alignment',
    ok: addrAligned && sizeAligned,
    detail: `address=${config.mfgPartitionAddress} (aligned=${addrAligned}), size=${config.mfgPartitionSizeBytes}B (aligned=${sizeAligned})`,
  });

  // 3. Artifact directory 0o700 check
  const artifactRoot = path.join(os.homedir(), '.aura-manufacturing-agent', 'artifacts');
  try {
    fs.mkdirSync(artifactRoot, { recursive: true, mode: 0o700 });
    fs.accessSync(artifactRoot, fs.constants.R_OK | fs.constants.W_OK);
    checks.push({ name: 'artifact_dir', ok: true, detail: `Writable (${artifactRoot})` });
  } catch (err) {
    checks.push({
      name: 'artifact_dir',
      ok: false,
      detail: err instanceof Error ? err.message : 'Artifact dir not writable',
    });
  }

  // 4. API health & 5. Live bearer token auth
  const client = new AgentApiClient(config.apiUrl, config.agentToken, { maxRetries: 1 });
  try {
    const healthy = await client.checkHealth();
    checks.push({
      name: 'api_health',
      ok: healthy,
      detail: healthy ? `Control plane reachable at ${config.apiUrl}` : `Health check failed`,
    });
  } catch (err) {
    checks.push({
      name: 'api_health',
      ok: false,
      detail: err instanceof Error ? err.message : 'Unable to reach control plane',
    });
  }

  try {
    const authOk = await client.verifyToken();
    checks.push({
      name: 'agent_token_auth',
      ok: authOk,
      detail: authOk ? 'Bearer token accepted by control plane' : 'Bearer token rejected (401)',
    });
  } catch (err) {
    checks.push({
      name: 'agent_token_auth',
      ok: false,
      detail: err instanceof Error ? err.message : 'Token auth probe failed',
    });
  }

  // 6. Toolchain & 7. Serial port
  if (config.provider === 'mock') {
    checks.push({
      name: 'toolchain',
      ok: true,
      detail: 'Mock provider does not require local hardware tools',
    });
  } else {
    const probe = await probeToolchain(execFile);
    const ok = config.provider === 'esptool' ? probe.esptool.supported : probe.supported;
    checks.push({
      name: 'toolchain',
      ok,
      detail: `esptool=${probe.esptool.version ?? 'missing'} (${probe.esptool.supported}), esp-matter-mfg-tool=${probe.espMatterMfgTool.version ?? 'missing'} (${probe.espMatterMfgTool.supported})`,
    });

    let portOk = false;
    if (config.serialPort && fs.existsSync(config.serialPort)) {
      try {
        fs.accessSync(config.serialPort, fs.constants.R_OK | fs.constants.W_OK);
        portOk = true;
      } catch {
        portOk = false;
      }
    }
    checks.push({
      name: 'serial_port',
      ok: portOk,
      detail: config.serialPort
        ? portOk
          ? `Serial port accessible (${config.serialPort})`
          : `Configured serial port missing or inaccessible (${config.serialPort})`
        : 'AURA_AGENT_SERIAL_PORT not configured',
    });
  }

  return {
    ok: checks.every((c) => c.ok),
    checks,
  };
}
