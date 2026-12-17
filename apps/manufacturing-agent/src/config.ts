import {
  AGENT_ID_PATTERN,
  AGENT_PROVIDERS,
  type AgentProvider,
} from '@aura/contracts';

export interface AgentConfig {
  apiUrl: string;
  agentId: string;
  agentToken: string;
  provider: AgentProvider;
  pollIntervalMs: number;
  toolTimeoutMs: number;
  mfgPartitionAddress: string;
  mfgPartitionSizeBytes: number;
  artifactRetentionDays: number;
  serialPort?: string;
}

const MAX_TOOL_TIMEOUT_MS = 900_000;
const MAX_POLL_INTERVAL_MS = 300_000;

function parseBoundedInt(
  raw: string | undefined,
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new Error(`CONFIGURATION_INVALID: ${name} must be an integer between ${min} and ${max}`);
  }
  return parsed;
}

export function loadAgentConfig(env: Record<string, string | undefined> = process.env): AgentConfig {
  const apiUrl = env.AURA_API_URL?.trim();
  if (!apiUrl) {
    throw new Error('CONFIGURATION_INVALID: AURA_API_URL is required');
  }

  const agentId = env.AURA_AGENT_ID?.trim();
  if (!agentId || !AGENT_ID_PATTERN.test(agentId)) {
    throw new Error('CONFIGURATION_INVALID: AURA_AGENT_ID must match ^[a-z0-9][a-z0-9._-]{1,63}$');
  }

  const agentToken = env.AURA_AGENT_TOKEN?.trim();
  if (!agentToken) {
    throw new Error('CONFIGURATION_INVALID: AURA_AGENT_TOKEN is required');
  }

  const provider = env.AURA_AGENT_PROVIDER?.trim() as AgentProvider | undefined;
  if (!provider || !(AGENT_PROVIDERS as readonly string[]).includes(provider)) {
    throw new Error(
      `CONFIGURATION_INVALID: AURA_AGENT_PROVIDER is required and must be one of ${AGENT_PROVIDERS.join(', ')}`,
    );
  }

  return {
    apiUrl: apiUrl.replace(/\/+$/, ''),
    agentId,
    agentToken,
    provider,
    pollIntervalMs: parseBoundedInt(
      env.AURA_AGENT_POLL_INTERVAL_MS,
      'AURA_AGENT_POLL_INTERVAL_MS',
      5_000,
      250,
      MAX_POLL_INTERVAL_MS,
    ),
    toolTimeoutMs: parseBoundedInt(
      env.AURA_AGENT_TOOL_TIMEOUT_MS,
      'AURA_AGENT_TOOL_TIMEOUT_MS',
      120_000,
      1_000,
      MAX_TOOL_TIMEOUT_MS,
    ),
    mfgPartitionAddress: env.AURA_AGENT_MFG_PARTITION_ADDRESS?.trim() || '0x10000',
    mfgPartitionSizeBytes: parseBoundedInt(
      env.AURA_AGENT_MFG_PARTITION_SIZE_BYTES,
      'AURA_AGENT_MFG_PARTITION_SIZE_BYTES',
      24_576,
      4_096,
      1_048_576,
    ),
    artifactRetentionDays: parseBoundedInt(
      env.MANUFACTURING_ARTIFACT_RETENTION_DAYS,
      'MANUFACTURING_ARTIFACT_RETENTION_DAYS',
      90,
      0,
      3_650,
    ),
    serialPort: env.AURA_AGENT_SERIAL_PORT?.trim() || undefined,
  };
}
