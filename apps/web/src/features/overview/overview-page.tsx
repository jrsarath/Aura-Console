import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Boxes, Download, HardDrive, Smartphone } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { ErrorPanel } from '@/components/app/states';
import { StatusBadge } from '@/components/app/filters';
import { CopyButton } from '@/components/app/copy-button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatBytes, formatNumber, formatRelativeTime, shortenMiddle } from '@/lib/format';

/**
 * Landing view: what the fleet looks like right now, and what happened most recently.
 *
 * Every figure comes from an endpoint an operator could have reached from the section it summarises,
 * so there is no second source of truth to drift.
 */
export function OverviewPage() {
  const devicesQuery = useQuery({ queryKey: ['devices'], queryFn: ({ signal }) => api.devices.list(signal) });
  const firmwareQuery = useQuery({ queryKey: ['firmwares', 'overview'], queryFn: ({ signal }) => api.firmwares.list({ pageSize: 100 }, signal) });
  const statsQuery = useQuery({ queryKey: ['downloads', 'stats', 30], queryFn: ({ signal }) => api.downloads.stats(30, signal) });
  const recentQuery = useQuery({ queryKey: ['downloads', 'recent'], queryFn: ({ signal }) => api.downloads.list({ pageSize: 8 }, signal) });

  const stats = statsQuery.data;
  const devices = devicesQuery.data?.items ?? [];
  const firmware = firmwareQuery.data;

  const summaryLoading = devicesQuery.isPending || firmwareQuery.isPending || statsQuery.isPending;

  return (
    <div className="space-y-6">
      <PageHeader title="Overview" description="Firmware distribution across the fleet, and the last 30 days of download activity." />

      {devicesQuery.isError ? <ErrorPanel error={devicesQuery.error} onRetry={() => void devicesQuery.refetch()} /> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="Devices"
          icon={<Smartphone className="h-4 w-4" aria-hidden="true" />}
          value={summaryLoading ? null : formatNumber(devices.length)}
          hint={devices.length > 0 ? devices.map(device => device.device).join(', ') : 'No firmware published yet'}
        />
        <SummaryCard
          title="Firmware artifacts"
          icon={<HardDrive className="h-4 w-4" aria-hidden="true" />}
          value={summaryLoading ? null : formatNumber(firmware?.total ?? 0)}
          hint={firmware ? `${formatBytes(firmware.items.reduce((sum, item) => sum + item.size, 0))} across ${firmware.total} file(s)` : undefined}
        />
        <SummaryCard
          title="Downloads (30d)"
          icon={<Download className="h-4 w-4" aria-hidden="true" />}
          value={summaryLoading ? null : formatNumber(stats?.totals.total ?? 0)}
          hint={stats ? `${formatNumber(stats.totals.uniqueClientIps)} unique client address(es)` : undefined}
        />
        <SummaryCard
          title="Failed downloads (30d)"
          icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
          value={summaryLoading ? null : formatNumber(stats?.totals.failed ?? 0)}
          hint={stats && stats.totals.total > 0 ? `${Math.round((stats.totals.failed / stats.totals.total) * 100)}% of requests` : 'No requests recorded'}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Devices</CardTitle>
            <CardDescription>What each device family is currently being offered.</CardDescription>
          </CardHeader>
          <CardContent>
            {devicesQuery.isPending ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : devices.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No firmware has been published yet.</p>
            ) : (
              <div className="space-y-3">
                {devices.map(device => (
                  <div key={device.device} className="flex items-start justify-between gap-3 rounded-md border p-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Boxes className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                        <Link to="/devices" className="font-medium hover:underline">
                          {device.device}
                        </Link>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {device.latest ? (
                          <>
                            Latest: <span className="font-mono">{device.latest.filename}</span>
                            {device.latest.hardwareRevision ? ` · rev ${device.latest.hardwareRevision}` : ''}
                          </>
                        ) : (
                          'No artifacts'
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatNumber(device.downloads.downloadCount)} downloads · last {formatRelativeTime(device.downloads.lastDownloadAt)}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {device.firmwareCount} file{device.firmwareCount === 1 ? '' : 's'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Most requested firmware (30d)</CardTitle>
            <CardDescription>Where the traffic is concentrated.</CardDescription>
          </CardHeader>
          <CardContent>
            {statsQuery.isPending ? (
              <div className="space-y-2">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : !stats || stats.topFirmwares.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No downloads recorded in this window.</p>
            ) : (
              <div className="space-y-2">
                {stats.topFirmwares.map(entry => (
                  <div key={entry.key} className="flex items-center justify-between gap-3 text-sm">
                    <span className="truncate font-mono text-xs" title={entry.key}>
                      {entry.key}
                    </span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{formatNumber(entry.count)}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent downloads</CardTitle>
          <CardDescription>The newest requests logged by the OTA endpoint.</CardDescription>
        </CardHeader>
        <CardContent>
          {recentQuery.isError ? (
            <ErrorPanel error={recentQuery.error} onRetry={() => void recentQuery.refetch()} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Device</TableHead>
                  <TableHead>Firmware</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead>Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentQuery.isPending ? (
                  <TableRow>
                    <TableCell colSpan={5}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  </TableRow>
                ) : !recentQuery.data || recentQuery.data.items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                      No downloads have been recorded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  recentQuery.data.items.map(download => (
                    <TableRow key={download.id}>
                      <TableCell className="whitespace-nowrap text-sm">{formatRelativeTime(download.createdAt)}</TableCell>
                      <TableCell className="text-sm">{download.device}</TableCell>
                      <TableCell className="font-mono text-xs">
                        <div className="flex items-center gap-1">
                          <span className="break-anywhere" title={download.filename}>
                            {shortenMiddle(download.filename, 20, 10)}
                          </span>
                          <CopyButton value={download.filename} label="" className="sr-only" />
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{download.clientIp ?? '—'}</TableCell>
                      <TableCell>
                        <StatusBadge status={download.status} />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function SummaryCard({ title, icon, value, hint }: { title: string; icon: React.ReactNode; value: string | null; hint?: string }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <span className="text-muted-foreground">{icon}</span>
      </CardHeader>
      <CardContent>
        {value === null ? <Skeleton className="h-7 w-16" /> : <div className="text-2xl font-semibold tabular-nums">{value}</div>}
        {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  );
}
