import type { AuthSessionResponse, Capability } from '@aura/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminFetch, ApiError } from '@/infrastructure/api/adminApi';

export const SESSION_QUERY_KEY = ['auth', 'session'] as const;

export function useSession() {
  return useQuery<AuthSessionResponse | null>({
    queryKey: SESSION_QUERY_KEY,
    queryFn: async () => {
      try {
        return await adminFetch<AuthSessionResponse>('/auth/session');
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          return null;
        }
        throw err;
      }
    },
    staleTime: 60_000,
    retry: false,
  });
}

export function useCan(capability: Capability): boolean {
  const { data } = useSession();
  return Boolean(data?.capabilities.includes(capability));
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => adminFetch<void>('/auth/logout', { method: 'POST' }),
    onSettled: () => {
      queryClient.clear();
      queryClient.setQueryData(SESSION_QUERY_KEY, null);
    },
  });
}
