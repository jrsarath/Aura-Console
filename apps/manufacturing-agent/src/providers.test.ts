import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ProvisioningSpecificationDto } from '@aura/contracts';
import { describe, expect, it } from 'vitest';
import type { AgentConfig } from './config.js';
import type { ExecFileFn } from './exec/safe-exec.js';
import { EspMatterProvisioningProvider } from './providers/esp-matter.js';
import { MockProvisioningProvider } from './providers/mock.js';
import { ProviderFailureError } from './providers/types.js';
import { probeToolchain } from './toolchain/probe.js';

function makeSpec(overrides: Partial<ProvisioningSpecificationDto> = {}): ProvisioningSpecificationDto {
  return {
    jobId: 'job-test-1',
    deviceId: 'dev-test-1',
    publicDeviceId: 'SEN-000001',
    serialNumber: 'SN-2026-0001',
    product: {
      code: 'SEN',
      name: 'Aura Sensor',
      matterVendorId: 0xfff1,
    },
    hardwareRevision: {
      code: 'REV-A',
      chip: 'esp32c6',
      flashSize: 4 * 1024 * 1024,
      partitionScheme: 'matter_default',
    },
    profile: {
      id: 'prof-1',
      name: 'Default ESP-Matter',
      provisioningProvider: 'esp-matter',
      matter: { productId: 0x8001, deviceType: 0x0100 },
      tooling: null,
      commissioning: null,
      espMatter: {
        credentialProfile: 'development',
        manufacturingPartitionLabel: 'fctry',
      },
    },
    firmware: null,
    expectedIdentity: {
      macAddress: null,
      efuseId: null,
    },
    ...overrides,
  };
}

function makeConfig(overrides: Partial<AgentConfig> = {}): AgentConfig {
  return {
    apiUrl: 'http://localhost:3010',
    agentId: 'bench-01',
    agentToken: 'secret-token',
    provider: 'esp-matter',
    pollIntervalMs: 1000,
    toolTimeoutMs: 30_000,
    mfgPartitionAddress: '0x10000',
    mfgPartitionSizeBytes: 24_576,
    artifactRetentionDays: 90,
    serialPort: '/dev/cu.usbserial-test',
    ...overrides,
  };
}

