import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, FileSignature, Loader2, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { DataTable, type Column } from '@/components/app/data-table';
import { FilterBar, SearchField, SelectField } from '@/components/app/filters';
import { Pagination } from '@/components/app/pagination';
import { CapabilityGate } from '@/components/app/capability-gate';
import { ErrorPanel } from '@/components/app/states';
import { SignFirmwareDialog } from '@/features/firmwares/sign-firmware-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatBytes, formatDateTime, formatHardwareRevision, shortenMiddle } from '@/lib/format';
import type { FirmwareRecord } from '@/types/api';

const PAGE_SIZE = 25;

/**
 * Firmware inventory with the two operator actions that are safe today: download an artifact, and sign
 * it. Upload and delete are not implemented server-side yet, so no control is offered for them —
 * a disabled button would only raise the question of why it is disabled.
 */
export function FirmwaresPage() {
  const [page, setPage] = useState(1);
  const [device, setDevice] = useState('');
  const [search, setSearch] = useState('');
  const [signing, setSigning] = useState<FirmwareRecord | null>(null);

  const debouncedSearch = useDebouncedValue(search, 300);

  const deviceOptions = useQuery({ queryKey: ['devices'], queryFn: ({ signal }) => api.devices.list(signal) });

  const listQuery = useQuery({
    queryKey: ['firmwares', { page, device, search: debouncedSearch }],
    queryFn: ({ signal }) =>
      api.firmwares.list({ page, pageSize: PAGE_SIZE, device: device || undefined, search: debouncedSearch || undefined }, signal),
  });

  const [downloadError, setDownloadError] = useState<string | null>(null);

  const downloadMutation = useMutation({
    mutationFn: ({ id, filename }: { id: string; filename: string }) => api.firmwares.download(id, filename),
    onMutate: () => setDownloadError(null),
    onError: error => setDownloadError(errorMessage(error)),
  });

  const columns: Array<Column<FirmwareRecord>> = [
    {
      id: 'filename',
      header: 'File',
      cell: firmware => (
        <div className="space-y-0.5">
          <div className="font-mono text-xs break-anywhere">{firmware.filename}</div>
          <div className="text-xs text-muted-foreground">{firmware.relativePath}</div>
        </div>
      ),
    },
    {
      id: 'device',
      header: 'Device / revision',
      cell: firmware => (
        <div className="space-y-1">
          <div className="text-sm">{firmware.device}</div>
          <Badge variant="outline">{formatHardwareRevision(firmware.hardwareRevision)}</Badge>
        </div>
      ),
    },
    {
      id: 'size',
      header: 'Size',
      className: 'text-right',
      cell: firmware => <span className="tabular-nums">{formatBytes(firmware.size)}</span>,
    },
    {
      id: 'modified',
      header: 'Modified',
      cell: firmware => <span className="whitespace-nowrap text-sm text-muted-foreground">{formatDateTime(firmware.modifiedAt)}</span>,
    },
    {
      id: 'signature',
      header: 'Signature',
      cell: firmware =>
        firmware.signature ? (
          <div className="space-y-1" title={`${firmware.signature.artifactSha256}\n${firmware.signature.keyFingerprint}`}>
            <Badge className="gap-1 bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              Signed
            </Badge>
            <div className="font-mono text-xs text-muted-foreground">{shortenMiddle(firmware.signature.keyFingerprint, 14, 6)}</div>
          </div>
        ) : (
          <Badge variant="outline" className="text-muted-foreground">
            Unsigned
          </Badge>
        ),
    },
    {
      id: 'actions',
      header: '',
      className: 'text-right',
      cell: firmware => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="gap-1"
            onClick={() => downloadMutation.mutate({ id: firmware.id, filename: firmware.filename })}
            disabled={downloadMutation.isPending && downloadMutation.variables?.id === firmware.id}
          >
            {downloadMutation.isPending && downloadMutation.variables?.id === firmware.id ? (
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3 w-3" aria-hidden="true" />
            )}
            Download
          </Button>

          <CapabilityGate capability="signing:sign">
            <Button variant="outline" size="sm" className="gap-1" onClick={() => setSigning(firmware)}>
              <FileSignature className="h-3 w-3" aria-hidden="true" />
              Sign
            </Button>
          </CapabilityGate>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Firmware"
        description="Artifacts in the firmware tree. “Latest” per device and revision is what the /aura endpoint serves to devices."
      />

      <FilterBar>
        <SelectField
          id="device-filter"
          label="Device"
          value={device}
          // Resetting the page in the handler rather than in an effect avoids a second render pass
          // and keeps "page 3 of a 1-page result" from being requestable.
          onChange={value => {
            setDevice(value);
            setPage(1);
          }}
          options={[{ value: '', label: 'All devices' }, ...(deviceOptions.data?.items ?? []).map(item => ({ value: item.device, label: item.device }))]}
        />
        <SearchField
          id="firmware-search"
          label="Search"
          value={search}
          onChange={value => {
            setSearch(value);
            setPage(1);
          }}
          placeholder="filename or path"
        />
      </FilterBar>

      {downloadError ? <ErrorPanel error={new Error(downloadError)} title="Download failed" /> : null}

      <DataTable
        columns={columns}
        rows={listQuery.data?.items}
        rowKey={firmware => firmware.id}
        isLoading={listQuery.isPending}
        error={listQuery.error}
        onRetry={() => void listQuery.refetch()}
        emptyMessage="No firmware matches these filters."
        footer={<Pagination page={listQuery.data} onChange={setPage} noun="artifacts" />}
      />

      <SignFirmwareDialog
        firmware={signing}
        open={signing !== null}
        onOpenChange={open => {
          if (!open) setSigning(null);
        }}
      />
    </div>
  );
}
