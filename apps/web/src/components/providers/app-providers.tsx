import { createContext, useContext, useState, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/components/providers/auth-provider';
import { createQueryClient } from '@/lib/query-client';

/**
 * Application-wide providers.
 *
 * The query client is created once and held in state so a re-render can never swap it out from under
 * in-flight queries — which would silently drop them.
 */

const QueryClientContext = createContext<ReturnType<typeof createQueryClient> | null>(null);

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => createQueryClient());

  return (
    <QueryClientContext.Provider value={queryClient}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    </QueryClientContext.Provider>
  );
}

/** Exposed for tests and for imperative cache access outside the React tree. */
export function useQueryClientInstance() {
  const client = useContext(QueryClientContext);
  if (!client) throw new Error('useQueryClientInstance must be used inside <AppProviders>');
  return client;
}
