import path from 'node:path';
import { defaultExecFile, type ExecFileFn } from '../exec/safe-exec.js';

export interface ToolProbeInfo {
  executable: string;
  available: boolean;
  version: string | null;
  supported: boolean;
  detail?: string;
}

export interface ToolchainProbeResult {
  supported: boolean;
  esptool: ToolProbeInfo;
  espMatterMfgTool: ToolProbeInfo;
}

const ESPTOOL_VERSION_PATTERN = /v?(\d+)\.(\d+)(?:\.(\d+))?/i;
const MFG_TOOL_VERSION_PATTERN = /(\d+)\.(\d+)(?:\.(\d+))?/;

function parseMajor(version: string | null): number | null {
  if (!version) return null;
  const match = version.match(/^(\d+)/);
  return match ? Number.parseInt(match[1]!, 10) : null;
}

async function probeSingleTool(
  execFile: ExecFileFn,
  candidates: readonly string[],
  args: readonly string[],
  versionPattern: RegExp,
  supportedMajors: readonly number[],
): Promise<ToolProbeInfo> {
  for (const bin of candidates) {
    try {
      const { stdout, stderr } = await execFile(bin, args, { timeoutMs: 10_000 });
      const combined = `${stdout}\n${stderr}`;
      const match = combined.match(versionPattern);
      const version = match ? match[0].replace(/^v/i, '') : null;
      const major = parseMajor(version);
      const supported = major !== null && supportedMajors.includes(major);
      return {
        executable: path.basename(bin),
        available: true,
        version,
        supported,
        ...(supported
          ? {}
          : { detail: `Unsupported major version (${version ?? 'unknown'}); expected ${supportedMajors.join('/')}.x` }),
      };
    } catch {
      // Try next candidate
    }
  }

  return {
    executable: path.basename(candidates[0]!),
    available: false,
    version: null,
    supported: false,
    detail: 'Executable not found on PATH',
  };
}

/**
 * Probes local hardware toolchain without touching any attached board.
 * Returns basename-only executable names (never host filesystem paths).
 */
export async function probeToolchain(execFile: ExecFileFn = defaultExecFile): Promise<ToolchainProbeResult> {
  const esptool = await probeSingleTool(
    execFile,
    ['esptool.py', 'esptool'],
    ['version'],
    ESPTOOL_VERSION_PATTERN,
    [3, 4, 5],
  );
  const espMatterMfgTool = await probeSingleTool(
    execFile,
    ['esp-matter-mfg-tool'],
    ['--version'],
    MFG_TOOL_VERSION_PATTERN,
    [1, 2],
  );

  return {
    supported: esptool.supported && espMatterMfgTool.supported,
    esptool,
    espMatterMfgTool,
  };
}
