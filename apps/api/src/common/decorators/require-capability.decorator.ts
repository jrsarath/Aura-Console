import { SetMetadata } from '@nestjs/common';
import type { Capability } from '@aura/contracts';

/**
 * Declares the capability a route requires. `CapabilityGuard` reads this metadata; a route without it
 * is denied, so a newly added endpoint cannot accidentally ship unprotected.
 */
export const CAPABILITY_METADATA = 'aura:capability';

export const RequireCapability = (capability: Capability) => SetMetadata(CAPABILITY_METADATA, capability);
