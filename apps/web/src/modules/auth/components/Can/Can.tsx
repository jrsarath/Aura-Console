import type { Capability } from '@aura/contracts';
import type { ReactNode } from 'react';
import { useCan } from '@/modules/auth/api/authQueries';

export function Can({
  capability,
  children,
  fallback = null,
}: {
  capability: Capability;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  return useCan(capability) ? <>{children}</> : <>{fallback}</>;
}
