import { Injectable, MiddlewareConsumer, Module, NestMiddleware, NestModule, RequestMethod } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import WebUIRoute from '@modules/webui/webui.router';

/**
 * The dashboard shell.
 *
 * Declared as middleware over every path because that is what a fallback is: the Router inside decides
 * whether the request is the SPA (shell, assets, deep links) or belongs to another surface, and calls
 * `next()` when it does not. Requests are therefore never captured — `/aura/**`, `/api/admin/**` and
 * `/` continue exactly as they did before the dashboard existed.
 *
 * Placed before the other feature modules in `AppModule` so the shell is reachable without passing
 * through the API's middleware.
 */
@Injectable()
export class WebUiMiddleware implements NestMiddleware {
  private readonly webUi = new WebUIRoute();

  public use(req: Request, res: Response, next: NextFunction): void {
    this.webUi.router(req, res, next);
  }
}

@Module({})
export class WebUiModule implements NestModule {
  public configure(consumer: MiddlewareConsumer): void {
    // `{ path: '*', method: ALL }` rather than the `'*'` shorthand: the shorthand is not expanded into
    // an Express mount path in every Nest/Express combination, and a silently unmounted shell is
    // exactly the regression this module exists to avoid. The explicit form is verified by
    // `src/tests/integration/bootstrap.test.ts`, which asserts `/admin/` is served.
    consumer.apply(WebUiMiddleware).forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}

export default WebUiModule;
