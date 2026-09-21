import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, hasCapability } from '@/lib/api';
import { setUnauthenticatedHandler } from '@/lib/query-client';
import type { Capability, SafeUser, SessionResponse } from '@/types/api';

/**
 * Session state for the whole app.
 *
 * The server is the only authority on authorization; `can()` exists purely so the UI can avoid
 * offering actions that would be rejected. Every gated action is still checked server-side.
 *
 * A 401 from *any* request invalidates this session query, which flips `status` to `anonymous` and
 * lets the route guard redirect — so an expired session is handled in one place rather than in every
 * screen. The session probe's own 401 is excluded from that path (see `lib/query-client.ts`) because
 * "not signed in" is an expected answer there, not an event.
 */

export const SESSION_QUERY_KEY = ['session'] as const;

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

interface AuthContextValue {
  status: AuthStatus;
  user: SafeUser | null;
  capabilities: Capability[];
  expiresAt: string | null;
  absoluteExpiresAt: string | null;
  can: (capability: Capability) => boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const sessionQuery = useQuery<SessionResponse | null>({
    queryKey: SESSION_QUERY_KEY,
    queryFn: async ({ signal }) => {
      try {
        return await api.auth.session(signal);
      } catch (error) {
        // A 401 is the expected answer when signed out; represent it as "no session" rather than an
        // error so screens do not render failure states for an anonymous visitor.
        if (error instanceof Error && 'status' in error && (error as { status: number }).status === 401) return null;
        throw error;
      }
    },
    retry: false,
    staleTime: 60_000,
  });

  useEffect(() => {
    setUnauthenticatedHandler(() => {
      void queryClient.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
    });

    return () => setUnauthenticatedHandler(null);
  }, [queryClient]);

  const loginMutation = useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) => api.auth.login(email, password),
    onSuccess: data => {
      queryClient.setQueryData<SessionResponse>(SESSION_QUERY_KEY, {
        user: data.user,
        capabilities: data.capabilities,
        session: { expiresAt: data.expiresAt, absoluteExpiresAt: data.absoluteExpiresAt },
      });
      // Anything cached from a previous operator's session must not survive the sign-in.
      void queryClient.invalidateQueries({ predicate: query => query.queryKey[0] !== SESSION_QUERY_KEY });
    },
  });

  const logoutMutation = useMutation({
    mutationFn: () => api.auth.logout(),
    onSettled: () => {
      queryClient.setQueryData(SESSION_QUERY_KEY, null);
      // Drop every cached response: it belonged to the session that just ended.
      queryClient.clear();
    },
  });

  const login = useCallback(
    async (email: string, password: string) => {
      await loginMutation.mutateAsync({ email, password });
    },
    [loginMutation],
  );

  const logout = useCallback(async () => {
    await logoutMutation.mutateAsync();
  }, [logoutMutation]);

  const user = sessionQuery.data?.user ?? null;
  const capabilities = useMemo(() => sessionQuery.data?.capabilities ?? [], [sessionQuery.data]);

  const status: AuthStatus = sessionQuery.isPending ? 'loading' : user ? 'authenticated' : 'anonymous';

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      capabilities,
      expiresAt: sessionQuery.data?.session.expiresAt ?? null,
      absoluteExpiresAt: sessionQuery.data?.session.absoluteExpiresAt ?? null,
      can: (capability: Capability) => hasCapability(capabilities, capability),
      login,
      logout,
    }),
    [status, user, capabilities, sessionQuery.data, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}

/** Convenience hook for capability checks in components that only need that. */
export function useCan(): (capability: Capability) => boolean {
  return useAuth().can;
}
