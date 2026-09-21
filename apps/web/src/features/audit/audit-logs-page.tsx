import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Lock, ShieldAlert } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { DataTable, type Column } from '@/components/app/data-table';
import { DateField, FilterBar, SearchField, SelectField, StatusBadge } from '@/components/app/filters';
import { Pagination } from '@/components/app/pagination';
import { ErrorPanel } from '@/components/app/states';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { ApiError, api } from '@/lib/api';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import type { AuditLogRecord } from '@/types/api';

const PAGE_SIZE = 25;

/**
 * Operator audit trail (administrators only).
 *
 * The API refuses this endpoint to non-admins, so the screen shows a specific explanation for a 403
 * rather than a generic failure — otherwise a viewer following a stale link would think the dashboard
 * was broken.
 */

const AUDIT_ACTIONS = [
  'auth.login.success',
  'auth.login.failure',
  'auth.login.locked',
  'auth.logout',
  'auth.password.change',
  'auth.session.revoke',
  'authz.denied',
  'user.create',
  'user.update',
  'user.password.reset',
  'firmware.download',
  'firmware.sign',
  'firmware.verify',
];

export function AuditLogsPage() {
  const [page, setPage] = useState(1);
  const [actor, setActor] = useState('');
  const [action, setAction] = useState('');
  const [result, setResult] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const debouncedActor = useDebouncedValue(actor, 300);

  const auditQuery = useQuery({
    queryKey: ['audit-logs', { page, actor: debouncedActor, action, result, from, to }],
    queryFn: ({ signal }) =>
      api.auditLogs.list(
        {
          page,
          pageSize: PAGE_SIZE,
          actor: debouncedActor || undefined,
          action: action || undefined,
          result: result || undefined,
          from: from ? new Date(`${from}T00:00:00.000Z`).toISOString() : undefined,
          to: to ? new Date(`${to}T23:59:59.999Z`).toISOString() : undefined,
        },
        signal,
      ),
    retry: false,
  });

  const forbidden = auditQuery.error instanceof ApiError && auditQuery.error.isForbidden;

  const columns: Array<Column<AuditLogRecord>> = [
    {
      id: 'when',
      header: 'When',
      cell: log => (
        <div className="space-y-0.5">
          <div className="whitespace-nowrap text-sm">{formatDateTime(log.createdAt)}</div>
          <div className="text-xs text-muted-foreground">{formatRelativeTime(log.createdAt)}</div>
        </div>
      ),
    },
    {
      id: 'actor',
      header: 'Operator',
      cell: log => (
        <div className="space-y-0.5">
          <div className="text-sm">{log.actorEmail ?? 'system'}</div>
          {log.ip ? <div className="font-mono text-xs text-muted-foreground">{log.ip}</div> : null}
        </div>
      ),
    },
    {
      id: 'action',
      header: 'Action',
      cell: log => (
        <div className="space-y-1">
          <Badge variant="outline" className="font-mono text-xs">
            {log.action}
          </Badge>
          {log.targetId ? (
            <div className="max-w-[22rem] truncate font-mono text-xs text-muted-foreground" title={log.targetId}>
              {log.targetType ? `${log.targetType}: ` : ''}
              {log.targetId}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      id: 'result',
      header: 'Result',
      cell: log => <StatusBadge status={log.result} />,
    },
    {
      id: 'request',
      header: 'Request',
      cell: log => (
        <div className="space-y-0.5">
          <div className="font-mono text-xs text-muted-foreground">{log.requestId ?? '—'}</div>
          {Object.keys(log.metadata ?? {}).length > 0 ? (
            <details className="text-xs">
              <summary className="cursor-pointer text-muted-foreground">details</summary>
              <pre className="mt-1 max-w-[28rem] overflow-auto rounded bg-muted/50 p-2 font-mono text-xs">{JSON.stringify(log.metadata, null, 2)}</pre>
            </details>
          ) : null}
        </div>
      ),
    },
  ];

  if (forbidden) {
    return (
      <div className="space-y-6">
        <PageHeader title="Audit log" />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="h-4 w-4" aria-hidden="true" />
              Administrators only
            </CardTitle>
            <CardDescription>
              The audit trail records every operator&apos;s activity, including their source address, so it is restricted to administrators. Ask an
              administrator if you need an extract.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit log"
        description="Every sign-in and every change made through the dashboard, in reverse order. Entries are append-only."
      />

      <FilterBar>
        <SearchField
          id="audit-actor"
          label="Operator"
          value={actor}
          onChange={value => {
            setActor(value);
            setPage(1);
          }}
          placeholder="email"
        />
        <SelectField
          id="audit-action"
          label="Action"
          value={action}
          onChange={value => {
            setAction(value);
            setPage(1);
          }}
          options={[{ value: '', label: 'Any action' }, ...AUDIT_ACTIONS.map(value => ({ value, label: value }))]}
        />
        <SelectField
          id="audit-result"
          label="Result"
          value={result}
          onChange={value => {
            setResult(value);
            setPage(1);
          }}
          options={[
            { value: '', label: 'Any result' },
            { value: 'success', label: 'Success' },
            { value: 'failure', label: 'Failure' },
          ]}
        />
        <DateField
          id="audit-from"
          label="From"
          value={from}
          onChange={value => {
            setFrom(value);
            setPage(1);
          }}
        />
        <DateField
          id="audit-to"
          label="To"
          value={to}
          onChange={value => {
            setTo(value);
            setPage(1);
          }}
        />
      </FilterBar>

      {auditQuery.isError ? (
        <ErrorPanel error={auditQuery.error} title="Could not load the audit log" onRetry={() => void auditQuery.refetch()} />
      ) : (
        <DataTable
          columns={columns}
          rows={auditQuery.data?.items}
          rowKey={log => log.id}
          isLoading={auditQuery.isPending}
          emptyMessage="No activity matches these filters."
          footer={<Pagination page={auditQuery.data} onChange={setPage} noun="entries" />}
        />
      )}

      <AuditNote />
    </div>
  );
}

/** Small reminder of what this screen can and cannot prove. */
function AuditNote() {
  return (
    <div className="flex items-start gap-2 rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <p>
        Records are append-only through the application, but they live in the same database as the rest of the data. Genuine tamper-evidence would
        require a write-once store, which is not implemented.
      </p>
    </div>
  );
}
