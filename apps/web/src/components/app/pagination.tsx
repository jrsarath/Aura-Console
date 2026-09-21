import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Paged } from '@/types/api';

/**
 * Pagination controls for the list endpoints.
 *
 * The server clamps `pageSize`, so the displayed range comes from the response rather than from local
 * assumptions about what was requested.
 */
export function Pagination<T>({ page, onChange, noun = 'items' }: { page: Paged<T> | undefined; onChange: (page: number) => void; noun?: string }) {
  if (!page || page.total === 0) return null;

  const first = (page.page - 1) * page.pageSize + 1;
  const last = Math.min(page.page * page.pageSize, page.total);
  const isFirst = page.page <= 1;
  const isLast = page.page >= page.totalPages;

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-muted-foreground" aria-live="polite">
        Showing <span className="font-medium text-foreground">{first}</span>–<span className="font-medium text-foreground">{last}</span> of{' '}
        <span className="font-medium text-foreground">{page.total}</span> {noun}
        {page.totalPages > 1 ? ` · page ${page.page} of ${page.totalPages}` : ''}
      </p>
      {page.totalPages > 1 ? (
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => onChange(page.page - 1)} disabled={isFirst} aria-label="Previous page">
            <ChevronLeft className="h-4 w-4" />
            Previous
          </Button>
          <Button variant="outline" size="sm" onClick={() => onChange(page.page + 1)} disabled={isLast} aria-label="Next page">
            Next
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      ) : null}
    </div>
  );
}
