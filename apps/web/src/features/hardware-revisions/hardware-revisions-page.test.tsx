import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HardwareRevisionsPage } from '@/features/hardware-revisions/hardware-revisions-page';
import { VIEWER_CAPABILITIES, errorResponse, jsonResponse, makeHardwareRevision, makeProduct, renderWithProviders, type RouteStub } from '@/test/test-utils';
import type { HardwareRevisionRecord, Paged, ProductRecord } from '@/types/api';

/**
 * Hardware revisions — the physical designs inside a product family.
 *
 * The product filter is the point of this screen: a revision belongs to exactly one product, and the pages
 * around it (the product row's revision count, the profile row's revision link) arrive here pre-filtered
 * through the URL. So the tests pin the URL-driven filter, the technical columns an engineer checks a
 * shelf against, and the dependent product field of the create dialog.
 *
 * Failures use 4xx statuses deliberately — the query client retries 5xx, which would add real timers to
 * these tests without changing what they assert.
 */

const paged = (items: HardwareRevisionRecord[]): Paged<HardwareRevisionRecord> => ({
  items,
  page: 1,
  pageSize: 25,
  total: items.length,
  totalPages: items.length > 0 ? 1 : 0,
});

const productsPaged = (items: ProductRecord[]): Paged<ProductRecord> => ({ items, page: 1, pageSize: 100, total: items.length, totalPages: items.length > 0 ? 1 : 0 });

const listRoute = (respond: RouteStub['respond']): RouteStub => ({ path: '/api/admin/hardware-revisions', respond });
const productsRoute = (respond: RouteStub['respond']): RouteStub => ({ path: '/api/admin/products', respond });

const sensor = makeProduct({ id: 'product-1', code: 'AURS', name: 'Aura Sensor' });
const plug = makeProduct({ id: 'product-2', code: 'AUSP', name: 'Aura Plug', slug: 'aura-plug' });

const revA = makeHardwareRevision({ id: 'revision-1', code: 'REV-A', chip: 'ESP32-C6', flashSize: 4 * 1024 * 1024, manufacturingProfileCount: 1 });
const revB = makeHardwareRevision({
  id: 'revision-2',
  productId: 'product-2',
  productCode: 'AUSP',
  productName: 'Aura Plug',
  code: 'REV-B',
  name: 'EU variant',
  chip: 'ESP32-S3',
  flashSize: null,
  partitionScheme: null,
  espIdfVersion: null,
  espMatterVersion: null,
  active: false,
  manufacturingProfileCount: 0,
});

