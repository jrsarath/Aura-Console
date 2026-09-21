import { existsSync } from 'fs';
import { extname, join } from 'path';
import express, { NextFunction, Request, Response, Router } from 'express';
import { WEBUI_DIST_DIR } from '@config';
import { logger } from '@utils/logger';
import { resolveBaseDir } from '@utils/safe-path';

/**
 * Serves the built dashboard at `/admin`.
 *
 * Kept separate from `/` so the existing health check and the device-facing `/aura/**` contract are
 * untouched, and so the whole dashboard can be restricted at the reverse proxy without affecting device
 * traffic.
 *
 * The HTML shell is served without authentication. That is intentional: it contains no data, and gating
 * it would make the login page itself unreachable. Everything sensitive is behind `/api/admin`, which
 * always authenticates.
 *
 * When the dashboard bundle is absent — `apps/web/dist` not built (fresh clone, API-only deployment,
 * tests) — every handler falls through to `next()`, so the rest of the app behaves exactly as it did
 * before the UI existed.
 *
 * This stays an Express `Router` rather than becoming a Nest controller: static assets, the trailing-
 * slash redirect and the SPA fallback are Express concerns, and keeping them in one Router means the
 * device and API surfaces cannot be captured by accident — behaviour that is pinned by
 * `src/tests/unit/webui.route.test.ts`.
 */
export class WebUIRoute {
  public path = '/admin';
  public router: Router = express.Router();

  private readonly distDir: string;
  private readonly indexHtmlPath: string;
  private readonly available: boolean;

  constructor(distDir: string = resolveBaseDir(WEBUI_DIST_DIR)) {
    this.distDir = distDir;
    this.indexHtmlPath = join(distDir, 'index.html');
    this.available = existsSync(this.indexHtmlPath);

    if (!this.available) {
      logger.warn(`Web UI bundle not found at ${this.indexHtmlPath} — /admin will not be served. Build it with: npm run build --filter=@aura/web`);
    }

    this.initializeRoutes();
  }

  public isAvailable(): boolean {
    return this.available;
  }

  private initializeRoutes() {
    const assets = express.static(this.distDir, {
      index: false,
      redirect: false,
      dotfiles: 'deny',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
          // The shell must be revalidated so a deploy is picked up immediately.
          res.setHeader('Cache-Control', 'no-store');
          return;
        }

        // Vite emits content-hashed filenames under /assets, so they are safe to cache forever.
        const normalised = filePath.replace(/\\/g, '/');
        res.setHeader('Cache-Control', normalised.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600');
      },
    });

    // Real files (hashed bundles, fonts, icons) first. `index: false` and `redirect: false` keep the
    // static layer from answering a directory request itself, so the handler below owns that decision.
    this.router.use('/admin', (req: Request, res: Response, next: NextFunction) => {
      if (!this.available) {
        next();
        return;
      }
      assets(req, res, next);
    });

    /**
     * Serves the application shell for `/admin`, `/admin/` and any client-side route beneath it.
     *
     * Express routing is non-strict by default, so a handler registered for `/admin` also matches
     * `/admin/` — which would turn the trailing-slash redirect into an infinite loop. The path is
     * therefore compared explicitly (`req.path === '/admin'`) instead of relying on route matching.
     *
     * Requests that look like files are allowed to fall through to a real 404 rather than being handed
     * the HTML shell: answering a missing `.js` chunk with HTML produces a confusing MIME-type error in
     * the browser instead of the obvious network failure.
     */
    this.router.get(/^\/admin(\/.*)?$/, (req: Request, res: Response, next: NextFunction) => {
      if (!this.available) {
        next();
        return;
      }

      if (req.path === '/admin') {
        res.redirect(301, '/admin/');
        return;
      }

      if (extname(req.path).length > 0) {
        next();
        return;
      }

      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(this.indexHtmlPath, error => {
        if (error) next(error);
      });
    });
  }
}

export default WebUIRoute;
