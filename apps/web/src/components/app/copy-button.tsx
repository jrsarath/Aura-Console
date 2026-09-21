import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Copies a value to the clipboard.
 *
 * Used for fingerprints and digests, where transcribing by hand is the alternative and is error-prone.
 * The clipboard API is absent under jsdom and on insecure origins, so a missing implementation
 * disables the control rather than throwing.
 */
export function CopyButton({ value, label = 'Copy', className }: { value: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const hasClipboard = typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={cn('h-7 gap-1 px-2 text-xs', className)}
      onClick={() => void copy()}
      disabled={!hasClipboard}
      aria-label={`${label} to clipboard`}
    >
      {copied ? <Check className="h-3 w-3" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
      {copied ? 'Copied' : label}
    </Button>
  );
}
