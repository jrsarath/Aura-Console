import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProductsPage } from '@/features/products/products-page';
import { VIEWER_CAPABILITIES, errorResponse, jsonResponse, makeProduct, renderWithProviders, type RouteStub } from '@/test/test-utils';
import type { Paged, ProductRecord } from '@/types/api';

/**
 * The product catalogue.
 *
 * A product is a device family, and its `code` becomes the prefix of every future device id, so the tests
 * watch the two things that would quietly break that promise: creating a product with a code the server
 * will reject anyway, and offering the create/edit/lifecycle controls to someone without `products:write`.
 *
 * Failures use 4xx statuses deliberately — the query client retries 5xx, which would add real timers to
 * these tests without changing what they assert.
 */

const paged = (items: ProductRecord[]): Paged<ProductRecord> => ({ items, page: 1, pageSize: 25, total: items.length, totalPages: items.length > 0 ? 1 : 0 });

const listRoute = (respond: RouteStub['respond']): RouteStub => ({ path: '/api/admin/products', respond });

/**
 * A list stub backed by mutable state, so a create/update followed by an invalidation returns the new
 * state — the real behaviour, rather than a fixture that quietly ignores the write.
 */
const catalogue = (initial: ProductRecord[]) => {
  let items = [...initial];
  return {
    set: (next: ProductRecord[]) => {
      items = next;
    },
    route: (): RouteStub => listRoute(() => jsonResponse(paged(items))),
  };
};

const sensor = makeProduct({ id: 'product-1', code: 'AURS', name: 'Aura Sensor', hardwareRevisionCount: 2, matterVendorId: 0x1234 });
const plug = makeProduct({ id: 'product-2', code: 'AUSP', name: 'Aura Plug', slug: 'aura-plug', status: 'inactive', matterVendorId: null, hardwareRevisionCount: 0 });

