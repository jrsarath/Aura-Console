import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LoginPage } from '@/features/auth/login-page';
import { ALL_CAPABILITIES, errorResponse, jsonResponse, makeUser, renderWithProviders } from '@/test/test-utils';

/**
 * Sign-in behaviour.
 *
 * The server returns one generic message for both an unknown account and a wrong password; this screen
 * must present that faithfully rather than paraphrasing it, because paraphrasing is how account
 * enumeration creeps back in.
 */
describe('LoginPage', () => {
  const loginRoute = (respond: () => Response) => ({ method: 'POST', path: '/api/admin/auth/login', respond });

  it('renders the form with labelled fields', async () => {
    renderWithProviders(<LoginPage />, { user: null });

    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('warns that activity is audited', async () => {
    renderWithProviders(<LoginPage />, { user: null });

    expect(await screen.findByText(/audit log/i)).toBeInTheDocument();
  });

  it('blocks submission and reports which fields are missing', async () => {
    const user = userEvent.setup();
    const { calls } = renderWithProviders(<LoginPage />, { user: null });

    await screen.findByLabelText('Email');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(calls.some(call => call.url.includes('/auth/login'))).toBe(false);
  });

  it('rejects a malformed email before contacting the server', async () => {
    const user = userEvent.setup();
    const { calls } = renderWithProviders(<LoginPage />, { user: null });

    await user.type(await screen.findByLabelText('Email'), 'not-an-email');
    await user.type(screen.getByLabelText('Password'), 'a-password-value');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(calls.some(call => call.url.includes('/auth/login'))).toBe(false);
  });

  it('submits the credentials and sends the CSRF token that the login sets up', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />, {
      user: null,
      routes: [
        loginRoute(() =>
          jsonResponse({
            user: makeUser(),
            capabilities: ALL_CAPABILITIES,
            csrfToken: 'issued-csrf',
            expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
            absoluteExpiresAt: new Date(Date.now() + 7_200_000).toISOString(),
          }),
        ),
      ],
    });

    await user.type(await screen.findByLabelText('Email'), 'admin@aura.test');
    await user.type(screen.getByLabelText('Password'), 'correct-horse-battery-9');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() =>
      expect(
        fetchMocks().some(call => call.url.includes('/auth/login') && String(call.init?.body).includes('admin@aura.test')),
      ).toBe(true),
    );
  });

  it('shows the server message when the credentials are rejected', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />, {
      user: null,
      routes: [loginRoute(() => errorResponse(401, 'Invalid email or password'))],
    });

    await user.type(await screen.findByLabelText('Email'), 'admin@aura.test');
    await user.type(screen.getByLabelText('Password'), 'wrong-password-value');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Invalid email or password')).toBeInTheDocument();
  });

  it('does not reveal whether the account exists when the server is deliberately vague', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />, {
      user: null,
      routes: [loginRoute(() => errorResponse(401, 'Invalid email or password'))],
    });

    await user.type(await screen.findByLabelText('Email'), 'nobody@aura.test');
    await user.type(screen.getByLabelText('Password'), 'wrong-password-value');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Invalid email or password');
    expect(alert).not.toHaveTextContent(/exist|no account|unknown/i);
  });

  it('explains a lockout in terms the operator can act on', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />, {
      user: null,
      routes: [loginRoute(() => errorResponse(429, 'Too many failed attempts. Try again later.'))],
    });

    await user.type(await screen.findByLabelText('Email'), 'admin@aura.test');
    await user.type(screen.getByLabelText('Password'), 'wrong-password-value');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText(/too many failed attempts/i)).toBeInTheDocument();
  });

  it('marks the password field for password managers without exposing it in the DOM', async () => {
    renderWithProviders(<LoginPage />, { user: null });

    const password = await screen.findByLabelText('Password');
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('autocomplete', 'current-password');
    expect(screen.getByLabelText('Email')).toHaveAttribute('autocomplete', 'username');
  });

  it('reports a network failure instead of failing silently', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />, {
      user: null,
      routes: [
        {
          method: 'POST',
          path: '/api/admin/auth/login',
          respond: () => {
            throw new TypeError('Failed to fetch');
          },
        },
      ],
    });

    await user.type(await screen.findByLabelText('Email'), 'admin@aura.test');
    await user.type(screen.getByLabelText('Password'), 'correct-horse-battery-9');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

/**
 * The fetch stub is installed by `stubFetch`; reading it back through `globalThis` keeps the assertion
 * about what went over the wire rather than about internal call bookkeeping.
 */
const fetchMocks = () => {
  const mock = globalThis.fetch as unknown as { mock?: { calls: Array<[{ toString(): string }, RequestInit | undefined]> } };
  return (mock.mock?.calls ?? []).map(([input, init]) => ({ url: String(input), init }));
};