describe('@aura/manufacturing-agent providers & toolchain', () => {
  it('mock provider produces deterministic MAC/eFuse and supports AURA_MOCK_FAIL', async () => {
    const provider = new MockProvisioningProvider();
    const spec = makeSpec();
    const res = await provider.run({
      config: makeConfig({ provider: 'mock' }),
      specification: spec,
      jobDir: os.tmpdir(),
      targetId: '0123456789abcdef',
      connectionLabel: 'mock-target',
      execFile: async () => ({ stdout: '', stderr: '' }),
      env: {},
    });
    expect(res.hardwareIdentity.macAddress).toMatch(/^[0-9A-F]{2}(:[0-9A-F]{2}){5}$/);
    expect(res.manufacturing.credentialProfile).toBe('mock');
    expect(res.manufacturing.target.connectionType).toBe('mock');

    await expect(
      provider.run({
        config: makeConfig({ provider: 'mock' }),
        specification: spec,
        jobDir: os.tmpdir(),
        targetId: '0123456789abcdef',
        connectionLabel: 'mock-target',
        execFile: async () => ({ stdout: '', stderr: '' }),
        env: { AURA_MOCK_FAIL: 'TARGET_NOT_CONNECTED' },
      }),
    ).rejects.toMatchObject({ errorCode: 'TARGET_NOT_CONNECTED' });
  });

  it('esp-matter provider runs full 7-step flow, verifies read-back SHA-256, and never leaks secrets', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aura-agent-test-'));
    try {
      const generatedBytes = Buffer.from('AURA-MATTER-MFG-PARTITION-BYTES-V1');
      let capturedPasscodeArg = '';
      let capturedDiscriminatorArg = '';

      const fakeExec: ExecFileFn = async (file, args) => {
        if (file === 'esptool.py' && args.includes('read_mac')) {
          return { stdout: 'MAC: aa:bb:cc:dd:ee:01\n', stderr: '' };
        }
        if (file === 'esp-matter-mfg-tool') {
          const outIdx = args.indexOf('--outfile');
          const outPath = args[outIdx + 1]!;
          capturedPasscodeArg = args[args.indexOf('--passcode') + 1]!;
          capturedDiscriminatorArg = args[args.indexOf('--discriminator') + 1]!;
          fs.writeFileSync(outPath, generatedBytes);
          return { stdout: 'Generated manufacturing binary', stderr: '' };
        }
        if (file === 'esptool.py' && args.includes('write_flash')) {
          return { stdout: 'Hash of data verified.', stderr: '' };
        }
        if (file === 'esptool.py' && args.includes('read_flash')) {
          const readbackPath = args[args.length - 1]!;
          fs.writeFileSync(readbackPath, generatedBytes);
          return { stdout: 'Read flash complete', stderr: '' };
        }
        throw new Error(`Unexpected execFile: ${file} ${args.join(' ')}`);
      };

      const provider = new EspMatterProvisioningProvider();
      const result = await provider.run({
        config: makeConfig(),
        specification: makeSpec(),
        jobDir: tmpDir,
        targetId: '0123456789abcdef',
        connectionLabel: 'cu.usbserial-test',
        execFile: fakeExec,
        env: {},
      });

      expect(result.hardwareIdentity.macAddress).toBe('AA:BB:CC:DD:EE:01');
      expect(result.manufacturing.preWriteIdentity?.macAddress).toBe('AA:BB:CC:DD:EE:01');
      expect(result.manufacturing.postWriteIdentity?.macAddress).toBe('AA:BB:CC:DD:EE:01');
      expect(result.manufacturing.verification.status).toBe('manufacturing_data_verified');
      expect(result.manufacturing.artifacts).toHaveLength(1);
      expect(result.manufacturing.artifacts[0]!.sha256).toMatch(/^[a-f0-9]{64}$/);

      // Non-exfiltration guarantee: passcode & discriminator NEVER appear in payload sent to API
      const serialized = JSON.stringify(result);
      expect(serialized).not.toContain(capturedPasscodeArg);
      expect(serialized).not.toContain('passcode');
      expect(serialized).not.toContain('discriminator');
      expect(capturedDiscriminatorArg).toMatch(/^\d+$/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('esp-matter provider eagerly refuses production credentialProfile without fallback', async () => {
    const provider = new EspMatterProvisioningProvider();
    const spec = makeSpec({
      profile: {
        id: 'prof-prod',
        name: 'Production Profile',
        provisioningProvider: 'esp-matter',
        matter: null,
        tooling: null,
        commissioning: null,
        espMatter: { credentialProfile: 'production' },
      },
    });

    await expect(
      provider.run({
        config: makeConfig(),
        specification: spec,
        jobDir: os.tmpdir(),
        targetId: '0123456789abcdef',
        connectionLabel: 'cu.usbserial-test',
        execFile: async () => {
          throw new Error('Should not execute any tool for production profile');
        },
        env: {},
      }),
    ).rejects.toMatchObject({ errorCode: 'CONFIGURATION_INVALID' });
  });

  it('esp-matter provider fails with MANUFACTURING_DATA_MISMATCH on read-back corruption', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aura-agent-corrupt-'));
    try {
      const fakeExec: ExecFileFn = async (file, args) => {
        if (file === 'esptool.py' && args.includes('read_mac')) {
          return { stdout: 'MAC: aa:bb:cc:dd:ee:02\n', stderr: '' };
        }
        if (file === 'esp-matter-mfg-tool') {
          fs.writeFileSync(args[args.indexOf('--outfile') + 1]!, Buffer.from('GOOD-BYTES'));
          return { stdout: '', stderr: '' };
        }
        if (file === 'esptool.py' && args.includes('write_flash')) {
          return { stdout: '', stderr: '' };
        }
        if (file === 'esptool.py' && args.includes('read_flash')) {
          fs.writeFileSync(args[args.length - 1]!, Buffer.from('CORRUPT-BYTES'));
          return { stdout: '', stderr: '' };
        }
        throw new Error(`Unexpected: ${file}`);
      };

      const provider = new EspMatterProvisioningProvider();
      await expect(
        provider.run({
          config: makeConfig(),
          specification: makeSpec(),
          jobDir: tmpDir,
          targetId: '0123456789abcdef',
          connectionLabel: 'cu.usbserial-test',
          execFile: fakeExec,
          env: {},
        }),
      ).rejects.toSatisfy(
        (err: unknown) =>
          err instanceof ProviderFailureError && err.errorCode === 'MANUFACTURING_DATA_MISMATCH',
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('toolchain probe parses versions and keeps executable names basename-only', async () => {
    const fakeExec: ExecFileFn = async (file) => {
      if (file === 'esptool.py') return { stdout: 'esptool.py v4.8.1\n', stderr: '' };
      if (file === 'esp-matter-mfg-tool') return { stdout: '1.2.3\n', stderr: '' };
      throw new Error('not found');
    };
    const result = await probeToolchain(fakeExec);
    expect(result.supported).toBe(true);
    expect(result.esptool.executable).toBe('esptool.py');
    expect(result.espMatterMfgTool.executable).toBe('esp-matter-mfg-tool');
    expect(result.esptool.executable).not.toContain('/');
  });

  it('execution plane source never invokes shell exec() or shell: true', () => {
    const srcRoot = path.resolve(import.meta.dirname);
    const checkDir = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          checkDir(full);
        } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) {
          const content = fs.readFileSync(full, 'utf8');
          expect(content, `${full} must not use child_process.exec`).not.toMatch(/\bexec\s*\(/);
          expect(content, `${full} must not set shell: true`).not.toMatch(/shell\s*:\s*true/);
        }
      }
    };
    checkDir(srcRoot);
  });
});
