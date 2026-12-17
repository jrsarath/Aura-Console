import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  useRouterState,
  type RouterHistory,
} from '@tanstack/react-router';
import { AppShell } from '@/app/layouts/AppShell';
import { OverviewPage } from '@/app/pages/OverviewPage';
import { AgentCredentialsPage } from '@/modules/agent-credentials';
import { AuditLogsPage } from '@/modules/audit';
import { AccountPage, LoginPage, useSession } from '@/modules/auth';
import { DeviceDetailPage, DevicesPage } from '@/modules/devices';
import { DiagnosticsPage } from '@/modules/diagnostics';
import { DownloadsPage } from '@/modules/downloads';
import { FirmwareArtifactsPage } from '@/modules/firmware-artifacts';
import { FirmwareReleasesPage } from '@/modules/firmware-releases';
import { FirmwaresPage } from '@/modules/firmwares';
import { HardwareRevisionsPage } from '@/modules/hardware-revisions';
import { LabelTemplatesPage } from '@/modules/label-templates';
import { ManufacturingBatchesPage } from '@/modules/manufacturing-batches';
import { ManufacturingProfilesPage } from '@/modules/manufacturing-profiles';
import { MatterIdentitiesPage } from '@/modules/matter-identities';
import { OtaDeploymentsPage } from '@/modules/ota-deployments';
import { ProductsPage } from '@/modules/products';
import { ProvisioningJobsPage } from '@/modules/provisioning';
import { SigningPage } from '@/modules/signing';
import { UsersPage } from '@/modules/users';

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
