import { Loader2, Power } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

/**
 * Lifecycle presentation shared by the catalogue screens.
 *
 * None of those records is ever deleted: retiring one flips a flag, so the firmware, audit and (later)
 * device records that point at it stay resolvable. The badge and the toggle are the same three screens'
 * vocabulary for that, so they live here rather than being written three times with different wording.
 */

export function ActiveBadge({ active }: { active: boolean }) {
  return active ? (
    <Badge variant="outline" className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
      Active
    </Badge>
  ) : (
    <Badge variant="outline" className="text-muted-foreground">
      Inactive
    </Badge>
  );
}

export function LifecycleButton({ active, isPending, onToggle }: { active: boolean; isPending: boolean; onToggle: () => void }) {
  return (
    <Button variant="ghost" size="sm" className="gap-1" onClick={onToggle} disabled={isPending}>
      {isPending ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : <Power className="h-3 w-3" aria-hidden="true" />}
      {active ? 'Deactivate' : 'Activate'}
    </Button>
  );
}
