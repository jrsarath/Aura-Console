import type { ReactNode } from 'react';
import { AlertTriangle, Inbox } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { TableCell, TableRow } from '@/components/ui/table';
import { errorMessage, errorRequestId } from '@/lib/errors';

/**
 * Shared loading, empty and error presentations.
 *
 * Centralised so every table behaves the same way and so an error always shows the operator what
 * happened, plus the request id that ties it to a server log line when the server provided one.
 */

export function LoadingRows({ columns, rows = 5 }: { columns: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, rowIndex) => (
        <TableRow key={rowIndex}>
          {Array.from({ length: columns }, (_, columnIndex) => (
            <TableCell key={columnIndex}>
              <Skeleton className="h-4 w-full max-w-[180px]" />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}

export function EmptyRow({ columns, message }: { columns: number; message: string }) {
  return (
    <TableRow>
      <TableCell colSpan={columns} className="py-10">
        <div className="flex flex-col items-center gap-2 text-center text-muted-foreground">
          <Inbox className="h-6 w-6" aria-hidden="true" />
          <p className="text-sm">{message}</p>
        </div>
      </TableCell>
    </TableRow>
  );
}

export function ErrorRow({ columns, error, onRetry }: { columns: number; error: unknown; onRetry?: () => void }) {
  const requestId = errorRequestId(error);

  return (
    <TableRow>
      <TableCell colSpan={columns} className="py-6">
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Could not load this data</AlertTitle>
          <AlertDescription>
            <p>{errorMessage(error)}</p>
            {requestId ? <p className="mt-1 font-mono text-xs">Request id: {requestId}</p> : null}
            {onRetry ? (
              <button type="button" className="mt-2 text-sm font-medium underline underline-offset-4" onClick={onRetry}>
                Try again
              </button>
            ) : null}
          </AlertDescription>
        </Alert>
      </TableCell>
    </TableRow>
  );
}

export function ErrorPanel({ error, title = 'Something went wrong', onRetry }: { error: unknown; title?: string; onRetry?: () => void }) {
  const requestId = errorRequestId(error);

  return (
    <Alert variant="destructive">
      <AlertTriangle className="h-4 w-4" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <p>{errorMessage(error)}</p>
        {requestId ? <p className="mt-1 font-mono text-xs">Request id: {requestId}</p> : null}
        {onRetry ? (
          <button type="button" className="mt-2 text-sm font-medium underline underline-offset-4" onClick={onRetry}>
            Try again
          </button>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={className}>{children}</div>;
}
