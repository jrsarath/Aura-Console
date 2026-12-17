import type { Capability } from '@aura/contracts';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import {
  ActivityIcon,
  BoxesIcon,
  ChevronRightIcon,
  CircuitBoardIcon,
  CpuIcon,
  DownloadIcon,
  FileCode2Icon,
  FileSignatureIcon,
  KeyRoundIcon,
  LayersIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  MenuIcon,
  MoonIcon,
  PackageIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  RadioIcon,
  RocketIcon,
  Rows3Icon,
  ScrollTextIcon,
  SlidersHorizontalIcon,
  SunIcon,
  TagIcon,
  TerminalIcon,
  UserIcon,
  UsersIcon,
  WrenchIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { CommandPalette } from '@/app/components/CommandPalette';
import logoSquareUrl from '@/assets/logoSquare.png';
import { useLogout, useSession } from '@/modules/auth';
import { AuraLogo } from '@/shared/components/AuraLogo';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Separator } from '@/shared/components/ui/separator';
import { cn } from '@/shared/utils/cn';
import { useTheme } from '@/theme/ThemeProvider';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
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
      { to: '/', label: 'Overview', icon: LayoutDashboardIcon },
      { to: '/devices', label: 'Devices', icon: CpuIcon, capability: 'devices:read' },
      { to: '/diagnostics', label: 'Device health', icon: ActivityIcon, capability: 'diagnostics:read' },
      { to: '/provisioning-jobs', label: 'Provisioning', icon: WrenchIcon, capability: 'provisioning-jobs:read' },
      { to: '/matter-identities', label: 'Matter identities', icon: KeyRoundIcon, capability: 'matter-identities:read' },
      { to: '/label-templates', label: 'Label studio', icon: TagIcon, capability: 'label-templates:read' },
    ],
  },
  {
    label: 'Firmware & OTA',
    items: [
      { to: '/firmwares', label: 'Firmware files', icon: FileCode2Icon, capability: 'firmwares:read' },
      { to: '/firmware-artifacts', label: 'Artifacts', icon: PackageIcon, capability: 'firmware-artifacts:read' },
      { to: '/firmware-releases', label: 'Releases', icon: RocketIcon, capability: 'firmware-releases:read' },
      { to: '/ota-deployments', label: 'OTA deployments', icon: RadioIcon, capability: 'ota-deployments:read' },
      { to: '/signing', label: 'Signing', icon: FileSignatureIcon, capability: 'signing:read' },
    ],
  },
  {
    label: 'Catalogue',
    items: [
      { to: '/products', label: 'Products', icon: BoxesIcon, capability: 'products:read' },
      { to: '/hardware-revisions', label: 'Hardware revisions', icon: CircuitBoardIcon, capability: 'hardware-revisions:read' },
      { to: '/manufacturing-profiles', label: 'Manufacturing profiles', icon: SlidersHorizontalIcon, capability: 'manufacturing-profiles:read' },
      { to: '/manufacturing-batches', label: 'Manufacturing batches', icon: LayersIcon, capability: 'manufacturing-batches:read' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { to: '/downloads', label: 'Download logs', icon: DownloadIcon, capability: 'downloads:read' },
      { to: '/audit-logs', label: 'Audit log', icon: ScrollTextIcon, capability: 'audit:read' },
      { to: '/users', label: 'Operators', icon: UsersIcon, capability: 'users:read' },
      { to: '/agent-credentials', label: 'Agent credentials', icon: TerminalIcon, capability: 'agent-credentials:read' },
    ],
  },
];

function resolveBreadcrumb(pathname: string): { section: string; page: string } {
  if (pathname === '/account') {
    return { section: 'Account', page: 'Profile & Sessions' };
  }
  for (const section of NAV_SECTIONS) {
    for (const item of section.items) {
      if (pathname === item.to || (item.to !== '/' && pathname.startsWith(item.to))) {
        return { section: section.label, page: item.label };
      }
    }
  }
  return { section: 'Operations', page: 'Overview' };
}

