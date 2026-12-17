import type { LabelPrintJobDto, LabelTemplateDto } from '@aura/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { DownloadIcon, EyeIcon, TagIcon } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/shared/components/ui/alert';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { TableEmptyState } from '@/shared/components/TableEmptyState';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/components/ui/table';
import { adminFetch, ApiError } from '@/infrastructure/api/adminApi';

interface TemplatesResponse {
  items: LabelTemplateDto[];
  allowedVariables: string[];
}

export function LabelTemplatesPage() {
  const [previewSvg, setPreviewSvg] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string>('');

  const templatesQuery = useQuery({
    queryKey: ['label-templates'],
    queryFn: () => adminFetch<TemplatesResponse>('/label-templates'),
  });

  const printJobsQuery = useQuery({
    queryKey: ['label-print-jobs'],
    queryFn: () => adminFetch<{ items: LabelPrintJobDto[] }>('/label-print-jobs'),
  });

  const previewMutation = useMutation({
    mutationFn: (tpl: LabelTemplateDto) =>
      adminFetch<{ svg: string; variablesUsed: string[] }>('/label-studio/preview', {
        method: 'POST',
        body: JSON.stringify({ svgContent: tpl.svgContent }),
      }),
    onSuccess: (res, tpl) => {
      setPreviewTitle(`${tpl.name} (v${tpl.version})`);
      setPreviewSvg(res.svg);
    },
  });

  const templates = templatesQuery.data?.items ?? [];
  const allowedVars = templatesQuery.data?.allowedVariables ?? [];
  const printJobs = printJobsQuery.data?.items ?? [];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Label Studio &amp; Print Jobs</h1>
        <p className="text-sm text-muted-foreground">
          Versioned, XML-sanitized SVG label templates with offline Matter QR rendering and immutable print history.
        </p>
      </header>

      {allowedVars.length > 0 && (
        <Alert>
          <TagIcon />
          <AlertTitle>Allowlisted Template Variables</AlertTitle>
          <AlertDescription className="flex flex-wrap gap-1.5 pt-1">
            {allowedVars.map((v) => (
              <Badge key={v} variant="outline" className="font-mono text-xs">
                {`{{${v}}}`}
              </Badge>
            ))}
          </AlertDescription>
        </Alert>
      )}

      {previewMutation.error instanceof ApiError && (
        <Alert variant="destructive">
          <AlertTitle>Preview failed</AlertTitle>
          <AlertDescription>{previewMutation.error.message}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Label Templates</CardTitle>
          <CardDescription>
            Every template is parsed with an XML sanitizer before storage and rendered with XML-escaped metadata.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Template ID</TableHead>
                <TableHead>Version</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Size (mm)</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {templates.length === 0 ? (
                <TableEmptyState
                  colSpan={6}
                  title="No label templates found"
                  description="Versioned SVG label templates will appear here."
                />
              ) : (
                templates.map((tpl) => (
                  <TableRow key={tpl.id}>
                    <TableCell className="font-mono text-xs">{tpl.templateId}</TableCell>
                    <TableCell>v{tpl.version}</TableCell>
                    <TableCell>{tpl.name}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {tpl.widthMm} × {tpl.heightMm}
                    </TableCell>
                    <TableCell>
                      <Badge variant={tpl.status === 'active' ? 'default' : 'secondary'}>{tpl.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={previewMutation.isPending}
                        onClick={() => previewMutation.mutate(tpl)}
                      >
                        <EyeIcon data-icon="inline-start" />
                        Preview
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {previewSvg && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Sanitized Preview — {previewTitle}</CardTitle>
            <CardDescription>Rendered using standard Matter test fixture vector (MT:Y.K9042C00KA0648G00).</CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center rounded-md border bg-muted/30 p-6">
            <img
              alt={previewTitle}
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(previewSvg)}`}
              className="max-h-64 max-w-full rounded border bg-white p-2 shadow-sm"
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Print Job History</CardTitle>
          <CardDescription>Immutable print artifacts with SHA-256 digests and sandboxed SVG downloads.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Job ID</TableHead>
                <TableHead>Template</TableHead>
                <TableHead>Fixture</TableHead>
                <TableHead>SHA-256</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="text-right">Artifact</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {printJobs.length === 0 ? (
                <TableEmptyState
                  colSpan={6}
                  title="No label print jobs yet"
                  description="Rendered label SVG artifacts will be recorded here once printed."
                />
              ) : (
                printJobs.map((job) => (
                  <TableRow key={job.id}>
                    <TableCell className="font-mono text-xs">{job.id.slice(0, 8)}…</TableCell>
                    <TableCell className="font-mono text-xs">
                      {job.templateId} v{job.templateVersion}
                    </TableCell>
                    <TableCell>
                      {job.isTestFixture ? (
                        <Badge variant="destructive">Test fixture</Badge>
                      ) : (
                        <Badge variant="secondary">Production</Badge>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {job.artifactSha256.slice(0, 12)}…
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(job.createdAt).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild size="sm" variant="outline">
                        <a href={`/api/admin/label-print-jobs/${job.id}/artifact`} download>
                          <DownloadIcon data-icon="inline-start" />
                          SVG
                        </a>
                      </Button>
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
