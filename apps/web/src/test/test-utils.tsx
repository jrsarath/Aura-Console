import type { ReactElement, ReactNode } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { AppProviders } from '@/components/providers/app-providers';
import type { Capability, FirmwareRecord, HardwareRevisionRecord, ManufacturingProfileRecord, ProductRecord, SafeUser } from '@/types/api';

/**
 * Test harness.
 *
 * `fetch` is stubbed rather than the `api` module, so tests exercise the real request layer — the CSRF
 * header, credential handling and error mapping included. Stubbing the API module instead would leave
 * the most security-relevant client code untested.
 */

export const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export const emptyResponse = (status = 204): Response => new Response(null, { status });

export const errorResponse = (status: number, message: string, requestId?: string): Response =>
  jsonResponse({ message, ...(requestId ? { requestId } : {}) }, status);

export interface RouteStub {
  method?: string;
  /** Substring the request URL must contain. */
  path: string;
  respond: (init: RequestInit | undefined, url: string) => Response | Promise<Response>;
}

/**
 * Stubs `fetch` from a list of routes. Unmatched requests fail loudly with a 500 whose body names the
 * request, so a test that forgets a stub is obvious rather than silently empty.
 */
export function stubFetch(routes: RouteStub[]) {
  const calls: Array<{ url: string; method: string; init: RequestInit | undefined }> = [];

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method ?? 'GET').toUpperCase();
    calls.push({ url, method, init });

    const route = routes.find(candidate => (candidate.method ?? 'GET').toUpperCase() === method && url.includes(candidate.path));
    if (!route) {
      return errorResponse(500, `No stub registered for ${method} ${url}`);
    }

    return route.respond(init, url);
  });

  vi.stubGlobal('fetch', fetchMock);

  return { fetchMock, calls };
}

export const makeUser = (overrides: Partial<SafeUser> = {}): SafeUser => ({
  id: 'user-1',
  email: 'admin@aura.test',
  name: 'Admin',
  role: 'admin',
  status: 'active',
  lastLoginAt: new Date('2026-01-01T10:00:00.000Z').toISOString(),
  createdAt: new Date('2025-12-01T10:00:00.000Z').toISOString(),
  ...overrides,
});

export const makeFirmware = (overrides: Partial<FirmwareRecord> = {}): FirmwareRecord => ({
  id: 'firmware-1',
  relativePath: 'aura-sensor/rev-c/aura-1.4.2.bin',
  device: 'aura-sensor',
  hardwareRevision: 'rev-c',
  filename: 'aura-1.4.2.bin',
  size: 1024,
  modifiedAt: new Date('2026-01-01T10:00:00.000Z').toISOString(),
  signature: null,
  ...overrides,
});

export const makeProduct = (overrides: Partial<ProductRecord> = {}): ProductRecord => ({
  id: 'product-1',
  code: 'AURS',
  name: 'Aura Sensor',
  slug: 'aura-sensor',
  description: null,
  status: 'active',
  matterVendorId: 0x1234,
  hardwareRevisionCount: 1,
  createdAt: new Date('2025-12-01T10:00:00.000Z').toISOString(),
  updatedAt: new Date('2026-01-01T10:00:00.000Z').toISOString(),
  ...overrides,
});

export const makeHardwareRevision = (overrides: Partial<HardwareRevisionRecord> = {}): HardwareRevisionRecord => ({
  id: 'revision-1',
  productId: 'product-1',
  productCode: 'AURS',
  productName: 'Aura Sensor',
  code: 'REV-A',
  name: null,
  chip: 'ESP32-C6',
  flashSize: 4 * 1024 * 1024,
  partitionScheme: 'single-factory',
  espIdfVersion: 'v5.4',
  espMatterVersion: '1.4',
  active: true,
  manufacturingProfileCount: 1,
  createdAt: new Date('2025-12-02T10:00:00.000Z').toISOString(),
  updatedAt: new Date('2026-01-01T10:00:00.000Z').toISOString(),
  ...overrides,
});

export const makeManufacturingProfile = (overrides: Partial<ManufacturingProfileRecord> = {}): ManufacturingProfileRecord => ({
  id: 'profile-1',
  productId: 'product-1',
  productCode: 'AURS',
  productName: 'Aura Sensor',
  hardwareRevisionId: 'revision-1',
  hardwareRevisionCode: 'REV-A',
  name: 'Standard build',
  description: null,
  provisioningProvider: 'esptool',
  firmwareReference: null,
  matter: { vendorId: 0x1234, productId: 1, deviceType: 0x0106 },
  tooling: { espIdfVersion: 'v5.4', espMatterVersion: '1.4' },
  commissioning: { discriminatorMode: 'random', passcodeMode: 'random' },
  active: true,
  createdAt: new Date('2025-12-03T10:00:00.000Z').toISOString(),
  updatedAt: new Date('2026-01-01T10:00:00.000Z').toISOString(),
  ...overrides,
});

export const ALL_CAPABILITIES: Capability[] = [
  'devices:read',
  'firmwares:read',
  'firmwares:upload',
  'firmwares:delete',
  'downloads:read',
  'audit:read',
  'signing:read',
  'signing:sign',
  'signing:manage',
  'users:read',
  'users:manage',
  'products:read',
  'products:write',
  'hardware-revisions:read',
  'hardware-revisions:write',
  'manufacturing-profiles:read',
  'manufacturing-profiles:write',
];

/** Read-only operator: the catalogue screens must render without offering any mutation. */
export const VIEWER_CAPABILITIES: Capability[] = [
  'devices:read',
  'firmwares:read',
  'downloads:read',
  'signing:read',
  'products:read',
  'hardware-revisions:read',
  'manufacturing-profiles:read',
];

export interface RenderOptions {
  route?: string;
  user?: SafeUser | null;
  capabilities?: Capability[];
  /** Extra routes appended after the session route. */
  routes?: RouteStub[];
}

/**
 * Renders a tree inside the real providers (query client + auth) with an in-memory router.
 *
 * The session route is registered first so `useAuth` resolves without every test repeating it. Pass
 * `user: null` for the signed-out case.
 *
 * The return type is inferred rather than annotated: `RenderResult` is generic over the bound queries,
 * and naming it explicitly widens the type until the value no longer satisfies it.
 */
export function renderWithProviders(ui: ReactElement, options: RenderOptions = {}) {
  const { route = '/', user = makeUser(), capabilities = ALL_CAPABILITIES, routes = [] } = options;

  const sessionRoute: RouteStub = {
    path: '/api/admin/auth/session',
    respond: () =>
      user
        ? jsonResponse({
            user,
            capabilities,
            session: {
              expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
              absoluteExpiresAt: new Date(Date.now() + 7_200_000).toISOString(),
            },
          })
        : errorResponse(401, 'Authentication required'),
  };

  const { calls } = stubFetch([sessionRoute, ...routes]);

  const wrapper = ({ children }: { children: ReactNode }) => (
    <AppProviders>
      <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
    </AppProviders>
  );

  return { ...render(ui, { wrapper }), calls };
}
