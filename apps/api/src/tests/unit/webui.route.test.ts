import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import express from 'express';
import request from 'supertest';
import WebUIRoute from '@modules/webui/webui.router';

/**
 * The dashboard is served by the API process, so this layer decides two things that matter: that the
 * SPA never swallows device-facing or API traffic, and that caching is right (hashed assets immutable,
 * the shell never cached). It is also the reason an API-only deployment still works — every handler
 * must fall through when the bundle is absent.
 */

const buildFixture = () => {
  const distDir = realpathSync(mkdtempSync(join(tmpdir(), 'aura-webui-')));
  mkdirSync(join(distDir, 'assets'), { recursive: true });
  writeFileSync(join(distDir, 'index.html'), '<!doctype html><html><body><div id="root"></div></body></html>');
  writeFileSync(join(distDir, 'assets', 'index-abc123.js'), 'console.log("bundle")');
  writeFileSync(join(distDir, 'favicon.ico'), 'icon');
  writeFileSync(join(distDir, '.env'), 'SECRET=should-not-be-served');

  return distDir;
};

const appFor = (distDir: string | null) => {
  const app = express();
  const webUi = distDir ? new WebUIRoute(distDir) : new WebUIRoute(join(tmpdir(), 'aura-webui-absent-'));

  app.use('/', webUi.router);

  // Stand-ins for the surfaces that must not be captured by the SPA fallback.
  app.get('/aura/climate/2', (_req, res) => res.status(200).json({ served: 'firmware' }));
  app.get('/api/admin/devices', (_req, res) => res.status(200).json({ served: 'api' }));
  app.get('/', (_req, res) => res.status(200).json({ served: 'health' }));

  return { app, webUi };
};

describe('WebUIRoute', () => {
  let distDir: string;

  beforeAll(() => {
    distDir = buildFixture();
  });

  afterAll(() => {
    rmSync(distDir, { recursive: true, force: true });
  });

  describe('when the bundle is built', () => {
    it('reports the bundle as available', () => {
      const { webUi } = appFor(distDir);
      expect(webUi.isAvailable()).toBe(true);
    });

    it('redirects /admin to /admin/ so relative asset paths resolve', async () => {
      const { app } = appFor(distDir);
      const response = await request(app).get('/admin');

      expect(response.status).toBe(301);
      expect(response.headers.location).toBe('/admin/');
    });

    it('serves the shell at /admin/ without redirecting again', async () => {
      // Regression: Express routing is non-strict, so a handler registered for `/admin` also matched
      // `/admin/`. That produced a permanent redirect loop and the dashboard never loaded.
      const { app } = appFor(distDir);
      const response = await request(app).get('/admin/');

      expect(response.status).toBe(200);
      expect(response.headers.location).toBeUndefined();
      expect(response.text).toContain('<div id="root"></div>');
    });

    it('never caches the shell, so a deploy is picked up on the next load', async () => {
      const { app } = appFor(distDir);
      const response = await request(app).get('/admin/');

      expect(response.headers['cache-control']).toBe('no-store');
    });

    it('caches content-hashed assets immutably', async () => {
      const { app } = appFor(distDir);
      const response = await request(app).get('/admin/assets/index-abc123.js');

      expect(response.status).toBe(200);
      expect(response.headers['cache-control']).toContain('immutable');
    });

    it('serves the shell for a client-side deep link so a refresh does not 404', async () => {
      const { app } = appFor(distDir);
      const response = await request(app).get('/admin/firmwares/sign');

      expect(response.status).toBe(200);
      expect(response.text).toContain('<div id="root"></div>');
    });

    it('refuses to serve dotfiles from the build directory', async () => {
      const { app } = appFor(distDir);
      const response = await request(app).get('/admin/.env');

      // Either the static layer denies it or the fallback returns the shell — never the file itself.
      expect(response.text).not.toContain('should-not-be-served');
    });

    it('answers a missing asset with 404 rather than the HTML shell', async () => {
      // Serving HTML for a missing chunk would surface as a confusing MIME-type error; a clean 404 is
      // what a deployment mismatch should look like.
      const { app } = appFor(distDir);
      const response = await request(app).get('/admin/assets/index-deadbeef.js');

      expect(response.status).toBe(404);
      expect(response.text).not.toContain('<div id="root"></div>');
    });

    describe('does not capture other surfaces', () => {
      it('leaves the device OTA endpoints alone', async () => {
        const { app } = appFor(distDir);
        const response = await request(app).get('/aura/climate/2');

        expect(response.status).toBe(200);
        expect(response.body).toEqual({ served: 'firmware' });
      });

      it('leaves the admin API alone', async () => {
        const { app } = appFor(distDir);
        const response = await request(app).get('/api/admin/devices');

        expect(response.status).toBe(200);
        expect(response.body).toEqual({ served: 'api' });
      });

      it('leaves the health check alone', async () => {
        const { app } = appFor(distDir);
        const response = await request(app).get('/');

        expect(response.status).toBe(200);
        expect(response.body).toEqual({ served: 'health' });
      });
    });
  });

  describe('when the bundle is absent', () => {
    it('reports itself unavailable so a deployment problem is visible', () => {
      const { webUi } = appFor(null);
      expect(webUi.isAvailable()).toBe(false);
    });

    it('falls through so the API-only deployment behaves as it did before the dashboard existed', async () => {
      const { app } = appFor(null);

      const health = await request(app).get('/');
      const ota = await request(app).get('/aura/climate/2');
      const api = await request(app).get('/api/admin/devices');

      expect(health.body).toEqual({ served: 'health' });
      expect(ota.body).toEqual({ served: 'firmware' });
      expect(api.body).toEqual({ served: 'api' });
    });

    it('does not serve the shell or an asset', async () => {
      const { app } = appFor(null);

      expect((await request(app).get('/admin/')).status).toBe(404);
      expect((await request(app).get('/admin/assets/index-abc123.js')).status).toBe(404);
    });
  });
});
