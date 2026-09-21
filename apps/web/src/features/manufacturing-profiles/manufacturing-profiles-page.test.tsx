import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ManufacturingProfilesPage } from '@/features/manufacturing-profiles/manufacturing-profiles-page';
import {
  VIEWER_CAPABILITIES,
  errorResponse,
  jsonResponse,
  makeHardwareRevision,
  makeManufacturingProfile,
  makeProduct,
  renderWithProviders,
  type RouteStub,
} from '@/test/test-utils';
import type { HardwareRevisionRecord, Paged } from '@/types/api';

/**
 * Manufacturing profiles — the configuration boundary the future provisioning pass builds on.
 *
 * The two filters are the substance of the screen: a profile is only meaningful for a product and a
 * revision that belong together, and the revision options are therefore scoped to the chosen product.
 * The tests pin that dependency, the request shape a create sends (whole sections, none of them invented
 * when blank), and the rule that this record stores configuration rather than credential material.
 *
 * Failures use 4xx statuses deliberately — the query client retries 5xx, which would add real timers to
 * these tests without changing what they assert.
 */

const paged = <T,>(items: T[]): Paged<T> => ({ items, page: 1, pageSize: 25, total: items.length, totalPages: items.length > 0 ? 1 : 0 });

const optionsPaged = <T,>(items: T[]): Paged<T> => ({ items, page: 1, pageSize: 100, total: items.length, totalPages: items.length > 0 ? 1 : 0 });

const profilesRoute = (respond: RouteStub['respond']): RouteStub => ({ path: '/api/admin/manufacturing-profiles', respond });
const productsRoute = (respond: RouteStub['respond']): RouteStub => ({ path: '/api/admin/products', respond });
const revisionsRoute = (respond: RouteStub['respond']): RouteStub => ({ path: '/api/admin/hardware-revisions', respond });

const sensor = makeProduct({ id: 'product-1', code: 'AURS', name: 'Aura Sensor' });
const plug = makeProduct({ id: 'product-2', code: 'AUSP', name: 'Aura Plug', slug: 'aura-plug' });

const sensorRevisions: HardwareRevisionRecord[] = [makeHardwareRevision({ id: 'revision-1', code: 'REV-A' })];
const plugRevisions: HardwareRevisionRecord[] = [
  makeHardwareRevision({ id: 'revision-2', productId: 'product-2', productCode: 'AUSP', productName: 'Aura Plug', code: 'REV-B' }),
];

/** Answers the revision-option query with whichever product the request asked for. */
const revisionsByProduct = (_init: RequestInit | undefined, url: string) =>
  jsonResponse(optionsPaged(url.includes('productId=product-2') ? plugRevisions : sensorRevisions));

const profile = makeManufacturingProfile({ id: 'profile-1' });

