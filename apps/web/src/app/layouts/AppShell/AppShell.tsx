import type { Capability } from '@aura/contracts';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { LogOutIcon, MoonIcon, ShieldCheckIcon, SunIcon, UserIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { CommandPalette } from '@/app/components/CommandPalette';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Separator } from '@/shared/components/ui/separator';
import { useLogout, useSession } from '@/modules/auth';
import { useTheme } from '@/theme/ThemeProvider';
import { cn } from '@/shared/utils/cn';

interface NavItem {
  to: string;
  label: string;
  capability?: Capability;
}

interface NavSection {
  label: string;
  items: NavItem[];
}

const NAV_SECTIONS: readonly NavSection[] = [
  {
    label: 'Operations',
    items: [
      { to: '/', label: 'Overview' },
      { to: '/devices', label: 'Devices', capability: 'devices:read' },
      { to: '/diagnostics', label: 'Device health', capability: 'diagnostics:read' },
      { to: '/provisioning-jobs', label: 'Provisioning', capability: 'provisioning-jobs:read' },
      { to: '/matter-identities', label: 'Matter identities', capability: 'matter-identities:read' },
      { to: '/label-templates', label: 'Label studio', capability: 'label-templates:read' },
    ],
  },
  {
    label: 'Firmware & OTA',
    items: [
      { to: '/firmwares', label: 'Firmware files', capability: 'firmwares:read' },
      { to: '/firmware-artifacts', label: 'Artifacts', capability: 'firmware-artifacts:read' },
      { to: '/firmware-releases', label: 'Releases', capability: 'firmware-releases:read' },
      { to: '/ota-deployments', label: 'OTA deployments', capability: 'ota-deployments:read' },
      { to: '/signing', label: 'Signing', capability: 'signing:read' },
    ],
  },
  {
    label: 'Catalogue',
    items: [
      { to: '/products', label: 'Products', capability: 'products:read' },
      { to: '/hardware-revisions', label: 'Hardware revisions', capability: 'hardware-revisions:read' },
      { to: '/manufacturing-profiles', label: 'Manufacturing profiles', capability: 'manufacturing-profiles:read' },
      { to: '/manufacturing-batches', label: 'Manufacturing batches', capability: 'manufacturing-batches:read' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { to: '/downloads', label: 'Download logs', capability: 'downloads:read' },
      { to: '/audit-logs', label: 'Audit log', capability: 'audit:read' },
      { to: '/users', label: 'Operators', capability: 'users:read' },
      { to: '/agent-credentials', label: 'Agent credentials', capability: 'agent-credentials:read' },
    ],
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { theme, toggleTheme } = useTheme();
  const { data: session } = useSession();
  const logout = useLogout();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const capabilities = session?.capabilities ?? [];

  const handleLogout = async () => {
    await logout.mutateAsync();
    void navigate({ to: '/login' });
  };

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside className="flex w-60 shrink-0 flex-col gap-4 border-r bg-card px-4 py-5">
        <div className="flex items-center gap-2 px-2">
          <ShieldCheckIcon className="size-5 text-primary" />
          <span className="text-sm font-semibold tracking-tight">Aura Console</span>
          <Badge variant="secondary">v3</Badge>
        </div>

        <CommandPalette />

        <Separator />

        <nav aria-label="Primary navigation" className="flex flex-1 flex-col gap-5 overflow-y-auto">
          {NAV_SECTIONS.map((section) => {
            const visibleItems = section.items.filter(
              (item) => !item.capability || capabilities.includes(item.capability),
            );
            if (visibleItems.length === 0) return null;

            return (
              <div key={section.label} className="flex flex-col gap-1">
                <span className="px-2 text-xs font-medium text-muted-foreground">{section.label}</span>
                {visibleItems.map((item) => {
                  const active = pathname === item.to || (item.to !== '/' && pathname.startsWith(item.to));
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      className={cn(
                        'rounded-md px-2 py-1.5 text-sm transition-colors',
                        active
                          ? 'bg-accent font-medium text-accent-foreground'
                          : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground',
                      )}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <Separator />

        <div className="flex flex-col gap-2 px-2">
          {session && (
            <div className="flex items-center justify-between gap-2">
              <Link to="/account" className="flex min-w-0 items-center gap-1.5 text-xs hover:underline">
                <UserIcon className="size-3.5 shrink-0" />
                <span className="truncate">{session.user.email}</span>
              </Link>
              <Badge variant="outline">{session.user.role}</Badge>
            </div>
          )}
          <div className="flex items-center justify-between">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
            </Button>
            {session && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                disabled={logout.isPending}
              >
                <LogOutIcon data-icon="inline-start" />
                Sign out
              </Button>
            )}
          </div>
        </div>
      </aside>

      <main className="flex flex-1 flex-col gap-6 px-8 py-8">{children}</main>
    </div>
  );
}