describe('HardwareRevisionsPage', () => {
  it('lists the technical details of each revision', async () => {
    renderWithProviders(<HardwareRevisionsPage />, {
      routes: [productsRoute(() => jsonResponse(productsPaged([sensor, plug]))), listRoute(() => jsonResponse(paged([revA, revB])))],
    });

    expect(await screen.findByText('REV-A')).toBeInTheDocument();
    expect(screen.getByText('ESP32-C6')).toBeInTheDocument();
    expect(screen.getByText('v5.4')).toBeInTheDocument();
    expect(screen.getByText('1.4')).toBeInTheDocument();
    // Flash size is stated in both units: the bytes are what the API stores, the prefix is what a human reads.
    expect(screen.getByText('4.0 MiB')).toBeInTheDocument();
    expect(screen.getByText('4194304 B')).toBeInTheDocument();
    expect(screen.getByText('single-factory')).toBeInTheDocument();
    expect(screen.getByText('1 profile')).toBeInTheDocument();

    const plugRow = screen.getByText('REV-B').closest('tr');
    expect(plugRow).not.toBeNull();
    expect(within(plugRow!).getByText('Inactive')).toBeInTheDocument();
    expect(within(plugRow!).getByText('0 profiles')).toBeInTheDocument();
    // A revision with nothing configured must not render an empty cell as if it were a value.
    expect(within(plugRow!).getAllByText('—').length).toBeGreaterThanOrEqual(3);
  });

  it('applies the product filter from the URL', async () => {
    const { calls } = renderWithProviders(<HardwareRevisionsPage />, {
      route: '/hardware-revisions?productId=product-2',
      routes: [productsRoute(() => jsonResponse(productsPaged([sensor, plug]))), listRoute(() => jsonResponse(paged([revB])))],
    });

    expect(await screen.findByText('REV-B')).toBeInTheDocument();
    // Embedded from a product row: the request is filtered server-side, not sliced in the browser.
    expect(calls.some(call => call.url.includes('/api/admin/hardware-revisions') && call.url.includes('productId=product-2'))).toBe(true);
    expect(screen.getByLabelText('Product')).toHaveValue('product-2');
  });

  it('re-queries the server when the product filter changes', async () => {
    const user = userEvent.setup();
    const { calls } = renderWithProviders(<HardwareRevisionsPage />, {
      routes: [productsRoute(() => jsonResponse(productsPaged([sensor, plug]))), listRoute(() => jsonResponse(paged([revA, revB])))],
    });

    await screen.findByText('REV-A');
    await user.selectOptions(screen.getByLabelText('Product'), 'product-1');

    await waitFor(() => {
      expect(calls.some(call => call.url.includes('/api/admin/hardware-revisions') && call.url.includes('productId=product-1'))).toBe(true);
    });
  });

  it('creates a revision inside a chosen product', async () => {
    const user = userEvent.setup();
    let created: unknown = null;

    const { calls } = renderWithProviders(<HardwareRevisionsPage />, {
      routes: [
        productsRoute(() => jsonResponse(productsPaged([sensor, plug]))),
        listRoute(() => jsonResponse(paged([revA]))),
        {
          method: 'POST',
          path: '/api/admin/hardware-revisions',
          respond: init => {
            created = JSON.parse(String(init?.body));
            return jsonResponse(makeHardwareRevision({ id: 'revision-3', code: 'REV-C' }), 201);
          },
        },
      ],
    });

    await user.click(await screen.findByRole('button', { name: 'New revision' }));

    const dialog = await screen.findByRole('dialog');
    // The product select is labelled with the code first, so two similar families stay distinguishable.
    expect(within(dialog).getByRole('option', { name: 'AURS — Aura Sensor' })).toBeInTheDocument();

    await user.selectOptions(within(dialog).getByLabelText('Product'), 'product-2');
    await user.type(within(dialog).getByLabelText('Revision code'), 'rev-c');
    await user.type(within(dialog).getByLabelText('Chip'), 'ESP32-C6');
    await user.type(within(dialog).getByLabelText('Flash size (bytes)'), '4194304');

    // The hint converts the entry, so a typo of three orders of magnitude is visible before saving.
    expect(within(dialog).getByText('4194304 bytes is 4.0 MiB.')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Create revision' }));

    await waitFor(() => expect(created).not.toBeNull());
    expect(created).toMatchObject({ productId: 'product-2', code: 'rev-c', chip: 'ESP32-C6', flashSize: 4194304 });
    // Nothing was sent for the fields left blank.
    expect(created).not.toHaveProperty('partitionScheme');
    expect(calls.some(call => call.method === 'POST')).toBe(true);
  });

  it('refuses to create a revision without a product', async () => {
    const user = userEvent.setup();
    const { calls } = renderWithProviders(<HardwareRevisionsPage />, {
      routes: [productsRoute(() => jsonResponse(productsPaged([sensor, plug]))), listRoute(() => jsonResponse(paged([revA])))],
    });

    await user.click(await screen.findByRole('button', { name: 'New revision' }));

    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Create revision' }));

    // The select's own placeholder option carries the same wording, so the validation message is the visible match.
    await waitFor(() => {
      const matches = within(dialog).getAllByText('Choose a product');
      expect(matches.some(node => node.tagName !== 'OPTION')).toBe(true);
    });
    expect(calls.filter(call => call.method === 'POST')).toHaveLength(0);
  });

  it('keeps the shelf visible when the product filter options cannot be loaded', async () => {
    renderWithProviders(<HardwareRevisionsPage />, {
      routes: [productsRoute(() => errorResponse(403, 'You do not have permission to do that.')), listRoute(() => jsonResponse(paged([revA])))],
    });

    expect(await screen.findByText('REV-A')).toBeInTheDocument();
    expect(screen.getByLabelText('Product')).toBeInTheDocument();
  });

  it('shows the failure when the revision list cannot be read', async () => {
    renderWithProviders(<HardwareRevisionsPage />, {
      routes: [productsRoute(() => jsonResponse(productsPaged([sensor]))), listRoute(() => errorResponse(400, 'Firmware tree is not readable', 'req-9'))],
    });

    expect(await screen.findByText('Could not load hardware revisions')).toBeInTheDocument();
    expect(screen.getByText('Firmware tree is not readable')).toBeInTheDocument();
    expect(screen.getByText(/req-9/)).toBeInTheDocument();
  });

  it('explains a 403 instead of showing an empty table', async () => {
    renderWithProviders(<HardwareRevisionsPage />, { capabilities: ['devices:read'], routes: [listRoute(() => errorResponse(403, 'You do not have permission to do that.'))] });

    expect(await screen.findByText('Catalogue access required')).toBeInTheDocument();
    expect(screen.queryByText('No hardware revisions match these filters.')).not.toBeInTheDocument();
  });

  it('offers no mutation to a read-only operator', async () => {
    renderWithProviders(<HardwareRevisionsPage />, {
      capabilities: VIEWER_CAPABILITIES,
      routes: [productsRoute(() => jsonResponse(productsPaged([sensor]))), listRoute(() => jsonResponse(paged([revA])))],
    });

    expect(await screen.findByText('REV-A')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New revision' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument();
  });

  it('deactivates rather than deleting, and never offers a delete', async () => {
    const user = userEvent.setup();
    let patched: unknown = null;

    renderWithProviders(<HardwareRevisionsPage />, {
      routes: [
        productsRoute(() => jsonResponse(productsPaged([sensor]))),
        listRoute(() => jsonResponse(paged([revA]))),
        {
          method: 'PATCH',
          path: '/api/admin/hardware-revisions/revision-1',
          respond: init => {
            patched = JSON.parse(String(init?.body));
            return jsonResponse({ ...revA, active: false });
          },
        },
      ],
    });

    await screen.findByText('REV-A');
    await user.click(screen.getByRole('button', { name: 'Deactivate' }));

    await waitFor(() => expect(patched).toEqual({ active: false }));
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
  });

  it('shows a failed edit instead of closing the dialog', async () => {
    const user = userEvent.setup();

    renderWithProviders(<HardwareRevisionsPage />, {
      routes: [
        productsRoute(() => jsonResponse(productsPaged([sensor]))),
        listRoute(() => jsonResponse(paged([revA]))),
        {
          method: 'PATCH',
          path: '/api/admin/hardware-revisions/revision-1',
          respond: () => errorResponse(409, 'Another revision already uses this code'),
        },
      ],
    });

    await screen.findByText('REV-A');
    await user.click(screen.getByRole('button', { name: 'Edit' }));

    const dialog = await screen.findByRole('dialog');
    // The product and the revision code are permanent, so the code is shown read-only.
    expect(within(dialog).getByLabelText('Revision code')).toBeDisabled();
    expect(within(dialog).queryByLabelText('Product')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await within(dialog).findByText('Could not save')).toBeInTheDocument();
    expect(within(dialog).getByText('Another revision already uses this code')).toBeInTheDocument();
  });
});
