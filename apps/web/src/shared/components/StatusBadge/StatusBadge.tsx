import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  ClockIcon,
  MinusCircleIcon,
  XCircleIcon,
} from 'lucide-react';
import { cn } from '@/shared/utils/cn';

export type StatusTone = 'ok' | 'warn' | 'err' | 'info' | 'neutral';

const STATUS_TONE_MAP: Record<string, StatusTone> = {
  healthy: 'ok',
  succeeded: 'ok',
  released: 'ok',
  verified: 'ok',
  ready: 'ok',
  active: 'ok',
  online: 'ok',
  commissioned: 'ok',
  completed: 'ok',
  validated: 'ok',
  signed: 'ok',
  warning: 'warn',
  stale: 'warn',
  testing: 'warn',
  claimed: 'info',
  running: 'info',
  in_progress: 'info',
  commissioning: 'info',
  requested: 'info',
  pending: 'info',
  awaiting_confirmation: 'info',
  provisioning_ready: 'info',
  provisioned: 'info',
  credential_issued: 'info',
  generated: 'info',
  error: 'err',
  failed: 'err',
  revoked: 'err',
  expired: 'err',
  blocked: 'err',
  outcome_unknown: 'err',
  cancelled: 'neutral',
  retired: 'neutral',
  superseded: 'neutral',
  draft: 'neutral',
  unknown: 'neutral',
  not_started: 'neutral',
  registered: 'neutral',
  unsigned: 'neutral',
};

const TONE_CLASSES: Record<StatusTone, string> = {
  ok: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  warn: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300',
  err: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  info: 'border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  neutral: 'border-border bg-muted text-muted-foreground',
};

function ToneIcon({ tone }: { tone: StatusTone }) {
  switch (tone) {
    case 'ok':
      return <CheckCircle2Icon className="size-3 shrink-0" />;
    case 'warn':
      return <AlertTriangleIcon className="size-3 shrink-0" />;
    case 'err':
      return <XCircleIcon className="size-3 shrink-0" />;
    case 'info':
      return <ClockIcon className="size-3 shrink-0" />;
    default:
      return <MinusCircleIcon className="size-3 shrink-0" />;
  }
}

export interface StatusBadgeProps {
  status: string;
  tone?: StatusTone;
  label?: string;
  className?: string;
}

/**
 * Industrial SaaS tonal status badge with dual-encoding (icon + soft tonal surface).
 */
export function StatusBadge({ status, tone, label, className }: StatusBadgeProps) {
  const resolvedTone = tone ?? STATUS_TONE_MAP[status.toLowerCase()] ?? 'neutral';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-none tracking-tight',
        TONE_CLASSES[resolvedTone],
        className,
      )}
    >
      <ToneIcon tone={resolvedTone} />
      <span>{label ?? status.replace(/_/g, ' ')}</span>
    </span>
  );
}
