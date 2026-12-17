import fs from 'node:fs';
import { AgentApiClient } from './api-client.js';
import { loadAgentConfig } from './config.js';
import type { ExecFileFn } from './exec/safe-exec.js';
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

  try {
    const client = new AgentApiClient(config.apiUrl, config.agentToken);
    const healthy = await client.checkHealth();
    checks.push({
      name: 'api_health',
      ok: healthy,
      detail: healthy ? `Control plane reachable at ${config.apiUrl}` : `Health check failed at ${config.apiUrl}`,
    });
  } catch (err) {
    checks.push({
      name: 'api_health',
      ok: false,
      detail: err instanceof Error ? err.message : 'Unable to reach control plane',
    });
  }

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

    const portOk = Boolean(config.serialPort && fs.existsSync(config.serialPort));
    checks.push({
      name: 'serial_port',
      ok: portOk,
      detail: config.serialPort
        ? portOk
          ? `Serial port present (${config.serialPort})`
          : `Configured serial port not found (${config.serialPort})`
        : 'AURA_AGENT_SERIAL_PORT not configured',
    });
  }

  return {
    ok: checks.every((c) => c.ok),
    checks,
  };
}