describe('ManufacturingProfilesPage', () => {
  it('lists what a profile configures', async () => {
    renderWithProviders(<ManufacturingProfilesPage />, {
      routes: [productsRoute(() => jsonResponse(optionsPaged([sensor, plug]))), revisionsRoute(revisionsByProduct), profilesRoute(() => jsonResponse(paged([profile])))],
    });

    expect(await screen.findByText('Standard build')).toBeInTheDocument();
    expect(screen.getByText('AURS')).toBeInTheDocument();
    expect(screen.getByText('REV-A')).toBeInTheDocument();
    expect(screen.getByText('esptool')).toBeInTheDocument();
    // Matter identifiers are public values, so they are shown inline rather than hidden behind a dialog.
    expect(screen.getByText('VID 4660')).toBeInTheDocument();
    expect(screen.getByText('PID 1')).toBeInTheDocument();
    expect(screen.getByText('Type 262')).toBeInTheDocument();
    expect(screen.getByText('IDF v5.4')).toBeInTheDocument();
    expect(screen.getByText('Matter 1.4')).toBeInTheDocument();
  });

  it('applies both filters from the URL and scopes the revision options to the product', async () => {
    const { calls } = renderWithProviders(<ManufacturingProfilesPage />, {
      route: '/manufacturing-profiles?productId=product-1&hardwareRevisionId=revision-1',
      routes: [productsRoute(() => jsonResponse(optionsPaged([sensor, plug]))), revisionsRoute(revisionsByProduct), profilesRoute(() => jsonResponse(paged([profile])))],
    });

    expect(await screen.findByText('Standard build')).toBeInTheDocument();

    expect(screen.getByLabelText('Product')).toHaveValue('product-1');
    expect(screen.getByRole('combobox', { name: 'Hardware revision' })).toHaveValue('revision-1');
    // Both filters are pushed to the server; the revision dropdown is not the full revision list.
    expect(calls.some(call => call.url.includes('/api/admin/manufacturing-profiles') && call.url.includes('hardwareRevisionId=revision-1'))).toBe(true);
    expect(calls.some(call => call.url.includes('/api/admin/hardware-revisions') && call.url.includes('productId=product-1'))).toBe(true);
  });

  it('drops the revision filter when the product changes', async () => {
    const user = userEvent.setup();

    const { calls } = renderWithProviders(<ManufacturingProfilesPage />, {
      route: '/manufacturing-profiles?productId=product-1&hardwareRevisionId=revision-1',
      routes: [productsRoute(() => jsonResponse(optionsPaged([sensor, plug]))), revisionsRoute(revisionsByProduct), profilesRoute(() => jsonResponse(paged([profile])))],
    });

    await screen.findByText('Standard build');
    await user.selectOptions(screen.getByLabelText('Product'), 'product-2');

    // A revision belongs to one product, so keeping the old revision would filter for an impossible pair.
    await waitFor(() => {
      expect(
        calls.some(call => call.url.includes('/api/admin/manufacturing-profiles') && call.url.includes('productId=product-2') && !call.url.includes('hardwareRevisionId')),
      ).toBe(true);
    });
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Hardware revision' })).toHaveValue(''));
  });

  it('creates a profile for a product and revision pair, sending only the sections that were filled in', async () => {
    const user = userEvent.setup();
    let created: Record<string, unknown> | null = null;

    renderWithProviders(<ManufacturingProfilesPage />, {
      routes: [
        productsRoute(() => jsonResponse(optionsPaged([sensor, plug]))),
        revisionsRoute(revisionsByProduct),
        profilesRoute(() => jsonResponse(paged([profile]))),
        {
          method: 'POST',
          path: '/api/admin/manufacturing-profiles',
          respond: init => {
            created = JSON.parse(String(init?.body)) as Record<string, unknown>;
            return jsonResponse(makeManufacturingProfile({ id: 'profile-2', name: 'Pilot build' }), 201);
          },
        },
      ],
    });

    await user.click(await screen.findByRole('button', { name: 'New profile' }));

    const dialog = await screen.findByRole('dialog');
    const revisionSelect = within(dialog).getByRole('combobox', { name: 'Hardware revision' });
    // Until a product is chosen there is no revision list to choose from.
    expect(revisionSelect).toBeDisabled();
    expect(within(dialog).getByText('Choose a product first')).toBeInTheDocument();
    expect(within(dialog).getByRole('option', { name: 'AUSP — Aura Plug' })).toBeInTheDocument();

    await user.selectOptions(within(dialog).getByLabelText('Product'), 'product-2');
    await user.selectOptions(await within(dialog).findByRole('combobox', { name: 'Hardware revision' }), 'revision-2');

    await user.type(within(dialog).getByLabelText('Profile name'), 'Pilot build');
    await user.type(within(dialog).getByLabelText('Provisioning provider'), 'esptool');
    await user.type(within(dialog).getByLabelText('Device'), 'aura-plug');
    // The firmware reference's own revision field: the Identity section's revision is a select.
    await user.type(within(dialog).getByRole('textbox', { name: 'Hardware revision' }), 'rev-b');
    await user.type(within(dialog).getByLabelText('Filename'), 'aura-plug.bin');
    await user.type(within(dialog).getByLabelText('Vendor id'), '4660');

    await user.click(within(dialog).getByRole('button', { name: 'Create profile' }));

    await waitFor(() => expect(created).not.toBeNull());
    expect(created).toMatchObject({
      productId: 'product-2',
      hardwareRevisionId: 'revision-2',
      name: 'Pilot build',
      provisioningProvider: 'esptool',
    });
    expect(created).toMatchObject({ firmwareReference: { device: 'aura-plug', hardwareRevision: 'rev-b', filename: 'aura-plug.bin' } });
    // Blank sections are omitted rather than sent as empty objects, so the API keeps its defaults.
    expect(created).not.toHaveProperty('tooling');
    expect(created).not.toHaveProperty('commissioning');
    expect(created).toMatchObject({ matter: { vendorId: 4660 } });
  });

  it('requires the firmware reference to be complete or empty', async () => {
    const user = userEvent.setup();
    const { calls } = renderWithProviders(<ManufacturingProfilesPage />, {
      routes: [productsRoute(() => jsonResponse(optionsPaged([sensor]))), revisionsRoute(revisionsByProduct), profilesRoute(() => jsonResponse(paged([profile])))],
    });

    await user.click(await screen.findByRole('button', { name: 'New profile' }));

    const dialog = await screen.findByRole('dialog');
    await user.selectOptions(within(dialog).getByLabelText('Product'), 'product-1');
    await user.selectOptions(await within(dialog).findByRole('combobox', { name: 'Hardware revision' }), 'revision-1');
    await user.type(within(dialog).getByLabelText('Profile name'), 'Pilot build');
    await user.type(within(dialog).getByLabelText('Provisioning provider'), 'esptool');
    // A path with one segment missing would address no artifact at all.
    await user.type(within(dialog).getByLabelText('Device'), 'aura-sensor');

    await user.click(within(dialog).getByRole('button', { name: 'Create profile' }));

    expect(await within(dialog).findAllByText('Fill in all three parts, or leave all three empty')).toHaveLength(2);
    expect(calls.filter(call => call.method === 'POST')).toHaveLength(0);
  });

  it('holds no credential fields and says so', async () => {
    const user = userEvent.setup();

    renderWithProviders(<ManufacturingProfilesPage />, {
      routes: [productsRoute(() => jsonResponse(optionsPaged([sensor]))), revisionsRoute(revisionsByProduct), profilesRoute(() => jsonResponse(paged([profile])))],
    });

    await user.click(await screen.findByRole('button', { name: 'New profile' }));

    const dialog = await screen.findByRole('dialog');
    // The record is editable configuration, so it must never become a secret store.
    expect(dialog.querySelectorAll('input[type="password"]')).toHaveLength(0);
    expect(within(dialog).getByText(/never the credential itself/)).toBeInTheDocument();
    expect(within(dialog).getByRole('combobox', { name: 'Discriminator mode' })).toBeInTheDocument();
  });

  it('surfaces a rejected product and revision pair without closing the dialog', async () => {
    const user = userEvent.setup();

    renderWithProviders(<ManufacturingProfilesPage />, {
      routes: [
        productsRoute(() => jsonResponse(optionsPaged([sensor, plug]))),
        revisionsRoute(revisionsByProduct),
        profilesRoute(() => jsonResponse(paged([profile]))),
        {
          method: 'POST',
          path: '/api/admin/manufacturing-profiles',
          respond: () => errorResponse(400, 'Hardware revision does not belong to the product'),
        },
      ],
    });

    await user.click(await screen.findByRole('button', { name: 'New profile' }));

    const dialog = await screen.findByRole('dialog');
    await user.selectOptions(within(dialog).getByLabelText('Product'), 'product-2');
    await user.selectOptions(await within(dialog).findByRole('combobox', { name: 'Hardware revision' }), 'revision-2');
    await user.type(within(dialog).getByLabelText('Profile name'), 'Pilot build');
    await user.type(within(dialog).getByLabelText('Provisioning provider'), 'esptool');

    await user.click(within(dialog).getByRole('button', { name: 'Create profile' }));

    expect(await within(dialog).findByText('Could not create the profile')).toBeInTheDocument();
    expect(within(dialog).getByText('Hardware revision does not belong to the product')).toBeInTheDocument();
  });

  it('retires a profile by status and offers no delete', async () => {
    const user = userEvent.setup();
    let patched: unknown = null;
    let active = true;

    renderWithProviders(<ManufacturingProfilesPage />, {
      routes: [
        productsRoute(() => jsonResponse(optionsPaged([sensor]))),
        revisionsRoute(revisionsByProduct),
        profilesRoute(() => jsonResponse(paged([{ ...profile, active }]))),
        {
          method: 'PATCH',
          path: '/api/admin/manufacturing-profiles/profile-1',
          respond: init => {
            patched = JSON.parse(String(init?.body));
            active = false;
            return jsonResponse({ ...profile, active: false });
          },
        },
      ],
    });

    await screen.findByText('Standard build');
    await user.click(screen.getByRole('button', { name: 'Deactivate' }));

    const activate = await screen.findByRole('button', { name: 'Activate' });
    expect(within(activate.closest('tr')!).getByText('Inactive')).toBeInTheDocument();
    expect(patched).toEqual({ active: false });
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
  });

  it('replaces a section whole when editing', async () => {
    const user = userEvent.setup();
    let patched: Record<string, unknown> | null = null;

    renderWithProviders(<ManufacturingProfilesPage />, {
      routes: [
        productsRoute(() => jsonResponse(optionsPaged([sensor]))),
        revisionsRoute(revisionsByProduct),
        profilesRoute(() => jsonResponse(paged([profile]))),
        {
          method: 'PATCH',
          path: '/api/admin/manufacturing-profiles/profile-1',
          respond: init => {
            patched = JSON.parse(String(init?.body)) as Record<string, unknown>;
            return jsonResponse(profile);
          },
        },
      ],
    });

    await screen.findByText('Standard build');
    await user.click(screen.getByRole('button', { name: 'Edit' }));

    const dialog = await screen.findByRole('dialog');
    await user.clear(within(dialog).getByLabelText('Vendor id'));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(patched).not.toBeNull());
    // A saved section overwrites the stored one, so a cleared field is an explicit null.
    expect(patched).toMatchObject({ matter: { vendorId: null, productId: 1, deviceType: 262 } });
    // The profile has no firmware reference, so submitting the blank section clears it rather than omitting it.
    expect(patched).toHaveProperty('firmwareReference', null);
    expect(patched).toMatchObject({ commissioning: { discriminatorMode: 'random', passcodeMode: 'random' } });
  });

  it('explains a failure to read the profile list', async () => {
    renderWithProviders(<ManufacturingProfilesPage />, {
      routes: [productsRoute(() => jsonResponse(optionsPaged([sensor]))), revisionsRoute(revisionsByProduct), profilesRoute(() => errorResponse(400, 'Provider registry is unavailable', 'req-7'))],
    });

    expect(await screen.findByText('Could not load manufacturing profiles')).toBeInTheDocument();
    expect(screen.getByText('Provider registry is unavailable')).toBeInTheDocument();
    expect(screen.getByText(/req-7/)).toBeInTheDocument();
  });

  it('explains a 403 instead of showing an empty table', async () => {
    renderWithProviders(<ManufacturingProfilesPage />, {
      capabilities: ['devices:read'],
      routes: [profilesRoute(() => errorResponse(403, 'You do not have permission to do that.'))],
    });

    expect(await screen.findByText('Catalogue access required')).toBeInTheDocument();
    expect(screen.queryByText('No manufacturing profiles match these filters.')).not.toBeInTheDocument();
  });

  it('offers no mutation to a read-only operator', async () => {
    renderWithProviders(<ManufacturingProfilesPage />, {
      capabilities: VIEWER_CAPABILITIES,
      routes: [productsRoute(() => jsonResponse(optionsPaged([sensor]))), revisionsRoute(revisionsByProduct), profilesRoute(() => jsonResponse(paged([profile])))],
    });

    expect(await screen.findByText('Standard build')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New profile' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument();
  });
});
