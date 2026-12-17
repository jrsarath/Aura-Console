import { roleHasCapability, type UserRole } from '@aura/contracts';
import { Injectable } from '@nestjs/common';
import { ilike, or } from 'drizzle-orm';
import { DatabaseService } from '@/infrastructure/database/database.service';
import { devices } from '@/modules/devices/devices.schema';
import { firmwareReleases } from '@/modules/firmwareReleases/firmwareReleases.schema';
import { manufacturingBatches } from '@/modules/manufacturingBatches/manufacturingBatches.schema';
import { products } from '@/modules/products/products.schema';

export interface GlobalSearchResult {
  query: string;
  devices: Array<{
    id: string;
    publicDeviceId: string;
    serialNumber: string | null;
    macAddress: string | null;
    efuseId: string | null;
    status: string;
  }>;
  products: Array<{ id: string; code: string; name: string; status: string }>;
  batches: Array<{ id: string; batchCode: string; status: string }>;
  firmwareReleases: Array<{ id: string; version: string; name: string; status: string }>;
}

@Injectable()
export class SearchService {
  constructor(private readonly database: DatabaseService) {}

  async search(rawQuery: string, role: UserRole, limit = 8): Promise<GlobalSearchResult> {
    const q = rawQuery.trim();
    const pattern = `%${q}%`;

    const [deviceRows, productRows, batchRows, releaseRows] = await Promise.all([
      roleHasCapability(role, 'devices:read')
        ? this.database.db
            .select({
              id: devices.id,
              publicDeviceId: devices.publicDeviceId,
              serialNumber: devices.serialNumber,
              macAddress: devices.macAddress,
              efuseId: devices.efuseId,
              status: devices.status,
            })
            .from(devices)
            .where(
              or(
                ilike(devices.publicDeviceId, pattern),
                ilike(devices.serialNumber, pattern),
                ilike(devices.macAddress, pattern),
                ilike(devices.efuseId, pattern),
              ),
            )
            .limit(limit)
        : Promise.resolve([]),

      roleHasCapability(role, 'products:read')
        ? this.database.db
            .select({
              id: products.id,
              code: products.code,
              name: products.name,
              status: products.status,
            })
            .from(products)
            .where(or(ilike(products.code, pattern), ilike(products.name, pattern)))
            .limit(limit)
        : Promise.resolve([]),

      roleHasCapability(role, 'manufacturing-batches:read')
        ? this.database.db
            .select({
              id: manufacturingBatches.id,
              batchCode: manufacturingBatches.code,
              status: manufacturingBatches.status,
            })
            .from(manufacturingBatches)
            .where(ilike(manufacturingBatches.code, pattern))
            .limit(limit)
        : Promise.resolve([]),

      roleHasCapability(role, 'firmware-releases:read')
        ? this.database.db
            .select({
              id: firmwareReleases.id,
              version: firmwareReleases.version,
              name: firmwareReleases.name,
              status: firmwareReleases.status,
            })
            .from(firmwareReleases)
            .where(or(ilike(firmwareReleases.version, pattern), ilike(firmwareReleases.name, pattern)))
            .limit(limit)
        : Promise.resolve([]),
    ]);

    return {
      query: q,
      devices: deviceRows,
      products: productRows,
      batches: batchRows,
      firmwareReleases: releaseRows,
    };
  }
}
