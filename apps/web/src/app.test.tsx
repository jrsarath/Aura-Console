import { capabilitiesForRole, type AuthSessionResponse } from '@aura/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SESSION_QUERY_KEY } from '@/features/auth/auth-context';
import { App } from './app';
import { createTestRouter } from './router';

function makeSession(role: 'viewer' | 'operator' | 'admin'): AuthSessionResponse {
  return {
    user: {
      id: '01890a5d-ac96-774b-bcce-b302099a8057',
      email: `${role}@aura.local`,
      name: `Test ${role}`,
      role,
      status: 'active',
      lastLoginAt: null,
      passwordChangedAt: null,
      createdAt: '2026-12-18T00:00:00.000Z',
      updatedAt: '2026-12-18T00:00:00.000Z',
    },
    capabilities: capabilitiesForRole(role),
    session: {
      id: '01890a5d-ac96-774b-bcce-b302099a8058',
      expiresAt: '2026-12-19T00:00:00.000Z',
      absoluteExpiresAt: '2026-12-19T00:00:00.000Z',
    },
  };
}

function renderWithSession(session: AuthSessionResponse | null, path = '/') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  queryClient.setQueryData(SESSION_QUERY_KEY, session);
  const router = createTestRouter([path]);
  return render(
    <QueryClientProvider client={queryClient}>
      <App router={router} />
    </QueryClientProvider>,
  );
}

describe('Aura Console Operations Dashboard (P1 Auth, RBAC & Navigation)', () => {
  it('shows the login screen when unauthenticated', async () => {
    renderWithSession(null, '/');
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('hides admin navigation entries for viewer sessions', async () => {
    renderWithSession(makeSession('viewer'), '/');
    expect(await screen.findByRole('heading', { name: 'Aura Console' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Devices' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Operators' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Audit log' })).not.toBeInTheDocument();
  });

  it('shows admin navigation entries for admin sessions', async () => {
    renderWithSession(makeSession('admin'), '/');
    expect(await screen.findByRole('link', { name: 'Operators' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Audit log' })).toBeInTheDocument();
  });
});
