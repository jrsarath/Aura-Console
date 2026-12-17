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
import { ShieldCheckIcon } from 'lucide-react';
import { AppShell } from '@/components/appShell';
import { IdentifierChip } from '@/components/identifierChip';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { AgentCredentialsPage } from '@/modules/agentCredentials/agentCredentialsPage';
import { AuditLogsPage } from '@/modules/audit/auditLogsPage';
import { AccountPage } from '@/modules/auth/accountPage';
import { useSession } from '@/modules/auth/authContext';
import { LoginPage } from '@/modules/auth/loginPage';
import { DeviceDetailPage } from '@/modules/devices/deviceDetailPage';
import { DevicesPage } from '@/modules/devices/devicesPage';
import { DiagnosticsPage } from '@/modules/diagnostics/diagnosticsPage';
import { DownloadsPage } from '@/modules/downloads/downloadsPage';
import { FirmwareArtifactsPage } from '@/modules/firmwareArtifacts/firmwareArtifactsPage';
import { FirmwareReleasesPage } from '@/modules/firmwareReleases/firmwareReleasesPage';
import { FirmwaresPage } from '@/modules/firmwares/firmwaresPage';
import { HardwareRevisionsPage } from '@/modules/hardwareRevisions/hardwareRevisionsPage';
import { LabelTemplatesPage } from '@/modules/labelTemplates/labelTemplatesPage';
import { ManufacturingBatchesPage } from '@/modules/manufacturingBatches/manufacturingBatchesPage';
import { ManufacturingProfilesPage } from '@/modules/manufacturingProfiles/manufacturingProfilesPage';
import { MatterIdentitiesPage } from '@/modules/matterIdentities/matterIdentitiesPage';
import { OtaDeploymentsPage } from '@/modules/otaDeployments/otaDeploymentsPage';
import { ProductsPage } from '@/modules/products/productsPage';
import { ProvisioningJobsPage } from '@/modules/provisioning/provisioningJobsPage';
import { SigningPage } from '@/modules/signing/signingPage';
import { UsersPage } from '@/modules/users/usersPage';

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
          <Badge variant="secondary">v3.0 — All Phases Complete</Badge>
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

const matterIdentitiesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/matter-identities',
  component: MatterIdentitiesPage,
});

const labelTemplatesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/label-templates',
  component: LabelTemplatesPage,
});

const diagnosticsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/diagnostics',
  component: DiagnosticsPage,
});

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
  matterIdentitiesRoute,
  labelTemplatesRoute,
  diagnosticsRoute,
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
