import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { AppProviders } from '@/components/providers/app-providers';
import { RequireAuth } from '@/routes/require-auth';
import { ALL_CAPABILITIES, errorResponse, jsonResponse, makeUser, stubFetch } from '@/test/test-utils';

/**
 * The route guard decides whether a screen is reachable. Its three states matter: a refresh must not
 * bounce a signed-in operator out, a signed-out visitor must not see protected content even briefly,
 * and the intended destination must survive the sign-in.
 */
const renderGuarded = (initialPath: string, user: ReturnType<typeof makeUser> | null) => {
  const sessionRoute = {
    path: '/api/admin/auth/session',
    respond: () =>
      user
        ? jsonResponse({
            user,
            capabilities: ALL_CAPABILITIES,
            session: { expiresAt: new Date(Date.now() + 3_600_000).toISOString(), absoluteExpiresAt: new Date(Date.now() + 7_200_000).toISOString() },
          })
        : errorResponse(401, 'Authentication required'),
  };

  stubFetch([sessionRoute]);

  const router = createMemoryRouter(
    [
      { path: '/login', element: <div>Login screen</div> },
      {
        path: '/devices',
        element: (
          <RequireAuth>
            <div>Devices screen</div>
          </RequireAuth>
        ),
      },
    ],
    { initialEntries: [initialPath] },
  );

  return { ...render(<AppProviders><RouterProvider router={router} /></AppProviders>), router };
};

describe('RequireAuth', () => {
  it('renders protected content for a signed-in operator', async () => {
    renderGuarded('/devices', makeUser());

    expect(await screen.findByText('Devices screen')).toBeInTheDocument();
    expect(screen.queryByText('Login screen')).not.toBeInTheDocument();
  });

  it('redirects a signed-out visitor to the login screen', async () => {
    renderGuarded('/devices', null);

    expect(await screen.findByText('Login screen')).toBeInTheDocument();
    expect(screen.queryByText('Devices screen')).not.toBeInTheDocument();
  });

  it('shows a loading state rather than the login screen while the session is being resolved', () => {
    // A pending promise keeps the session query in flight, which is the refresh case.
    stubFetch([{ path: '/api/admin/auth/session', respond: () => new Promise<Response>(() => undefined) }]);

    const router = createMemoryRouter(
      [
        { path: '/login', element: <div>Login screen</div> },
        {
          path: '/devices',
          element: (
            <RequireAuth>
              <div>Devices screen</div>
            </RequireAuth>
          ),
        },
      ],
      { initialEntries: ['/devices'] },
    );

    render(<AppProviders><RouterProvider router={router} /></AppProviders>);

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByText('Login screen')).not.toBeInTheDocument();
    expect(screen.queryByText('Devices screen')).not.toBeInTheDocument();
  });

  it('remembers the attempted destination so a deep link survives the sign-in', async () => {
    const { router } = renderGuarded('/devices?status=failed', null);

    await screen.findByText('Login screen');

    // The guard passes `from` in navigation state; asserting on the router state keeps this
    // independent of how the login page chooses to use it.
    expect(router.state.location.state).toMatchObject({ from: '/devices?status=failed' });
  });

  it('never renders protected content before the session is known', async () => {
    renderGuarded('/devices', null);

    await waitFor(() => expect(screen.getByText('Login screen')).toBeInTheDocument());
    expect(screen.queryByText('Devices screen')).not.toBeInTheDocument();
  });
});
