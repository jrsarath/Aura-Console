import type { AgentProvider } from '@aura/contracts';
import { EspMatterProvisioningProvider } from './esp-matter.js';
import { EsptoolProvisioningProvider } from './esptool.js';
import { MockProvisioningProvider } from './mock.js';
import type { ProvisioningProvider } from './types.js';

export function createProviderRegistry(): Record<AgentProvider, ProvisioningProvider> {
  return {
    mock: new MockProvisioningProvider(),
    esptool: new EsptoolProvisioningProvider(),
    'esp-matter': new EspMatterProvisioningProvider(),
  };
}