export function AppShell({ children }: { children: ReactNode }) {
  const { theme, toggleTheme, density, toggleDensity } = useTheme();
  const { data: session } = useSession();
  const logout = useLogout();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const capabilities = session?.capabilities ?? [];
  const crumb = resolveBreadcrumb(pathname);

  const handleLogout = async () => {
    await logout.mutateAsync();
    void navigate({ to: '/login' });
  };

  const renderSidebarNav = (isCompact: boolean, onNavigate?: () => void) => (
    <nav aria-label="Primary navigation" className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
      {NAV_SECTIONS.map((section) => {
        const visibleItems = section.items.filter(
          (item) => !item.capability || capabilities.includes(item.capability),
        );
        if (visibleItems.length === 0) return null;

        return (
          <div key={section.label} className="flex flex-col gap-0.5">
            {!isCompact && (
              <span className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/80">
                {section.label}
              </span>
            )}
            {visibleItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.to || (item.to !== '/' && pathname.startsWith(item.to));
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={onNavigate}
                  title={isCompact ? item.label : undefined}
                  className={cn(
                    'group relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors',
                    isCompact && 'justify-center px-2',
                    active
                      ? 'bg-accent font-medium text-accent-foreground'
                      : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground',
                  )}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-primary"
                    />
                  )}
                  <Icon
                    className={cn(
                      'size-4 shrink-0 transition-colors',
                      active ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground',
                    )}
                  />
                  {!isCompact && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 flex-col border-r bg-card transition-[width] duration-200 md:flex',
          collapsed ? 'w-16' : 'w-64',
        )}
      >
        <div
          className={cn(
            'flex h-14 shrink-0 items-center border-b px-4',
            collapsed ? 'justify-center px-2' : 'justify-between',
          )}
        >
          <Link to="/" className="flex items-center gap-2.5">
            {collapsed ? (
              <img
                src={logoSquareUrl}
                alt="48 Studios"
                className="size-7 shrink-0 rounded-md object-cover shadow-xs"
              />
            ) : (
              <AuraLogo className="h-7 w-auto text-foreground" />
            )}
          </Link>
          {!collapsed && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
            >
              <PanelLeftCloseIcon className="size-4" />
            </Button>
          )}
        </div>

        {renderSidebarNav(collapsed)}

        <Separator />

        <div className={cn('flex shrink-0 flex-col gap-2 p-3', collapsed && 'items-center p-2')}>
          {collapsed && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <PanelLeftOpenIcon className="size-4" />
            </Button>
          )}
          {session && (
            <Link
              to="/account"
              title={session.user.email}
              className={cn(
                'flex items-center gap-2.5 rounded-md px-2 py-1.5 transition-colors hover:bg-accent/60',
                collapsed && 'justify-center px-1.5',
              )}
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-full border bg-muted text-xs font-medium">
                {session.user.name.slice(0, 1).toUpperCase()}
              </div>
              {!collapsed && (
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-xs font-medium leading-tight">{session.user.name}</span>
                  <span className="truncate text-[11px] text-muted-foreground">{session.user.email}</span>
                </div>
              )}
              {!collapsed && (
                <Badge variant="outline" className="shrink-0 text-[10px] capitalize">
                  {session.user.role}
                </Badge>
              )}
            </Link>
          )}
          {!collapsed && (
            <div className="px-2 pt-1 text-[11px] text-muted-foreground">
              <span>v3.0 · by 48 Studios</span>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-background/80 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col border-r bg-card shadow-lg">
            <div className="flex h-14 items-center justify-between border-b px-4">
              <AuraLogo className="h-6 w-auto text-foreground" />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
              >
                <XIcon className="size-4" />
              </Button>
            </div>
            {renderSidebarNav(false, () => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Column: Sticky Header Bar + Scrollable Workspace */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b bg-background/95 px-4 backdrop-blur-xs md:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <MenuIcon className="size-4" />
            </Button>

            <div className="flex min-w-0 items-center gap-1.5 text-sm">
              <span className="hidden text-muted-foreground sm:inline">{crumb.section}</span>
              <ChevronRightIcon className="hidden size-3.5 text-muted-foreground/70 sm:inline" />
              <span className="truncate font-medium">{crumb.page}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <CommandPalette className="w-44 sm:w-64" />

            <Separator orientation="vertical" className="mx-1 hidden h-5 sm:block" />

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={toggleDensity}
              aria-label={density === 'compact' ? 'Switch to comfortable density' : 'Switch to compact density'}
              title={`Table density: ${density}`}
            >
              <Rows3Icon className="size-4" />
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {theme === 'dark' ? <SunIcon className="size-4" /> : <MoonIcon className="size-4" />}
            </Button>

            {session && (
              <>
                <Button asChild variant="ghost" size="icon-sm" className="md:hidden" title="Account">
                  <Link to="/account" aria-label="Account">
                    <UserIcon className="size-4" />
                  </Link>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleLogout}
                  disabled={logout.isPending}
                >
                  <LogOutIcon data-icon="inline-start" />
                  <span className="hidden sm:inline">Sign out</span>
                </Button>
              </>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 py-6 md:px-8 md:py-7">{children}</main>
      </div>
    </div>
  );
}
