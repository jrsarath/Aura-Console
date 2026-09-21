import type { ReactNode } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import type { Capability } from '@/types/api';

/**
 * Renders its children only when the signed-in operator holds the capability.
 *
 * This is presentation logic, not enforcement: every corresponding endpoint checks the capability
 * again on the server. Its purpose is to avoid offering buttons that would fail.
 */
export function CapabilityGate({ capability, children, fallback = null }: { capability: Capability; children: ReactNode; fallback?: ReactNode }) {
  const { can } = useAuth();

  return <>{can(capability) ? children : fallback}</>;
}
