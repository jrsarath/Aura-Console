import type { ReactNode } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyRow, ErrorRow, LoadingRows } from '@/components/app/states';

/**
 * Generic table used by every list view.
 *
 * It exists so the four list screens cannot drift apart in how they present loading, empty and error
 * states — the most common source of inconsistency in an admin UI. Columns are declarative and the
 * component owns no data fetching, which keeps it trivially testable.
 */

export interface Column<T> {
  /** Stable identity for React keys and test queries. */
  id: string;
  header: ReactNode;
  cell: (row: T, index: number) => ReactNode;
  /** Applied to both the header and body cell, e.g. `w-32` or `text-right`. */
  className?: string;
}

export interface DataTableProps<T> {
  columns: Array<Column<T>>;
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  emptyMessage?: string;
  skeletonRows?: number;
  /** Rendered under the table, typically pagination controls. */
  footer?: ReactNode;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  isLoading = false,
  error,
  onRetry,
  emptyMessage = 'Nothing to show yet.',
  skeletonRows = 5,
  footer,
}: DataTableProps<T>) {
  const columnCount = columns.length;

  return (
    <div className="space-y-3">
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map(column => (
                <TableHead key={column.id} className={column.className}>
                  {column.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {error ? (
              <ErrorRow columns={columnCount} error={error} onRetry={onRetry} />
            ) : isLoading ? (
              <LoadingRows columns={columnCount} rows={skeletonRows} />
            ) : !rows || rows.length === 0 ? (
              <EmptyRow columns={columnCount} message={emptyMessage} />
            ) : (
              rows.map((row, index) => (
                <TableRow key={rowKey(row)}>
                  {columns.map(column => (
                    <TableCell key={column.id} className={column.className}>
                      {column.cell(row, index)}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      {footer}
    </div>
  );
}
