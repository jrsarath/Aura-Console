import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { SearchIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/components/ui/dialog';
import { Input } from '@/shared/components/ui/input';
import { adminFetch } from '@/infrastructure/api/adminApi';

import { cn } from '@/shared/utils/cn';

interface GlobalSearchResult {
  query: string;
  devices: Array<{
    id: string;
    publicDeviceId: string;
    serialNumber: string | null;
    macAddress: string | null;
    efuseId: string | null;
    status: string;
  }>;
  products: Array<{ id: string; code: string; name: string; status: string }>;
  batches: Array<{ id: string; batchCode: string; status: string }>;
  firmwareReleases: Array<{ id: string; version: string; name: string; status: string }>;
}

export function CommandPalette({ className }: { className?: string } = {}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const searchQuery = useQuery({
    queryKey: ['global-search', q.trim()],
    queryFn: () => adminFetch<GlobalSearchResult>(`/search?q=${encodeURIComponent(q.trim())}`),
    enabled: open && q.trim().length >= 1,
  });

  const go = (to: string) => {
    setOpen(false);
    setQ('');
    void navigate({ to });
  };

  const data = searchQuery.data;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={cn('w-full justify-between text-muted-foreground', className)}
        onClick={() => setOpen(true)}
      >
        <span className="flex items-center gap-2">
          <SearchIcon className="size-3.5" />
          Quick search…
        </span>
        <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px]">⌘K</kbd>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Global Search</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <Input
              autoFocus
              placeholder="Search publicDeviceId, serial, MAC, eFuse, batch, product, release…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />

            {q.trim().length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Type to search across devices, products, batches, and firmware releases.
              </p>
            ) : searchQuery.isLoading ? (
              <p className="text-xs text-muted-foreground">Searching…</p>
            ) : data ? (
              <div className="flex max-h-80 flex-col gap-3 overflow-y-auto">
                {data.devices.length > 0 && (
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-muted-foreground">Devices</span>
                    {data.devices.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => go(`/devices/${d.publicDeviceId}`)}
                        className="flex items-center justify-between rounded-md border px-3 py-2 text-left text-xs hover:bg-accent"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-medium">{d.publicDeviceId}</span>
                          {d.serialNumber && <span className="text-muted-foreground">SN: {d.serialNumber}</span>}
                          {d.macAddress && <span className="font-mono text-muted-foreground">{d.macAddress}</span>}
                        </div>
                        <Badge variant="outline">{d.status}</Badge>
                      </button>
                    ))}
                  </div>
                )}

                {data.products.length > 0 && (
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-muted-foreground">Products</span>
                    {data.products.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => go('/products')}
                        className="flex items-center justify-between rounded-md border px-3 py-2 text-left text-xs hover:bg-accent"
                      >
                        <span>
                          <span className="font-mono font-medium">{p.code}</span> — {p.name}
                        </span>
                        <Badge variant="secondary">{p.status}</Badge>
                      </button>
                    ))}
                  </div>
                )}

                {data.batches.length > 0 && (
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-muted-foreground">Batches</span>
                    {data.batches.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => go('/manufacturing-batches')}
                        className="flex items-center justify-between rounded-md border px-3 py-2 text-left text-xs hover:bg-accent"
                      >
                        <span className="font-mono font-medium">{b.batchCode}</span>
                        <Badge variant="outline">{b.status}</Badge>
                      </button>
                    ))}
                  </div>
                )}

                {data.firmwareReleases.length > 0 && (
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-muted-foreground">Firmware Releases</span>
                    {data.firmwareReleases.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => go('/firmware-releases')}
                        className="flex items-center justify-between rounded-md border px-3 py-2 text-left text-xs hover:bg-accent"
                      >
                        <span>
                          <span className="font-mono font-medium">{r.version}</span> — {r.name}
                        </span>
                        <Badge variant="secondary">{r.status}</Badge>
                      </button>
                    ))}
                  </div>
                )}

                {data.devices.length === 0 &&
                  data.products.length === 0 &&
                  data.batches.length === 0 &&
                  data.firmwareReleases.length === 0 && (
                    <p className="text-xs text-muted-foreground">No matches found for “{data.query}”.</p>
                  )}
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
