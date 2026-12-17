import { Badge } from '@/shared/components/ui/badge';

export type IdentifierKind = 'publicDeviceId' | 'serial' | 'mac' | 'efuse' | 'otaNamespace';

const KIND_LABELS: Record<IdentifierKind, string> = {
  publicDeviceId: 'Device ID',
  serial: 'Serial',
  mac: 'MAC',
  efuse: 'eFuse',
  otaNamespace: 'OTA Namespace',
};

/**
 * Keeps the five hardware/domain identifier types visually distinct (Spec §1.4, §8.2).
 */
export function IdentifierChip({ kind, value }: { kind: IdentifierKind; value: string }) {
  return (
    <Badge variant="outline" className="gap-1.5 font-mono text-xs">
      <span className="font-sans text-muted-foreground">{KIND_LABELS[kind]}</span>
      <span>{value}</span>
    </Badge>
  );
}
