import type { MatterControllerInfoDto } from '@aura/contracts';

export const MATTER_CONTROLLERS_CATALOGUE: readonly MatterControllerInfoDto[] = [
  {
    id: 'manual-operator',
    label: 'Manual Operator Recording',
    available: true,
    sourceType: 'operator_recorded',
    description:
      'Operator commissions the device using an external Matter commissioner and records the observed outcome.',
    honestStateNote:
      'Evidence sourceType is always operator_recorded — never claimed as controller_verified.',
  },
  {
    id: 'home-assistant-controller',
    label: 'Home Assistant Matter Controller',
    available: false,
    sourceType: 'controller_verified',
    description: 'Automated Matter controller integration via Home Assistant Matter Server.',
    honestStateNote:
      'Not yet integrated. Requests targeting this controller return 503 CONTROLLER_INTEGRATION_UNAVAILABLE with zero fallback.',
  },
];

export function findMatterController(id: string): MatterControllerInfoDto | undefined {
  return MATTER_CONTROLLERS_CATALOGUE.find((c) => c.id === id);
}
