import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { ChevronDown, CircuitBoard, Cpu, Download, HardDrive, KeyRound, LayoutDashboard, LogOut, Package, ScrollText, ShieldCheck, Users, Wrench, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/components/providers/auth-provider';
import { cn } from '@/lib/utils';
import type { Capability } from '@/types/api';

/**
 * Application shell: navigation, identity and the routed content area.
 *
 * Navigation entries declare the capability they require, so an operator never sees a link that would
 * lead to a wall of 403s. The role is shown next to the account because it is the thing an operator
 * most often needs to confirm ("why can't I sign this release?").
 */

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  capability: Capability;
  end?: boolean;
}

const PRIMARY_NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, capability: 'devices:read', end: true },
  { to: '/devices', label: 'Devices', icon: Cpu, capability: 'devices:read' },
  { to: '/firmwares', label: 'Firmware', icon: HardDrive, capability: 'firmwares:read' },
];

const SECONDARY_NAV_ITEMS: NavItem[] = [
  { to: '/signing', label: 'Signing', icon: KeyRound, capability: 'signing:read' },
  { to: '/downloads', label: 'Download logs', icon: Download, capability: 'downloads:read' },
  { to: '/audit-logs', label: 'Audit log', icon: ScrollText, capability: 'audit:read' },
  { to: '/users', label: 'Operators', icon: Users, capability: 'users:read' },
];

/**
 * Product catalogue, grouped behind one entry.
 *
 * These three screens describe designs rather than fleet operations, and the flat row is already full —
 * ungrouped they would push the header past the width it has on a laptop. The group keeps the topology
 * visible in one place, and each entry still declares its own capability, so a viewer without the
 * write-side capability never sees a route they would only get a 403 from.
 */
const CATALOGUE_ITEMS: NavItem[] = [
  { to: '/products', label: 'Products', icon: Package, capability: 'products:read' },
  { to: '/hardware-revisions', label: 'Hardware revisions', icon: CircuitBoard, capability: 'hardware-revisions:read' },
  { to: '/manufacturing-profiles', label: 'Manufacturing profiles', icon: Wrench, capability: 'manufacturing-profiles:read' },
];

const ROLE_LABEL: Record<string, string> = {
  admin: 'Administrator',
  operator: 'Operator',
  viewer: 'Viewer',
};

export function AppShell() {
  const { user, can, logout } = useAuth();
  const location = useLocation();

  const visiblePrimary = PRIMARY_NAV_ITEMS.filter(item => can(item.capability));
  const visibleCatalogue = CATALOGUE_ITEMS.filter(item => can(item.capability));
  const visibleSecondary = SECONDARY_NAV_ITEMS.filter(item => can(item.capability));
  const onCatalogueRoute = visibleCatalogue.some(item => location.pathname.startsWith(item.to));

  const renderNavLink = (item: NavItem) => (
    <NavLink
      key={item.to}
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors',
          isActive ? 'bg-secondary text-secondary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
        )
      }
    >
      <item.icon className="h-4 w-4" aria-hidden="true" />
      {item.label}
    </NavLink>
  );

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-4 px-4">
          <div className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
            <span>Aura OTA</span>
          </div>

          <Separator orientation="vertical" className="hidden h-6 md:block" />

          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {visiblePrimary.map(renderNavLink)}

            {visibleCatalogue.length > 0 ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className={cn('gap-2 px-3 font-medium', onCatalogueRoute ? 'bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
                  >
                    <Package className="h-4 w-4" aria-hidden="true" />
                    Catalogue
                    <ChevronDown className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-64">
                  <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Design records, not devices</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {visibleCatalogue.map(item => (
                    <DropdownMenuItem key={item.to} asChild>
                      <NavLink to={item.to} className="flex items-center gap-2">
                        <item.icon className="h-4 w-4" aria-hidden="true" />
                        {item.label}
                      </NavLink>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}

            {visibleSecondary.map(renderNavLink)}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-2">
                  <span className="max-w-[12rem] truncate">{user?.name ?? 'Account'}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <span className="text-sm font-medium">{user?.name}</span>
                    <span className="text-xs text-muted-foreground">{user?.email}</span>
                    <span className="text-xs text-muted-foreground">{user ? ROLE_LABEL[user.role] ?? user.role : ''}</span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <NavLink to="/account">Account &amp; password</NavLink>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void logout()} className="gap-2">
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Small screens: a wrapping row of the same links, avoiding a drawer for a ten-item nav. */}
        <nav className="flex flex-wrap gap-1 border-t px-4 py-2 md:hidden" aria-label="Main">
          {[...visiblePrimary, ...visibleCatalogue, ...visibleSecondary].map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn('rounded-md px-2 py-1 text-xs font-medium', isActive ? 'bg-secondary text-secondary-foreground' : 'text-muted-foreground')
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-[1400px] space-y-6 px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
