import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/app/page-header';
import { DataTable, type Column } from '@/components/app/data-table';
import { api } from '@/lib/api';
import { formatBytes, formatHardwareRevision, formatNumber, formatRelativeTime } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import type { DeviceSummary } from '@/types/api';

/**
 * Device families discovered from the firmware tree.
 *
 * A "device" here is a directory under the firmware root, not a device record: the OTA server has no
 * registry of individual units (devices poll and are only known by the pairs they request). The page
 * says so explicitly rather than implying a fleet inventory it cannot produce.
 */
export function DevicesPage() {
  const devicesQuery = useQuery({ queryKey: ['devices'], queryFn: ({ signal }) => api.devices.list(signal) });
  const devices = devicesQuery.data?.items ?? [];

  const columns: Array<Column<DeviceSummary>> = [
    {
      id: 'device',
      header: 'Device',
      cell: device => <span className="font-medium">{device.device}</span>,
    },
    {
      id: 'revisions',
      header: 'Hardware revisions',
      cell: device =>
        device.revisions.length === 0 ? (
          <span className="text-sm text-muted-foreground">unversioned</span>
        ) : (
          <div className="flex flex-wrap gap-1">
            {device.revisions.map(revision => (
              <Badge key={revision} variant="outline">
                {formatHardwareRevision(revision)}
              </Badge>
            ))}
          </div>
        ),
    },
    {
      id: 'latest',
      header: 'Latest firmware',
      cell: device =>
        device.latest ? (
          <div className="space-y-0.5">
            <div className="font-mono text-xs break-anywhere">{device.latest.filename}</div>
            <div className="text-xs text-muted-foreground">
              rev {formatHardwareRevision(device.latest.hardwareRevision)} · {formatBytes(device.latest.size)} ·{' '}
              {formatRelativeTime(device.latest.modifiedAt)}
            </div>
          </div>
        ) : (
          <span className="text-sm text-muted-foreground">—</span>
        ),
    },
    {
      id: 'artifacts',
      header: 'Artifacts',
      className: 'text-right',
      cell: device => <span className="tabular-nums">{formatNumber(device.firmwareCount)}</span>,
    },
    {
      id: 'size',
      header: 'Total size',
      className: 'text-right',
      cell: device => <span className="tabular-nums">{formatBytes(device.totalBytes)}</span>,
    },
    {
      id: 'downloads',
      header: 'Downloads',
      className: 'text-right',
      cell: device => (
        <div className="space-y-0.5 text-right">
          <div className="tabular-nums">{formatNumber(device.downloads.downloadCount)}</div>
          {device.downloads.failedCount > 0 ? <div className="text-xs text-destructive">{formatNumber(device.downloads.failedCount)} failed</div> : null}
        </div>
      ),
    },
    {
      id: 'lastDownload',
      header: 'Last download',
      cell: device => <span className="text-sm text-muted-foreground">{formatRelativeTime(device.downloads.lastDownloadAt)}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Devices"
        description="Device families present in the firmware tree. Individual units are not tracked — the OTA endpoint only sees the device and revision it is asked for."
      />

      <DataTable
        columns={columns}
        rows={devices}
        rowKey={device => device.device}
        isLoading={devicesQuery.isPending}
        error={devicesQuery.error}
        onRetry={() => void devicesQuery.refetch()}
        emptyMessage="No firmware directories found. Add artifacts under firmwares/<device>/ to see them here."
        skeletonRows={3}
      />
    </div>
  );
}
