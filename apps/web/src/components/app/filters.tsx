import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import type { DownloadStatus } from '@/types/api';

/**
 * Filter controls shared by the list screens.
 *
 * Filters are rendered from a declarative list so each page stays a description of what it needs,
 * rather than six near-identical handler bodies.
 */

export interface SelectFilter {
  id: string;
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}

/** A native select styled to match the Input primitive: fewer moving parts than a custom listbox. */
export function NativeSelect({
  id,
  value,
  options,
  onChange,
  className,
  ariaLabel,
}: {
  id: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <select
      id={id}
      aria-label={ariaLabel}
      value={value}
      onChange={event => onChange(event.target.value)}
      className={cn(
        'h-10 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
    >
      {options.map(option => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-end gap-3">{children}</div>;
}

export function SelectField({ id, label, value, options, onChange }: SelectFilter) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <NativeSelect id={id} value={value} options={options} onChange={onChange} className="min-w-[11rem]" />
    </div>
  );
}

export function SearchField({
  id,
  label,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <Input id={id} value={value} placeholder={placeholder} onChange={event => onChange(event.target.value)} className="w-56" />
    </div>
  );
}

export function DateField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <Input id={id} type="date" value={value} onChange={event => onChange(event.target.value)} className="w-44" />
    </div>
  );
}

/**
 * Colour-coded outcome badge, used by the download and audit tables.
 *
 * Accepts the audit trail's `failure` spelling as well as the download trail's `failed`: both mean the
 * same thing to a reader, and anything that is not `success` is rendered as a failure.
 */
export function StatusBadge({ status }: { status: DownloadStatus | 'failure' }) {
  const isSuccess = status === 'success';

  return (
    <Badge variant={isSuccess ? 'secondary' : 'destructive'} className={isSuccess ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' : undefined}>
      {isSuccess ? 'Success' : 'Failed'}
    </Badge>
  );
}
