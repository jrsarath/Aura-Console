import { describe, expect, it } from 'vitest';
import { loadAppConfig } from '@/config/env.schema';

describe('loadAppConfig (fail-fast env validation)', () => {
  it('loads safe defaults for development', () => {
    const config = loadAppConfig({ NODE_ENV: 'development' });
    expect(config.port).toBe(3010);
    expect(config.cookieSecure).toBe(false);
    expect(config.scryptCost).toBe(131072);
    expect(config.databaseUrl).toContain('aura_console_dev');
    expect(config.trustProxy).toBe(false);
  });

  it('fails fast in production when COOKIE_SECURE is false or DATABASE_URL is missing', () => {
    expect(() =>
      loadAppConfig({
        NODE_ENV: 'production',
        COOKIE_SECURE: 'false',
        DATABASE_URL: 'postgresql://aura:secret@db:5432/aura_console',
      }),
    ).toThrow(/COOKIE_SECURE/);

    expect(() =>
      loadAppConfig({
        NODE_ENV: 'production',
      }),
    ).toThrow(/DATABASE_URL/);
  });

  it('rejects non-power-of-two SCRYPT_COST and invalid agent TTL bounds', () => {
    expect(() =>
      loadAppConfig({
        NODE_ENV: 'test',
        SCRYPT_COST: '20000',
      }),
    ).toThrow(/power of two/);

    expect(() =>
      loadAppConfig({
        NODE_ENV: 'test',
        AGENT_CREDENTIAL_TTL_DAYS: '400',
        AGENT_CREDENTIAL_MAX_TTL_DAYS: '365',
      }),
    ).toThrow(/AGENT_CREDENTIAL_TTL_DAYS/);
  });

  it('parses numeric TRUST_PROXY hop counts cleanly', () => {
    const config = loadAppConfig({ NODE_ENV: 'test', TRUST_PROXY: '1' });
    expect(config.trustProxy).toBe(1);
  });
});
