import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import AuditModule from '@modules/audit/audit.module';
import AuthController from '@modules/auth/auth.controller';
import AuthService from '@modules/auth/auth.service';
import { CsrfMiddleware, NoStoreMiddleware, SessionMiddleware } from '@modules/auth/session.middleware';

/**
 * Session issuance and the protected admin surface's auth chain.
 *
 * The chain below is registered as middleware rather than as a guard so that **every** path under
 * `/api/admin` is authenticated, including ones that are not registered routes. That is what makes an
 * unknown `/api/admin/...` path answer 401 exactly like a real one, instead of leaking which endpoints
 * exist via a 404. Guards run after routing and cannot provide that.
 *
 * Order matters and is unchanged from before the migration:
 *   session (resolve cookie → `req.auth`) → CSRF (mutating methods) → no-store
 */
@Module({
  imports: [AuditModule],
  controllers: [AuthController],
  providers: [AuthService, SessionMiddleware, CsrfMiddleware, NoStoreMiddleware],
  exports: [AuthService],
})
export class AuthModule implements NestModule {
  public configure(consumer: MiddlewareConsumer): void {
    // Both the bare prefix and everything beneath it. Express expands `*` across path segments, which is
    // what keeps nested routes such as `/api/admin/firmwares/:id/download` covered.
    //
    // `login` is excluded because it is the one endpoint that must be reachable without a session — it
    // is what issues one. Previously this fell out of route registration order (the open route was
    // declared before the authenticated router); with a middleware chain the exclusion has to be
    // explicit, so it is stated here rather than being an emergent property of ordering.
    consumer
      .apply(SessionMiddleware, CsrfMiddleware, NoStoreMiddleware)
      .exclude({ path: 'api/admin/auth/login', method: RequestMethod.POST })
      .forRoutes({ path: 'api/admin', method: RequestMethod.ALL }, { path: 'api/admin/*', method: RequestMethod.ALL });
  }
}

export default AuthModule;
