import { HTTP_SURFACES, USER_ROLES } from '@aura/contracts';
import { ShieldCheckIcon } from 'lucide-react';
import { useSession } from '@/modules/auth';
import { IdentifierChip } from '@/shared/components/IdentifierChip';
import { Badge } from '@/shared/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Separator } from '@/shared/components/ui/separator';

const SURFACE_DETAILS = [
  { id: HTTP_SURFACES[0], path: 'GET /', auth: 'None (200 OK empty liveness probe)' },
  { id: HTTP_SURFACES[1], path: 'GET /admin/**', auth: 'Static SPA shell (same-origin)' },
  { id: HTTP_SURFACES[2], path: '/api/admin/**', auth: 'Session cookie + CSRF + RBAC (fail-closed 401)' },
  { id: HTTP_SURFACES[3], path: '/api/agent/**', auth: 'Hashed bearer token (isolated 401)' },
  { id: HTTP_SURFACES[4], path: '/aura/**', auth: 'Unauthenticated ESP32 OTA & diagnostics surface' },
] as const;

export function OverviewPage() {
  const { data: session } = useSession();

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Aura Console</h1>
          <Badge variant="secondary">v3.0 — All Phases Complete</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Signed in as {session?.user.name} ({session?.user.role}).
        </p>
      </header>

      <Separator />

      <section className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheckIcon className="size-4" />
              Five HTTP Surfaces
            </CardTitle>
            <CardDescription>Strict boundary separation enforced by the control plane.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {SURFACE_DETAILS.map((surface) => (
              <div key={surface.id} className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <code className="text-xs font-medium">{surface.path}</code>
                  <Badge variant="outline">{surface.id}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">{surface.auth}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>RBAC &amp; Identity Separation</CardTitle>
            <CardDescription>Server-authoritative capabilities and distinct unit identifiers.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              {USER_ROLES.map((role) => (
                <Badge key={role} variant="secondary">
                  {role}
                </Badge>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <IdentifierChip kind="publicDeviceId" value="AURS-000001" />
              <IdentifierChip kind="mac" value="aa:bb:cc:dd:ee:ff" />
            </div>
            <p className="text-xs text-muted-foreground">
              Session cookies use HttpOnly + SameSite=Strict with session-bound X-CSRF-Token headers. Zero tokens are
              ever persisted in localStorage.
            </p>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
