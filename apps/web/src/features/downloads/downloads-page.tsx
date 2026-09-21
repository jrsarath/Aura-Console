import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/app/page-header';
import { DataTable, type Column } from '@/components/app/data-table';
import { DateField, FilterBar, SearchField, SelectField, StatusBadge } from '@/components/app/filters';
import { Pagination } from '@/components/app/pagination';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { api } from '@/lib/api';
import { formatBytes, formatDateTime, formatNumber, formatRelativeTime } from '@/lib/format';
import type { DownloadRecord } from '@/types/api';

const PAGE_SIZE = 25;

/**
 * Download log.
 *
 * This is the record of what devices actually fetched, written by the OTA endpoint on every request.
 * Client addresses are shown because they are the primary way to tell one fleet site from another
 * during an incident; the audit log, which is admin-only, is where operator identity lives.
 */
export function DownloadsPage() {
  const [page, setPage] = useState(1);
  const [device, setDevice] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const debouncedSearch = useDebouncedValue(search, 300);

  const deviceOptions = useQuery({ queryKey: ['devices'], queryFn: ({ signal }) => api.devices.list(signal) });
  const statsQuery = useQuery({ queryKey: ['downloads', 'stats', 30], queryFn: ({ signal }) => api.downloads.stats(30, signal) });

  const listQuery = useQuery({
    queryKey: ['downloads', { page, device, status, search: debouncedSearch, from, to }],
    queryFn: ({ signal }) =>
      api.downloads.list(
        {
          page,
          pageSize: PAGE_SIZE,
          device: device || undefined,
          status: status || undefined,
          search: debouncedSearch || undefined,
          from: from ? new Date(`${from}T00:00:00.000Z`).toISOString() : undefined,
          to: to ? new Date(`${to}T23:59:59.999Z`).toISOString() : undefined,
        },
        signal,
      ),
  });

  const columns: Array<Column<DownloadRecord>> = [
    {
      id: 'when',
      header: 'When',
      cell: download => (
        <div className="space-y-0.5">
          <div className="whitespace-nowrap text-sm">{formatDateTime(download.createdAt)}</div>
          <div className="text-xs text-muted-foreground">{formatRelativeTime(download.createdAt)}</div>
        </div>
      ),
    },
    {
      id: 'device',
      header: 'Device / rev',
      cell: download => (
        <div className="space-y-0.5">
          <div className="text-sm">{download.device}</div>
          <div className="text-xs text-muted-foreground">{download.hardwareRevision ?? 'unversioned'}</div>
        </div>
      ),
    },
    {
      id: 'filename',
      header: 'Firmware',
      cell: download => <span className="font-mono text-xs break-anywhere">{download.filename}</span>,
    },
    {
      id: 'client',
      header: 'Client',
      cell: download => (
        <div className="space-y-0.5">
          <div className="font-mono text-xs">{download.clientIp ?? '—'}</div>
          {download.userAgent ? (
            <div className="max-w-[22rem] truncate text-xs text-muted-foreground" title={download.userAgent}>
              {download.userAgent}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      id: 'size',
      header: 'Size',
      className: 'text-right',
      cell: download => <span className="tabular-nums text-sm">{formatBytes(download.size)}</span>,
    },
    {
      id: 'status',
      header: 'Result',
      cell: download => (
        <div className="space-y-1">
          <StatusBadge status={download.status} />
          {download.errorMessage ? <div className="text-xs text-destructive break-anywhere">{download.errorMessage}</div> : null}
        </div>
      ),
    },
  ];

  const stats = statsQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader title="Download logs" description="Every firmware request the OTA endpoint served, with the client it came from." />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Requests (30d)</CardTitle>
          </CardHeader>
          <CardContent>
            {statsQuery.isPending ? <Skeleton className="h-7 w-16" /> : <div className="text-2xl font-semibold tabular-nums">{formatNumber(stats?.totals.total ?? 0)}</div>}
            <p className="mt-1 text-xs text-muted-foreground">
              {stats ? `${formatNumber(stats.totals.uniqueDevices)} device(s), ${formatNumber(stats.totals.uniqueClientIps)} client address(es)` : ''}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Failures (30d)</CardTitle>
          </CardHeader>
          <CardContent>
            {statsQuery.isPending ? (
              <Skeleton className="h-7 w-16" />
            ) : (
              <div className="text-2xl font-semibold tabular-nums">{formatNumber(stats?.totals.failed ?? 0)}</div>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              {stats && stats.totals.total > 0 ? `${Math.round((stats.totals.failed / stats.totals.total) * 100)}% of requests` : 'No requests recorded'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Daily volume</CardTitle>
            <CardDescription className="text-xs">Last 14 days</CardDescription>
          </CardHeader>
          <CardContent>
            <DailyBars daily={stats?.daily ?? []} />
          </CardContent>
        </Card>
      </div>

      <FilterBar>
        <SelectField
          id="downloads-device"
          label="Device"
          value={device}
          onChange={value => {
            setDevice(value);
            setPage(1);
          }}
          options={[{ value: '', label: 'All devices' }, ...(deviceOptions.data?.items ?? []).map(item => ({ value: item.device, label: item.device }))]}
        />
        <SelectField
          id="downloads-status"
          label="Result"
          value={status}
          onChange={value => {
            setStatus(value);
            setPage(1);
          }}
          options={[
            { value: '', label: 'Any result' },
            { value: 'success', label: 'Success' },
            { value: 'failed', label: 'Failed' },
          ]}
        />
        <SearchField
          id="downloads-search"
          label="Search"
          value={search}
          onChange={value => {
            setSearch(value);
            setPage(1);
          }}
          placeholder="file, IP or user agent"
        />
        <DateField
          id="downloads-from"
          label="From"
          value={from}
          onChange={value => {
            setFrom(value);
            setPage(1);
          }}
        />
        <DateField
          id="downloads-to"
          label="To"
          value={to}
          onChange={value => {
            setTo(value);
            setPage(1);
          }}
        />
      </FilterBar>

      <DataTable
        columns={columns}
        rows={listQuery.data?.items}
        rowKey={download => download.id}
        isLoading={listQuery.isPending}
        error={listQuery.error}
        onRetry={() => void listQuery.refetch()}
        emptyMessage="No downloads match these filters."
        footer={<Pagination page={listQuery.data} onChange={setPage} noun="downloads" />}
      />
    </div>
  );
}

/**
 * Dependency-free bar chart of daily volume. A charting library is not justified for fourteen
 * rectangles, and this keeps the bundle (and the CSP surface) small.
 */
function DailyBars({ daily }: { daily: Array<{ date: string; success: number; failed: number }> }) {
  const recent = daily.slice(-14);

  if (recent.length === 0) {
    return <p className="py-2 text-xs text-muted-foreground">No activity in this window.</p>;
  }

  const max = Math.max(...recent.map(day => day.success + day.failed), 1);

  return (
    <ul className="flex h-16 items-end gap-1" aria-label="Daily download volume">
      {recent.map(day => {
        const total = day.success + day.failed;
        const heightPercent = Math.max(4, Math.round((total / max) * 100));

        return (
          <li key={day.date} className="flex-1" title={`${day.date}: ${total} request(s), ${day.failed} failed`}>
            <div className="flex h-16 w-full flex-col justify-end">
              <div className="w-full rounded-sm bg-primary/80" style={{ height: `${heightPercent}%` }} />
            </div>
            <span className="sr-only">
              {day.date}: {total} requests, {day.failed} failed
            </span>
          </li>
        );
      })}
    </ul>
  );
}
