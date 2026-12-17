import {
  DEVICE_HEALTH_STATUSES,
  type DeviceHealthStatus,
  type FleetHealthResponseDto,
} from '@aura/contracts';
import { useQuery } from '@tanstack/react-query';
import { ActivityIcon, ShieldAlertIcon } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/shared/components/ui/alert';
import { Badge } from '@/shared/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { TableEmptyState } from '@/shared/components/TableEmptyState';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/components/ui/table';
import { adminFetch } from '@/infrastructure/api/adminApi';

const STATUS_VARIANTS: Record<DeviceHealthStatus, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  healthy: 'default',
  warning: 'secondary',
  error: 'destructive',
  stale: 'outline',
  unknown: 'outline',
};

export function DiagnosticsPage() {
  const [healthFilter, setHealthFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const fleetQuery = useQuery({
    queryKey: ['diagnostics-fleet', healthFilter, search],
    queryFn: () => {
      const params = new URLSearchParams();
      if (healthFilter !== 'all') params.set('healthStatus', healthFilter);
      if (search.trim()) params.set('search', search.trim());
      const qs = params.toString();
      return adminFetch<FleetHealthResponseDto>(`/diagnostics/fleet${qs ? `?${qs}` : ''}`);
    },
  });

  const distribution = fleetQuery.data?.distribution ?? {
    healthy: 0,
    warning: 0,
    error: 0,
    stale: 0,
    unknown: 0,
  };
  const items = fleetQuery.data?.items ?? [];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Fleet Health &amp; Diagnostics</h1>
        <p className="text-sm text-muted-foreground">
          Derived fleet health across active devices based on ESP32 check-in telemetry and diagnostic events.
        </p>
      </header>

      <Alert>
        <ShieldAlertIcon />
        <AlertTitle>Unauthenticated Device Telemetry (Surface 5)</AlertTitle>
        <AlertDescription>
          Device check-ins arriving via <code>POST /aura/diagnostics</code> are unauthenticated by design and tagged{' '}
          <code>trustLevel: unauthenticated</code>. Future clock skew &gt;15 minutes is ignored for freshness.
        </AlertDescription>
      </Alert>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {DEVICE_HEALTH_STATUSES.map((status) => (
          <Card key={status}>
            <CardHeader className="pb-2">
              <CardDescription className="capitalize">{status}</CardDescription>
              <CardTitle className="flex items-center justify-between text-2xl">
                <span>{distribution[status]}</span>
                <Badge variant={STATUS_VARIANTS[status]}>{status}</Badge>
              </CardTitle>
            </CardHeader>
          </Card>
        ))}
      </section>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <CardTitle className="flex items-center gap-2">
                <ActivityIcon className="size-4" />
                Fleet Telemetry Status
              </CardTitle>
              <CardDescription>Filter devices by derived health state or search by public ID / firmware.</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                placeholder="Search public ID or firmware…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-56"
              />
              <Select value={healthFilter} onValueChange={setHealthFilter}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="all">All health states</SelectItem>
                    {DEVICE_HEALTH_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Public Device ID</TableHead>
                <TableHead>Health</TableHead>
                <TableHead>Freshness</TableHead>
                <TableHead>Firmware</TableHead>
                <TableHead>RSSI / Heap</TableHead>
                <TableHead>Reasons</TableHead>
                <TableHead>Last Check-in</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 ? (
                <TableEmptyState
                  colSpan={7}
                  title="No matching devices"
                  description="No active devices match the current health filter or search query."
                />
              ) : (
                items.map((item) => (
                  <TableRow key={item.deviceId}>
                    <TableCell className="font-mono text-xs">{item.publicDeviceId}</TableCell>
                    <TableCell>
                      <Badge variant={STATUS_VARIANTS[item.healthStatus]}>{item.healthStatus}</Badge>
                    </TableCell>
                    <TableCell className="text-xs capitalize text-muted-foreground">{item.freshness}</TableCell>
                    <TableCell className="font-mono text-xs">{item.firmwareVersion ?? '—'}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {item.rssiDbm !== null ? `${item.rssiDbm} dBm` : '—'} /{' '}
                      {item.freeHeapBytes !== null ? `${Math.round(item.freeHeapBytes / 1024)} KiB` : '—'}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {item.reasons.length > 0 ? item.reasons.join(', ') : '—'}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {item.reportedAt ? new Date(item.reportedAt).toLocaleString() : 'Never'}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
