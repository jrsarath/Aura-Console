import type { AuditLogDto, PaginatedResponse } from '@aura/contracts';
import { useQuery } from '@tanstack/react-query';
import { DownloadIcon } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';
import { TableEmptyState } from '@/shared/components/TableEmptyState';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/components/ui/table';
import { adminFetch, downloadAdminBlob } from '@/infrastructure/api/adminApi';

export function AuditLogsPage() {
  const [actorFilter, setActorFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');

  const queryParams = new URLSearchParams();
  if (actorFilter.trim()) queryParams.set('actor', actorFilter.trim());
  if (actionFilter.trim()) queryParams.set('action', actionFilter.trim());
  const qs = queryParams.toString();

  const auditQuery = useQuery({
    queryKey: ['audit-logs', actorFilter, actionFilter],
    queryFn: () => adminFetch<PaginatedResponse<AuditLogDto>>(`/audit-logs${qs ? `?${qs}` : ''}`),
  });

  const handleExport = (format: 'csv' | 'ndjson') => {
    const exportParams = new URLSearchParams(queryParams);
    exportParams.set('format', format);
    void downloadAdminBlob(`/audit-logs/export?${exportParams.toString()}`, `aura-audit.${format}`);
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Audit log</h1>
          <p className="text-sm text-muted-foreground">
            Append-only operational trail. Sensitive fields are stripped before persistence.
          </p>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => handleExport('csv')}>
            <DownloadIcon data-icon="inline-start" />
            Export CSV
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => handleExport('ndjson')}>
            <DownloadIcon data-icon="inline-start" />
            Export NDJSON
          </Button>
        </div>
      </header>

      <div className="flex flex-wrap gap-3">
        <Input
          className="max-w-xs"
          placeholder="Filter by actor email…"
          value={actorFilter}
          onChange={(e) => setActorFilter(e.target.value)}
        />
        <Input
          className="max-w-xs"
          placeholder="Filter by action (e.g. auth.login)…"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Events</CardTitle>
          <CardDescription>Showing latest {auditQuery.data?.items.length ?? 0} entries.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Result</TableHead>
                <TableHead>Target</TableHead>
                <TableHead>Request ID</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(auditQuery.data?.items ?? []).length === 0 ? (
                <TableEmptyState
                  colSpan={6}
                  title="No audit log entries"
                  description="Administrative and agent mutations will appear here automatically."
                />
              ) : (
                (auditQuery.data?.items ?? []).map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(entry.createdAt).toLocaleString()}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{entry.actorEmail ?? entry.actorType}</TableCell>
                  <TableCell className="font-mono text-xs">{entry.action}</TableCell>
                  <TableCell>
                    <Badge variant={entry.result === 'success' ? 'secondary' : 'destructive'}>{entry.result}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {entry.targetType ? `${entry.targetType}:${entry.targetId ?? ''}` : '—'}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {entry.requestId ?? '—'}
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
