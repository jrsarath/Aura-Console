import { HTTP_SURFACES, USER_ROLES } from '@aura/contracts';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  useRouterState,
  type RouterHistory,
} from '@tanstack/react-router';
import { ShieldAlertIcon, ShieldCheckIcon } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { IdentifierChip } from '@/components/identifier-chip';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { AgentCredentialsPage } from '@/features/agent-credentials/agent-credentials-page';
import { AuditLogsPage } from '@/features/audit/audit-logs-page';
import { AccountPage } from '@/features/auth/account-page';
import { useSession } from '@/features/auth/auth-context';
import { LoginPage } from '@/features/auth/login-page';
import { DeviceDetailPage } from '@/features/devices/device-detail-page';
import { DevicesPage } from '@/features/devices/devices-page';
import { DownloadsPage } from '@/features/downloads/downloads-page';
import { FirmwareArtifactsPage } from '@/features/firmware-artifacts/firmware-artifacts-page';
import { FirmwareReleasesPage } from '@/features/firmware-releases/firmware-releases-page';
import { FirmwaresPage } from '@/features/firmwares/firmwares-page';
import { HardwareRevisionsPage } from '@/features/hardware-revisions/hardware-revisions-page';
import { ManufacturingBatchesPage } from '@/features/manufacturing-batches/manufacturing-batches-page';
import { ManufacturingProfilesPage } from '@/features/manufacturing-profiles/manufacturing-profiles-page';
import { OtaDeploymentsPage } from '@/features/ota-deployments/ota-deployments-page';
import { ProductsPage } from '@/features/products/products-page';
import { ProvisioningJobsPage } from '@/features/provisioning/provisioning-jobs-page';
import { SigningPage } from '@/features/signing/signing-page';
import { UsersPage } from '@/features/users/users-page';

const SURFACE_DETAILS = [
  { id: HTTP_SURFACES[0], path: 'GET /', auth: 'None (200 OK empty liveness probe)' },
  { id: HTTP_SURFACES[1], path: 'GET /admin/**', auth: 'Static SPA shell (same-origin)' },
  { id: HTTP_SURFACES[2], path: '/api/admin/**', auth: 'Session cookie + CSRF + RBAC (fail-closed 401)' },
  { id: HTTP_SURFACES[3], path: '/api/agent/**', auth: 'Hashed bearer token (isolated 401)' },
  { id: HTTP_SURFACES[4], path: '/aura/**', auth: 'Unauthenticated ESP32 OTA & diagnostics surface' },
] as const;

function OverviewPage() {
  const { data: session } = useSession();

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Aura Console</h1>
          <Badge variant="secondary">Phase P4 — Manufacturing &amp; Provisioning</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Signed in as {session?.user.name} ({session?.user.role}).
        </p>
      </header>

      <Separator />

      <section className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheckIcon className="size-4" />
              Five HTTP Surfaces
            </CardTitle>
            <CardDescription>Strict boundary separation enforced by the control plane.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {SURFACE_DETAILS.map((surface) => (
              <div key={surface.id} className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <code className="text-xs font-medium">{surface.path}</code>
                  <Badge variant="outline">{surface.id}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">{surface.auth}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>RBAC &amp; Identity Separation</CardTitle>
            <CardDescription>Server-authoritative capabilities and distinct unit identifiers.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              {USER_ROLES.map((role) => (
                <Badge key={role} variant="secondary">
                  {role}
                </Badge>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <IdentifierChip kind="publicDeviceId" value="AURS-000001" />
              <IdentifierChip kind="mac" value="aa:bb:cc:dd:ee:ff" />
            </div>
            <p className="text-xs text-muted-foreground">
              Session cookies use HttpOnly + SameSite=Strict with session-bound X-CSRF-Token headers. Zero tokens are
              ever persisted in localStorage.
            </p>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function makePlaceholderPage(title: string, phase: string) {
  return function PlaceholderPage() {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <Badge variant="outline">{phase}</Badge>
        </div>
        <Alert>
          <ShieldAlertIcon />
          <AlertTitle>Scheduled for {phase}</AlertTitle>
          <AlertDescription>
            This route is registered in the Operations Dashboard shell and will be connected once its backend module
            ships.
          </AlertDescription>
        </Alert>
      </div>
    );
  };
}

function RootLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { data: session, isLoading } = useSession();

  if (pathname === '/login') {
    return <Outlet />;
  }

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Checking operator session…
      </main>
    );
  }

  if (!session) {
    return <LoginPage />;
  }

  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

const rootRoute = createRootRoute({
  component: RootLayout,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  component: LoginPage,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: OverviewPage,
});

const accountRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/account',
  component: AccountPage,
});

const usersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/users',
  component: UsersPage,
});

const auditLogsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/audit-logs',
  component: AuditLogsPage,
});

const productsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/products',
  component: ProductsPage,
});

const hardwareRevisionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/hardware-revisions',
  component: HardwareRevisionsPage,
});

const manufacturingProfilesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manufacturing-profiles',
  component: ManufacturingProfilesPage,
});

const manufacturingBatchesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/manufacturing-batches',
  component: ManufacturingBatchesPage,
});

const devicesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/devices',
  component: DevicesPage,
});

const deviceDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/devices/$deviceRef',
  component: DeviceDetailPage,
});

const firmwaresRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/firmwares',
  component: FirmwaresPage,
});

const firmwareArtifactsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/firmware-artifacts',
  component: FirmwareArtifactsPage,
});

const firmwareReleasesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/firmware-releases',
  component: FirmwareReleasesPage,
});

const otaDeploymentsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/ota-deployments',
  component: OtaDeploymentsPage,
});

const signingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/signing',
  component: SigningPage,
});

const downloadsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/downloads',
  component: DownloadsPage,
});

const agentCredentialsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/agent-credentials',
  component: AgentCredentialsPage,
});

const provisioningJobsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/provisioning-jobs',
  component: ProvisioningJobsPage,
});

const PLACEHOLDER_SPECS = [
  ['/diagnostics', 'Device health', 'Phase P6'],
  ['/matter-identities', 'Matter identities', 'Phase P5'],
  ['/label-templates', 'Label studio', 'Phase P5'],
] as const;

const placeholderRoutes = PLACEHOLDER_SPECS.map(([path, title, phase]) =>
  createRoute({
    getParentRoute: () => rootRoute,
    path,
    component: makePlaceholderPage(title, phase),
  }),
);

const routeTree = rootRoute.addChildren([
  loginRoute,
  indexRoute,
  accountRoute,
  usersRoute,
  auditLogsRoute,
  productsRoute,
  hardwareRevisionsRoute,
  manufacturingProfilesRoute,
  manufacturingBatchesRoute,
  devicesRoute,
  deviceDetailRoute,
  firmwaresRoute,
  firmwareArtifactsRoute,
  firmwareReleasesRoute,
  otaDeploymentsRoute,
  signingRoute,
  downloadsRoute,
  agentCredentialsRoute,
  provisioningJobsRoute,
  ...placeholderRoutes,
]);

export function createAppRouter(history?: RouterHistory) {
  return createRouter({
    routeTree,
    basepath: history ? '/' : '/admin',
    ...(history ? { history } : {}),
  });
}

export function createTestRouter(initialEntries: string[] = ['/']) {
  return createAppRouter(createMemoryHistory({ initialEntries }));
}

export const appRouter = createAppRouter();
