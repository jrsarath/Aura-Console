import { NavLink, Outlet } from 'react-router-dom';
import { Cpu, Download, HardDrive, KeyRound, LayoutDashboard, LogOut, ScrollText, ShieldCheck, Users, type LucideIcon } from 'lucide-react';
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

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, capability: 'devices:read', end: true },
  { to: '/devices', label: 'Devices', icon: Cpu, capability: 'devices:read' },
  { to: '/firmwares', label: 'Firmware', icon: HardDrive, capability: 'firmwares:read' },
  { to: '/signing', label: 'Signing', icon: KeyRound, capability: 'signing:read' },
  { to: '/downloads', label: 'Download logs', icon: Download, capability: 'downloads:read' },
  { to: '/audit-logs', label: 'Audit log', icon: ScrollText, capability: 'audit:read' },
  { to: '/users', label: 'Operators', icon: Users, capability: 'users:read' },
];

const ROLE_LABEL: Record<string, string> = {
  admin: 'Administrator',
  operator: 'Operator',
  viewer: 'Viewer',
};

export function AppShell() {
  const { user, can, logout } = useAuth();
  const visibleItems = NAV_ITEMS.filter(item => can(item.capability));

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
            {visibleItems.map(item => (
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
            ))}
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

        {/* Small screens: a wrapping row of the same links, avoiding a drawer for a seven-item nav. */}
        <nav className="flex flex-wrap gap-1 border-t px-4 py-2 md:hidden" aria-label="Main">
          {visibleItems.map(item => (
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
