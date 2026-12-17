import type { ProductDto, ProductStatus } from '@aura/contracts';
import type { ProductRow } from './products.schema';

export function mapProductRowToDto(row: ProductRow): ProductDto {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    slug: row.slug,
    description: row.description,
    status: row.status as ProductStatus,
    matterVendorId: row.matterVendorId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function deriveProductSlug(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return slug;
}
