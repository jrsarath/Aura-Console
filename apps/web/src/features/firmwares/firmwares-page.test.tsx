import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FirmwaresPage } from '@/features/firmwares/firmwares-page';
import { VIEWER_CAPABILITIES, errorResponse, jsonResponse, makeFirmware, renderWithProviders, type RouteStub } from '@/test/test-utils';
import type { FirmwareRecord, Paged } from '@/types/api';

/**
 * The firmware inventory screen.
 *
 * It is the screen an operator uses to decide what to flash, so the tests focus on the states that
 * decide whether they can trust it: the signature state of each artifact, what happens when the shelf
 * or a download cannot be read, and that a signing control is only offered to someone who can use it.
 *
 * Failures use 4xx statuses deliberately — the query client retries 5xx, which would add real timers to
 * these tests without changing what they assert.
 */

const devicesRoute: RouteStub = {
  path: '/api/admin/devices',
  respond: () =>
    jsonResponse({
      items: [
        {
          device: 'aura-sensor',
          firmwareCount: 1,
          revisions: ['rev-c'],
          latest: null,
          totalBytes: 1024,
          downloads: { downloadCount: 0, failedCount: 0, lastDownloadAt: null },
        },
      ],
    }),
};

const paged = (items: FirmwareRecord[]): Paged<FirmwareRecord> => ({ items, page: 1, pageSize: 25, total: items.length, totalPages: items.length > 0 ? 1 : 0 });

const listRoute = (respond: RouteStub['respond']): RouteStub => ({ path: '/api/admin/firmwares', respond });

/** Registered ahead of the list route: the stub matcher takes the first path substring that fits. */
const downloadRoute = (respond: RouteStub['respond']): RouteStub => ({ path: '/api/admin/firmwares/firmware-1/download', respond });

const signed = makeFirmware({
  id: 'firmware-1',
  filename: 'aura-1.4.2.bin',
  size: 2 * 1024 * 1024,
  signature: {
    algorithm: 'ECDSA P-256 / SHA-256',
    keyFingerprint: '9f3a1b2c4d5e6f70',
    artifactSha256: 'a'.repeat(64),
    signedByEmail: 'admin@aura.test',
    createdAt: '2026-01-02T10:00:00.000Z',
  },
});
const unsigned = makeFirmware({ id: 'firmware-2', filename: 'aura-draft.bin', size: 2048 });

describe('FirmwaresPage', () => {
  it('lists the artifacts with their signature state', async () => {
    renderWithProviders(<FirmwaresPage />, { routes: [devicesRoute, listRoute(() => jsonResponse(paged([signed, unsigned])))] });

    expect(await screen.findByText('aura-1.4.2.bin')).toBeInTheDocument();
    expect(screen.getByText('2.0 MiB')).toBeInTheDocument();
    expect(screen.getByText('Signed')).toBeInTheDocument();
    expect(screen.getByText('aura-draft.bin')).toBeInTheDocument();
    expect(screen.getByText('Unsigned')).toBeInTheDocument();
    // One signing control per row, for an operator who holds `signing:sign`.
    expect(screen.getAllByRole('button', { name: 'Sign' })).toHaveLength(2);
  });

  it('says when nothing matched rather than showing an empty table', async () => {
    renderWithProviders(<FirmwaresPage />, { routes: [devicesRoute, listRoute(() => jsonResponse(paged([])))] });

    expect(await screen.findByText('No firmware matches these filters.')).toBeInTheDocument();
  });

  it('shows the failure and its request id when the shelf cannot be read, and recovers on retry', async () => {
    const user = userEvent.setup();
    let attempts = 0;

    renderWithProviders(<FirmwaresPage />, {
      routes: [
        devicesRoute,
        listRoute(() => {
          attempts += 1;
          return attempts === 1 ? errorResponse(400, 'Firmware directory is not readable', 'req-42') : jsonResponse(paged([signed]));
        }),
      ],
    });

    expect(await screen.findByText('Could not load this data')).toBeInTheDocument();
    expect(screen.getByText('Firmware directory is not readable')).toBeInTheDocument();
    expect(screen.getByText(/req-42/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('aura-1.4.2.bin')).toBeInTheDocument();
    expect(screen.queryByText('Could not load this data')).not.toBeInTheDocument();
  });

  it('reports a failed download instead of leaving the operator guessing', async () => {
    const user = userEvent.setup();

    renderWithProviders(<FirmwaresPage />, {
      routes: [devicesRoute, downloadRoute(() => errorResponse(500, 'Artifact is missing from the shelf')), listRoute(() => jsonResponse(paged([signed])))],
    });

    await user.click(await screen.findByRole('button', { name: 'Download' }));

    expect(await screen.findByText('Download failed')).toBeInTheDocument();
    expect(screen.getByText('Artifact is missing from the shelf')).toBeInTheDocument();
    // The inventory stays usable; a failed download must not blank the screen.
    expect(screen.getByText('aura-1.4.2.bin')).toBeInTheDocument();
  });

  it('does not offer signing to an operator who cannot sign', async () => {
    renderWithProviders(<FirmwaresPage />, { capabilities: VIEWER_CAPABILITIES, routes: [devicesRoute, listRoute(() => jsonResponse(paged([signed])))] });

    expect(await screen.findByText('aura-1.4.2.bin')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download' })).toBeInTheDocument();
    expect(screen.queryAllByRole('button', { name: 'Sign' })).toHaveLength(0);
  });

  it('still lists the inventory when the device filter options cannot be loaded', async () => {
    renderWithProviders(<FirmwaresPage />, {
      routes: [{ path: '/api/admin/devices', respond: () => errorResponse(403, 'You do not have permission to do that.') }, listRoute(() => jsonResponse(paged([unsigned])))],
    });

    expect(await screen.findByText('aura-draft.bin')).toBeInTheDocument();
    expect(screen.getByLabelText('Device')).toBeInTheDocument();
  });
});
