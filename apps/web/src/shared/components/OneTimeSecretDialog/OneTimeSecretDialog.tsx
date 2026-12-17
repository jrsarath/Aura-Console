import { CopyIcon, ShieldAlertIcon } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/shared/components/ui/alert';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Label } from '@/shared/components/ui/label';

export interface OneTimeSecretDialogProps {
  open: boolean;
  title: string;
  description: string;
  secretLabel: string;
  secretValue: string;
  onClose: () => void;
}

/**
 * Displays one-time secrets (generated passwords, agent tokens) once with explicit acknowledgement (Spec §8.2).
 */
export function OneTimeSecretDialog({
  open,
  title,
  description,
  secretLabel,
  secretValue,
  onClose,
}: OneTimeSecretDialogProps) {
  const [acknowledged, setAcknowledged] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(secretValue);
      setCopied(true);
    } catch {
      // Clipboard API unavailable in some non-HTTPS / test environments
    }
  };

  const handleClose = () => {
    if (!acknowledged) return;
    setAcknowledged(false);
    setCopied(false);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? handleClose() : undefined)}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <Alert>
          <ShieldAlertIcon />
          <AlertTitle>Shown once only</AlertTitle>
          <AlertDescription>
            This secret is not stored in plaintext and cannot be retrieved again after closing this dialog.
          </AlertDescription>
        </Alert>

        <div className="flex flex-col gap-2">
          <Label>{secretLabel}</Label>
          <div className="flex items-center gap-2">
            <code className="flex-1 rounded-md border bg-muted px-3 py-2 font-mono text-xs break-all">
              {secretValue}
            </code>
            <Button type="button" variant="outline" size="sm" onClick={handleCopy}>
              <CopyIcon data-icon="inline-start" />
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Checkbox
            id="secret-ack"
            checked={acknowledged}
            onCheckedChange={(checked) => setAcknowledged(checked === true)}
          />
          <Label htmlFor="secret-ack" className="text-sm font-normal">
            I have stored this secret securely and understand it will not be shown again.
          </Label>
        </div>

        <DialogFooter>
          <Button type="button" disabled={!acknowledged} onClick={handleClose}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
