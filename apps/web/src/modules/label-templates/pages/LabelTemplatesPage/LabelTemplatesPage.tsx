import type { LabelPrintJobDto, LabelTemplateDto, LabelTemplateStatus } from '@aura/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DownloadIcon, EyeIcon, PencilIcon, PlusIcon, TagIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/shared/components/ui/alert';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { TableEmptyState } from '@/shared/components/TableEmptyState';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/components/ui/table';
import { Can } from '@/modules/auth';
import { adminFetch, ApiError } from '@/infrastructure/api/adminApi';

const DEFAULT_SVG_TEMPLATE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="50mm" height="25mm">
  <rect width="200" height="100" fill="#ffffff" />
  <text x="12" y="28" font-family="monospace" font-size="12" fill="#111111">{{publicDeviceId}}</text>
  <text x="12" y="48" font-family="monospace" font-size="10" fill="#444444">{{manualPairingCode}}</text>
</svg>`;

interface TemplatesResponse {
  items: LabelTemplateDto[];
  allowedVariables: string[];
}

export function LabelTemplatesPage() {
  const queryClient = useQueryClient();
  const [previewSvg, setPreviewSvg] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string>('');

  const [createOpen, setCreateOpen] = useState(false);
  const [templateId, setTemplateId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [widthMm, setWidthMm] = useState('50');
  const [heightMm, setHeightMm] = useState('25');
  const [svgContent, setSvgContent] = useState(DEFAULT_SVG_TEMPLATE);

  const [editTarget, setEditTarget] = useState<LabelTemplateDto | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editWidthMm, setEditWidthMm] = useState('50');
  const [editHeightMm, setEditHeightMm] = useState('25');
  const [editSvgContent, setEditSvgContent] = useState('');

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

  const createMutation = useMutation({
    mutationFn: () =>
      adminFetch<LabelTemplateDto>('/label-templates', {
        method: 'POST',
        body: JSON.stringify({
          templateId: templateId.trim(),
          name: name.trim(),
          description: description.trim() || undefined,
          widthMm: Number.parseFloat(widthMm),
          heightMm: Number.parseFloat(heightMm),
          svgContent,
        }),
      }),
    onSuccess: () => {
      setCreateOpen(false);
      setTemplateId('');
      setName('');
      setDescription('');
      setWidthMm('50');
      setHeightMm('25');
      setSvgContent(DEFAULT_SVG_TEMPLATE);
      void queryClient.invalidateQueries({ queryKey: ['label-templates'] });
    },
  });

  const publishVersionMutation = useMutation({
    mutationFn: () => {
      if (!editTarget) {
        throw new Error('No template selected');
      }
      return adminFetch<LabelTemplateDto>(`/label-templates/${encodeURIComponent(editTarget.templateId)}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editName.trim(),
          description: editDescription.trim() || undefined,
          widthMm: Number.parseFloat(editWidthMm),
          heightMm: Number.parseFloat(editHeightMm),
          svgContent: editSvgContent,
        }),
      });
    },
    onSuccess: () => {
      setEditTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['label-templates'] });
    },
  });

  const statusMutation = useMutation({
    mutationFn: (vars: { id: string; status: LabelTemplateStatus }) =>
      adminFetch<LabelTemplateDto>(`/label-templates/${vars.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: vars.status }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['label-templates'] });
    },
  });

  const openEditDialog = (tpl: LabelTemplateDto) => {
    setEditTarget(tpl);
    setEditName(tpl.name);
    setEditDescription(tpl.description ?? '');
    setEditWidthMm(String(tpl.widthMm));
    setEditHeightMm(String(tpl.heightMm));
    setEditSvgContent(tpl.svgContent);
    publishVersionMutation.reset();
  };

  const handleCreateSubmit = (event: FormEvent) => {
    event.preventDefault();
    createMutation.mutate();
  };

  const handleEditSubmit = (event: FormEvent) => {
    event.preventDefault();
    publishVersionMutation.mutate();
  };

  const templates = templatesQuery.data?.items ?? [];
  const allowedVars = templatesQuery.data?.allowedVariables ?? [];
  const printJobs = printJobsQuery.data?.items ?? [];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Label Studio &amp; Print Jobs</h1>
          <p className="text-sm text-muted-foreground">
            Versioned, XML-sanitized SVG label templates with offline Matter QR rendering and immutable print history.
          </p>
        </div>
        <Can capability="label-templates:write">
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            New template
          </Button>
        </Can>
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

      {statusMutation.error instanceof ApiError && (
        <Alert variant="destructive">
          <AlertTitle>Status update failed</AlertTitle>
          <AlertDescription>{statusMutation.error.message}</AlertDescription>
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
                      <div className="flex justify-end gap-2">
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
                        <Can capability="label-templates:write">
                          <Button type="button" size="sm" variant="outline" onClick={() => openEditDialog(tpl)}>
                            <PencilIcon data-icon="inline-start" />
                            New version
                          </Button>
                          {tpl.status !== 'active' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={statusMutation.isPending}
                              onClick={() => statusMutation.mutate({ id: tpl.id, status: 'active' })}
                            >
                              Activate
                            </Button>
                          )}
                          {tpl.status !== 'retired' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              disabled={statusMutation.isPending}
                              onClick={() => statusMutation.mutate({ id: tpl.id, status: 'retired' })}
                            >
                              Retire
                            </Button>
                          )}
                        </Can>
                      </div>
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

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>New label template</DialogTitle>
            <DialogDescription>
              Template ID must be lowercase alphanumeric/hyphens (e.g. box-label-50x25). SVG is XML-sanitized on save.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSubmit} className="flex flex-col gap-4">
            {createMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Unable to create template</AlertTitle>
                <AlertDescription>
                  {createMutation.error instanceof ApiError ? createMutation.error.message : 'Creation failed.'}
                </AlertDescription>
              </Alert>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="tpl-id">Template ID</Label>
                <Input
                  id="tpl-id"
                  required
                  placeholder="box-label-50x25"
                  value={templateId}
                  onChange={(e) => setTemplateId(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="tpl-name">Name</Label>
                <Input
                  id="tpl-name"
                  required
                  placeholder="Box Label 50×25mm"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-2 sm:col-span-1">
                <Label htmlFor="tpl-width">Width (mm)</Label>
                <Input
                  id="tpl-width"
                  type="number"
                  min={5}
                  max={500}
                  step="0.5"
                  required
                  value={widthMm}
                  onChange={(e) => setWidthMm(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2 sm:col-span-1">
                <Label htmlFor="tpl-height">Height (mm)</Label>
                <Input
                  id="tpl-height"
                  type="number"
                  min={5}
                  max={500}
                  step="0.5"
                  required
                  value={heightMm}
                  onChange={(e) => setHeightMm(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2 sm:col-span-1">
                <Label htmlFor="tpl-desc">Description</Label>
                <Input id="tpl-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="tpl-svg">SVG markup</Label>
              <textarea
                id="tpl-svg"
                required
                className="min-h-40 w-full rounded-md border bg-background p-3 font-mono text-xs"
                value={svgContent}
                onChange={(e) => setSvgContent(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Creating…' : 'Create template'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editTarget !== null} onOpenChange={(next) => (!next ? setEditTarget(null) : undefined)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Publish new version of {editTarget?.templateId}</DialogTitle>
            <DialogDescription>
              Templates are versioned non-destructively. Saving creates v{(editTarget?.version ?? 0) + 1}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="flex flex-col gap-4">
            {publishVersionMutation.isError && (
              <Alert variant="destructive">
                <AlertTitle>Unable to publish template version</AlertTitle>
                <AlertDescription>
                  {publishVersionMutation.error instanceof ApiError
                    ? publishVersionMutation.error.message
                    : 'Update failed.'}
                </AlertDescription>
              </Alert>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="edit-tpl-name">Name</Label>
                <Input
                  id="edit-tpl-name"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="edit-tpl-desc">Description</Label>
                <Input
                  id="edit-tpl-desc"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="edit-tpl-width">Width (mm)</Label>
                <Input
                  id="edit-tpl-width"
                  type="number"
                  min={5}
                  max={500}
                  step="0.5"
                  required
                  value={editWidthMm}
                  onChange={(e) => setEditWidthMm(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="edit-tpl-height">Height (mm)</Label>
                <Input
                  id="edit-tpl-height"
                  type="number"
                  min={5}
                  max={500}
                  step="0.5"
                  required
                  value={editHeightMm}
                  onChange={(e) => setEditHeightMm(e.target.value)}
                />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="edit-tpl-svg">SVG markup</Label>
              <textarea
                id="edit-tpl-svg"
                required
                className="min-h-40 w-full rounded-md border bg-background p-3 font-mono text-xs"
                value={editSvgContent}
                onChange={(e) => setEditSvgContent(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={publishVersionMutation.isPending}>
                {publishVersionMutation.isPending ? 'Publishing…' : 'Publish version'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
