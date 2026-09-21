import { Suspense, lazy, type ReactNode } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AppShell } from '@/components/app/app-shell';
import { RequireAuth } from '@/routes/require-auth';
import { LoginPage } from '@/features/auth/login-page';

/**
 * Routes.
 *
 * Everything behind authentication is loaded on demand, so the initial download contains only the shell
 * and the sign-in screen. A screen an operator never opens is never fetched, and the first paint stays
 * quick on a slow link.
 *
 * The basename comes from Vite's `BASE_URL`: `/admin` in production (where Express serves the app) and
 * `/` under the dev server, so the same route table works in both without conditional code.
 */
const OverviewPage = lazy(() => import('@/features/overview/overview-page').then(module => ({ default: module.OverviewPage })));
const DevicesPage = lazy(() => import('@/features/devices/devices-page').then(module => ({ default: module.DevicesPage })));
const FirmwaresPage = lazy(() => import('@/features/firmwares/firmwares-page').then(module => ({ default: module.FirmwaresPage })));
const ProductsPage = lazy(() => import('@/features/products/products-page').then(module => ({ default: module.ProductsPage })));
const HardwareRevisionsPage = lazy(() =>
  import('@/features/hardware-revisions/hardware-revisions-page').then(module => ({ default: module.HardwareRevisionsPage })),
);
const ManufacturingProfilesPage = lazy(() =>
  import('@/features/manufacturing-profiles/manufacturing-profiles-page').then(module => ({ default: module.ManufacturingProfilesPage })),
);
const SigningPage = lazy(() => import('@/features/signing/signing-page').then(module => ({ default: module.SigningPage })));
const DownloadsPage = lazy(() => import('@/features/downloads/downloads-page').then(module => ({ default: module.DownloadsPage })));
const AuditLogsPage = lazy(() => import('@/features/audit/audit-logs-page').then(module => ({ default: module.AuditLogsPage })));
const UsersPage = lazy(() => import('@/features/users/users-page').then(module => ({ default: module.UsersPage })));
const AccountPage = lazy(() => import('@/features/account/account-page').then(module => ({ default: module.AccountPage })));
const NotFoundPage = lazy(() => import('@/features/not-found-page').then(module => ({ default: module.NotFoundPage })));

const withSuspense = (page: ReactNode) => (
  <Suspense
    fallback={
      <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-live="polite">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-hidden="true" />
        <span className="sr-only">Loading</span>
      </div>
    }
  >
    {page}
  </Suspense>
);

const baseUrl = import.meta.env.BASE_URL;
const basename = baseUrl === '/' ? undefined : baseUrl.replace(/\/$/, '');

export const routeTable = [
  { path: '/login', element: <LoginPage /> },
  {
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { index: true, path: '/', element: withSuspense(<OverviewPage />) },
      { path: '/devices', element: withSuspense(<DevicesPage />) },
      { path: '/firmwares', element: withSuspense(<FirmwaresPage />) },
      { path: '/products', element: withSuspense(<ProductsPage />) },
      { path: '/hardware-revisions', element: withSuspense(<HardwareRevisionsPage />) },
      { path: '/manufacturing-profiles', element: withSuspense(<ManufacturingProfilesPage />) },
      { path: '/signing', element: withSuspense(<SigningPage />) },
      { path: '/downloads', element: withSuspense(<DownloadsPage />) },
      { path: '/audit-logs', element: withSuspense(<AuditLogsPage />) },
      { path: '/users', element: withSuspense(<UsersPage />) },
      { path: '/account', element: withSuspense(<AccountPage />) },
    ],
  },
  { path: '/index.html', element: <Navigate to="/" replace /> },
  { path: '*', element: withSuspense(<NotFoundPage />) },
];

export const createAppRouter = () => createBrowserRouter(routeTable, basename ? { basename } : undefined);