describe('ProductsPage', () => {
  it('lists the families with their code, status and revision count', async () => {
    renderWithProviders(<ProductsPage />, { routes: [listRoute(() => jsonResponse(paged([sensor, plug])))] });

    expect(await screen.findByText('AURS')).toBeInTheDocument();
    expect(screen.getByText('Aura Sensor')).toBeInTheDocument();
    expect(screen.getByText('2 revisions')).toBeInTheDocument();

    const plugRow = screen.getByText('AUSP').closest('tr');
    expect(plugRow).not.toBeNull();
    expect(within(plugRow!).getByText('Inactive')).toBeInTheDocument();
    expect(within(plugRow!).getByText('0 revisions')).toBeInTheDocument();
    expect(within(plugRow!).getByText('Not set')).toBeInTheDocument();
  });

  it('sends the filters to the server instead of slicing the loaded page', async () => {
    const user = userEvent.setup();
    const { calls } = renderWithProviders(<ProductsPage />, { routes: [listRoute(() => jsonResponse(paged([sensor])))] });

    await screen.findByText('AURS');
    await user.type(screen.getByLabelText('Search'), 'plug');
    await user.selectOptions(screen.getByLabelText('Status'), 'inactive');

    // Search is debounced, so the filtered request arrives after a short delay.
    await waitFor(() => {
      const listCalls = calls.filter(call => call.url.includes('/api/admin/products'));
      expect(listCalls.some(call => call.url.includes('search=plug'))).toBe(true);
      expect(listCalls.some(call => call.url.includes('status=inactive'))).toBe(true);
      // Every filtered request restarts at page 1, otherwise a filter can land on an empty page.
      expect(listCalls.every(call => call.url.includes('page=1'))).toBe(true);
    });
  });

  it('creates a family and previews the device id prefix from the code', async () => {
    const user = userEvent.setup();
    let created: unknown = null;
    const list = catalogue([]);

    const { calls } = renderWithProviders(<ProductsPage />, {
      routes: [
        list.route(),
        {
          method: 'POST',
          path: '/api/admin/products',
          respond: init => {
            created = JSON.parse(String(init?.body));
            list.set([makeProduct({ id: 'product-3', code: 'AUSW', name: 'Aura Switch', slug: 'aura-switch' })]);
            return jsonResponse(makeProduct({ id: 'product-3', code: 'AUSW', name: 'Aura Switch', slug: 'aura-switch' }), 201);
          },
        },
      ],
    });

    await user.click(await screen.findByRole('button', { name: 'New product' }));

    const dialog = await screen.findByRole('dialog');
    const codeField = within(dialog).getByLabelText('Product code');
    await user.type(codeField, 'ausw');

    // The preview is what the operator checks before committing to an immutable code.
    expect(within(dialog).getByText('AUSW-000001')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('Name'), 'Aura Switch');
    await user.click(within(dialog).getByRole('button', { name: 'Create product' }));

    expect(await screen.findByText('Aura Switch')).toBeInTheDocument();
    expect(created).toMatchObject({ code: 'ausw', name: 'Aura Switch' });
    // The dialog closes on success and the list is refetched rather than patched by hand.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(calls.filter(call => call.method === 'GET' && call.url.includes('/api/admin/products')).length).toBeGreaterThan(1);
  });

  it('blocks an unusable product code before the request is sent', async () => {
    const user = userEvent.setup();
    const { calls } = renderWithProviders(<ProductsPage />, { routes: [listRoute(() => jsonResponse(paged([])))] });

    await user.click(await screen.findByRole('button', { name: 'New product' }));

    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Product code'), 'A');
    await user.type(within(dialog).getByLabelText('Name'), 'Aura Sensor');
    await user.click(within(dialog).getByRole('button', { name: 'Create product' }));

    expect(await within(dialog).findByText('Use 2–8 characters: a letter followed by letters or digits')).toBeInTheDocument();
    expect(calls.filter(call => call.method === 'POST')).toHaveLength(0);
  });

  it('surfaces a duplicate code from the server', async () => {
    const user = userEvent.setup();

    renderWithProviders(<ProductsPage />, {
      routes: [
        listRoute(() => jsonResponse(paged([sensor]))),
        { method: 'POST', path: '/api/admin/products', respond: () => errorResponse(409, 'A product with this code already exists') },
      ],
    });

    await user.click(await screen.findByRole('button', { name: 'New product' }));

    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Product code'), 'AURS');
    await user.type(within(dialog).getByLabelText('Name'), 'Aura Sensor');
    await user.click(within(dialog).getByRole('button', { name: 'Create product' }));

    expect(await within(dialog).findByText('Could not create the product')).toBeInTheDocument();
    expect(within(dialog).getByText('A product with this code already exists')).toBeInTheDocument();
  });

  it('retires a family by status instead of deleting it', async () => {
    const user = userEvent.setup();
    let patched: unknown = null;
    const list = catalogue([sensor]);

    renderWithProviders(<ProductsPage />, {
      routes: [
        list.route(),
        {
          method: 'PATCH',
          path: '/api/admin/products/product-1',
          respond: init => {
            patched = JSON.parse(String(init?.body));
            list.set([makeProduct({ ...sensor, status: 'inactive' })]);
            return jsonResponse(makeProduct({ ...sensor, status: 'inactive' }));
          },
        },
      ],
    });

    await screen.findByText('AURS');
    await user.click(screen.getByRole('button', { name: 'Deactivate' }));

    // The row flips to the inactive lifecycle: an "Activate" control and the inactive badge.
    const activate = await screen.findByRole('button', { name: 'Activate' });
    expect(within(activate.closest('tr')!).getByText('Inactive')).toBeInTheDocument();
    expect(patched).toEqual({ status: 'inactive' });
    // There is no delete affordance anywhere on this screen.
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
  });

  it('edits a family without offering to change the code', async () => {
    const user = userEvent.setup();
    let patched: unknown = null;
    const list = catalogue([sensor]);

    renderWithProviders(<ProductsPage />, {
      routes: [
        list.route(),
        {
          method: 'PATCH',
          path: '/api/admin/products/product-1',
          respond: init => {
            patched = JSON.parse(String(init?.body));
            list.set([makeProduct({ ...sensor, name: 'Aura Sensor Mk2' })]);
            return jsonResponse(makeProduct({ ...sensor, name: 'Aura Sensor Mk2' }));
          },
        },
      ],
    });

    await screen.findByText('AURS');
    await user.click(screen.getByRole('button', { name: 'Edit' }));

    const dialog = await screen.findByRole('dialog');
    // The code is immutable, so it is shown read-only rather than as an editable field.
    const code = within(dialog).getByLabelText('Code');
    expect(code).toHaveValue('AURS');
    expect(code).toBeDisabled();

    const name = within(dialog).getByLabelText('Name');
    await user.clear(name);
    await user.type(name, 'Aura Sensor Mk2');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Aura Sensor Mk2')).toBeInTheDocument();
    expect(patched).toMatchObject({ name: 'Aura Sensor Mk2' });
  });

  it('shows the failure and its request id when the catalogue cannot be read', async () => {
    let attempts = 0;

    renderWithProviders(<ProductsPage />, {
      routes: [
        listRoute(() => {
          attempts += 1;
          return attempts === 1 ? errorResponse(400, 'Catalogue index is unavailable', 'req-7') : jsonResponse(paged([sensor]));
        }),
      ],
    });

    expect(await screen.findByText('Could not load products')).toBeInTheDocument();
    expect(screen.getByText('Catalogue index is unavailable')).toBeInTheDocument();
    expect(screen.getByText(/req-7/)).toBeInTheDocument();
  });

  it('explains a 403 rather than showing an empty table', async () => {
    renderWithProviders(<ProductsPage />, { capabilities: ['devices:read'], routes: [listRoute(() => errorResponse(403, 'You do not have permission to do that.'))] });

    expect(await screen.findByText('Catalogue access required')).toBeInTheDocument();
    expect(screen.queryByText('No products match these filters. Create the first product to start the catalogue.')).not.toBeInTheDocument();
  });

  it('offers no mutation to a read-only operator', async () => {
    renderWithProviders(<ProductsPage />, { capabilities: VIEWER_CAPABILITIES, routes: [listRoute(() => jsonResponse(paged([sensor])))] });

    expect(await screen.findByText('AURS')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New product' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument();
    // A reader still needs the filter affordances.
    expect(screen.getByLabelText('Search')).toBeInTheDocument();
  });

  it('says when nothing matched', async () => {
    renderWithProviders(<ProductsPage />, { routes: [listRoute(() => jsonResponse(paged([])))] });

    expect(await screen.findByText('No products match these filters. Create the first product to start the catalogue.')).toBeInTheDocument();
  });
});
