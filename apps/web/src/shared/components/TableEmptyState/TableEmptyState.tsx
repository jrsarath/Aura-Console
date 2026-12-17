import { InboxIcon, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { TableCell, TableRow } from '@/shared/components/ui/table';

export interface TableEmptyStateProps {
  colSpan: number;
  title: string;
  description?: string;
  icon?: LucideIcon;
  action?: ReactNode;
}

/**
 * Consistent empty state row for all Operations Dashboard data tables.
 */
export function TableEmptyState({
  colSpan,
  title,
  description,
  icon: Icon = InboxIcon,
  action,
}: TableEmptyStateProps) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={colSpan} className="text-center">
        <div className="mx-auto flex max-w-sm flex-col items-center gap-2 py-10">
          <div className="flex size-10 items-center justify-center rounded-full border bg-muted/50 text-muted-foreground">
            <Icon className="size-4" />
          </div>
          <div className="flex flex-col gap-0.5">
            <p className="text-sm font-medium text-foreground">{title}</p>
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
          </div>
          {action && <div className="pt-1">{action}</div>}
        </div>
      </TableCell>
    </TableRow>
  );
}
