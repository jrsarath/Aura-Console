import type { DownloadDto, DownloadStatsDto, PaginatedResponse } from '@aura/contracts';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlertIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/shared/components/ui/alert';
import { Badge } from '@/shared/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { TableEmptyState } from '@/shared/components/TableEmptyState';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/components/ui/table';
import { adminFetch } from '@/infrastructure/api/adminApi';

export function DownloadsPage() {
  const downloadsQuery = useQuery({
    queryKey: ['downloads'],
    queryFn: () => adminFetch<PaginatedResponse<DownloadDto>>('/downloads'),
  });
  const statsQuery = useQuery({
    queryKey: ['downloads', 'stats'],
    queryFn: () => adminFetch<DownloadStatsDto>('/downloads/stats?days=30'),
  });

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Download logs</h1>
        <p className="text-sm text-muted-foreground">
          Last 30 days: {statsQuery.data?.total ?? 0} total ({statsQuery.data?.succeeded ?? 0} succeeded,{' '}
          {statsQuery.data?.failed ?? 0} failed).
        </p>
      </header>

      <Alert>
        <ShieldAlertIcon />
        <AlertTitle>Bytes served — not proof of install</AlertTitle>
        <AlertDescription>
          An HTTP 200 firmware download proves only that bytes were streamed on /aura/** — never that a specific unit
          flashed or booted the image.
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Recent downloads</CardTitle>
          <CardDescription>{downloadsQuery.data?.items.length ?? 0} records.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Namespace</TableHead>
                <TableHead>File</TableHead>
                <TableHead>Client IP</TableHead>
                <TableHead>Bytes</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(downloadsQuery.data?.items ?? []).length === 0 ? (
                <TableEmptyState
                  colSpan={6}
                  title="No firmware downloads yet"
                  description="Device OTA pulls and operator downloads will be logged here."
                />
              ) : (
                (downloadsQuery.data?.items ?? []).map((dl) => (
                <TableRow key={dl.id}>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(dl.createdAt).toLocaleString()}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{dl.device}</TableCell>
                  <TableCell className="font-mono text-xs">{dl.filename}</TableCell>
                  <TableCell className="font-mono text-xs">{dl.clientIp ?? '—'}</TableCell>
                  <TableCell className="font-mono text-xs">{dl.size?.toLocaleString() ?? '—'}</TableCell>
                  <TableCell>
                    <Badge variant={dl.status === 'success' ? 'secondary' : 'destructive'}>{dl.status}</Badge>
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
