import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { loadAppConfig } from '@/config/env.schema';

interface DoctorCheck {
  name: string;
  ok: boolean;
  detail: string;
}

async function runDoctor(): Promise<void> {
  const checks: DoctorCheck[] = [];

  let config;
  try {
    config = loadAppConfig(process.env);
    checks.push({
      name: 'env_config',
      ok: true,
      detail: `NODE_ENV=${config.nodeEnv}, PORT=${config.port}, workersEnabled=${config.workersEnabled}`,
    });
  } catch (err) {
    checks.push({
      name: 'env_config',
      ok: false,
      detail: err instanceof Error ? err.message : String(err),
    });
    process.stderr.write(`${JSON.stringify({ ok: false, checks }, null, 2)}\n`);
    process.exitCode = 1;
    return;
  }

  // 1. Database connectivity
  const pool = new Pool({ connectionString: config.databaseUrl, max: 1 });
  try {
    await pool.query('SELECT 1');
    checks.push({ name: 'postgres', ok: true, detail: 'PostgreSQL reachable (SELECT 1 ok)' });
  } catch (err) {
    checks.push({
      name: 'postgres',
      ok: false,
      detail: err instanceof Error ? err.message : 'PostgreSQL connection failed',
    });
  } finally {
    await pool.end().catch(() => undefined);
  }

  // 2. FIRMWARE_DIR writability
  const fwDir = path.resolve(process.cwd(), config.firmwareDir);
  try {
    fs.mkdirSync(fwDir, { recursive: true });
    fs.accessSync(fwDir, fs.constants.R_OK | fs.constants.W_OK);
    checks.push({ name: 'firmware_dir', ok: true, detail: `Readable & writable (${fwDir})` });
  } catch (err) {
    checks.push({
      name: 'firmware_dir',
      ok: false,
      detail: err instanceof Error ? err.message : `Not writable: ${fwDir}`,
    });
  }

  // 3. Signing key presence & permissions (0600 recommended)
  const keyPath = path.resolve(process.cwd(), config.signingKeyPath);
  if (fs.existsSync(keyPath)) {
    const mode = fs.statSync(keyPath).mode & 0o777;
    const strict = (mode & 0o077) === 0;
    checks.push({
      name: 'signing_key',
      ok: strict,
      detail: strict
        ? `Present with strict mode 0${mode.toString(8)}`
        : `Present but permissions 0${mode.toString(8)} are too broad (expected 0600)`,
    });
  } else {
    checks.push({
      name: 'signing_key',
      ok: false,
      detail: `Not found at ${keyPath} (run pnpm --filter @aura/api cli:signing-generate-key)`,
    });
  }

  // 4. Web UI static build presence
  const webDist = path.resolve(process.cwd(), config.webuiDistDir, 'index.html');
  checks.push({
    name: 'web_ui_dist',
    ok: fs.existsSync(webDist),
    detail: fs.existsSync(webDist) ? `Found (${webDist})` : `Missing (${webDist}) — run pnpm build`,
  });

  const ok = checks.every((c) => c.ok);
  const stream = ok ? process.stdout : process.stderr;
  stream.write(`${JSON.stringify({ ok, checks }, null, 2)}\n`);
  process.exitCode = ok ? 0 : 1;
}

void runDoctor();
