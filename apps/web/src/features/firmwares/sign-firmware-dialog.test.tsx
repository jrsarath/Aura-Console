import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SignFirmwareDialog } from '@/features/firmwares/sign-firmware-dialog';
import { errorResponse, jsonResponse, makeFirmware, renderWithProviders, type RouteStub } from '@/test/test-utils';

/**
 * The signing dialog.
 *
 * Signing is the highest-consequence action in the dashboard: the output boots on real devices. These
 * tests pin down what the dialog states before the request (which exact file, which key region) and
 * what it reports afterwards, plus the two ways it could cause a bad signature — firing twice, or
 * showing a stale digest for a different artifact.
 */

const firmware = makeFirmware({
  id: 'firmware-1',
  filename: 'aura-1.4.2.bin',
  relativePath: 'shelf/aura-1.4.2.bin',
  size: 2 * 1024 * 1024,
});

const signRoute = (respond: RouteStub['respond']): RouteStub => ({ method: 'POST', path: '/api/admin/signing/sign', respond });

const signedPayload = {
  firmware: {
    id: firmware.id,
    relativePath: firmware.relativePath,
    filename: firmware.filename,
    device: firmware.device,
    hardwareRevision: firmware.hardwareRevision,
    size: firmware.size,
  },
  algorithm: 'ECDSA P-256 / SHA-256',
  keyFingerprint: '9f3a1b2c4d5e6f708192a3b4c5d6e7f8',
  artifactSha256: 'b1946ac92492d2347c6235b4d2611184aa1f5f9e6f0b7a1f0c5d3e2b1a0f9e8d',
  signatureBase64: 'MEUCIQD',
  signedBy: 'admin@aura.test',
};

const renderDialog = (routes: RouteStub[] = []) =>
  renderWithProviders(<SignFirmwareDialog firmware={firmware} open onOpenChange={() => undefined} />, { user: null, routes });

describe('SignFirmwareDialog', () => {
  it('names the artifact, its size and its path before anything is signed', async () => {
    renderDialog();

    expect(await screen.findByRole('heading', { name: 'Sign this firmware?' })).toBeInTheDocument();
    expect(screen.getByText('aura-1.4.2.bin')).toBeInTheDocument();
    expect(screen.getByText('shelf/aura-1.4.2.bin')).toBeInTheDocument();
    expect(screen.getByText('aura-sensor · rev rev-c')).toBeInTheDocument();
    expect(screen.getByText('2.0 MiB')).toBeInTheDocument();
  });

  it('signs the artifact that is on screen and reports the resulting digest', async () => {
    const user = userEvent.setup();
    const { calls } = renderDialog([signRoute(() => jsonResponse(signedPayload))]);

    await user.click(await screen.findByRole('button', { name: 'Sign firmware' }));

    expect(await screen.findByRole('heading', { name: 'Firmware signed' })).toBeInTheDocument();
    expect(screen.getByText('ECDSA P-256 / SHA-256')).toBeInTheDocument();
    expect(screen.getByText('9f3a1b2c4d5e6f708192a3b4c5d6e7f8')).toBeInTheDocument();
    expect(screen.getByText(signedPayload.artifactSha256)).toBeInTheDocument();
    expect(screen.getByText('admin@aura.test')).toBeInTheDocument();

    const signed = calls.filter(call => call.method === 'POST' && call.url.includes('/api/admin/signing/sign'));
    expect(signed).toHaveLength(1);
    expect(String(signed[0].init?.body)).toContain('firmware-1');
  });

  it('reports a refused signing request and leaves the artifact unsigned', async () => {
    const user = userEvent.setup();
    renderDialog([signRoute(() => errorResponse(403, 'Signing key is not configured'))]);

    await user.click(await screen.findByRole('button', { name: 'Sign firmware' }));

    expect(await screen.findByText('Signing failed')).toBeInTheDocument();
    expect(screen.getByText('Signing key is not configured')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Firmware signed' })).not.toBeInTheDocument();
  });

  it('blocks a second request while the first is still in flight', async () => {
    const user = userEvent.setup();
    let respondToSign: ((response: Response) => void) | undefined;
    const { calls } = renderDialog([
      signRoute(
        () =>
          new Promise<Response>(resolve => {
            respondToSign = resolve;
          }),
      ),
    ]);

    await user.click(await screen.findByRole('button', { name: 'Sign firmware' }));

    expect(await screen.findByRole('button', { name: /signing/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();

    await act(async () => {
      respondToSign?.(jsonResponse(signedPayload));
    });

    expect(await screen.findByRole('heading', { name: 'Firmware signed' })).toBeInTheDocument();
    expect(calls.filter(call => call.method === 'POST' && call.url.includes('/api/admin/signing/sign'))).toHaveLength(1);
  });

  it('starts clean when reopened, so a previous digest is never shown for another artifact', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ReopenableDialog />, { user: null, routes: [signRoute(() => jsonResponse(signedPayload))] });

    await user.click(await screen.findByRole('button', { name: 'Sign firmware' }));
    expect(await screen.findByRole('heading', { name: 'Firmware signed' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Done' }));
    await user.click(screen.getByRole('button', { name: 'Open signing' }));

    expect(await screen.findByRole('heading', { name: 'Sign this firmware?' })).toBeInTheDocument();
    expect(screen.queryByText(signedPayload.artifactSha256)).not.toBeInTheDocument();
  });
});

/** Mirrors how `FirmwaresPage` drives the dialog: a parent owning the open state. */
function ReopenableDialog() {
  const [open, setOpen] = useState(true);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open signing
      </button>
      <SignFirmwareDialog firmware={firmware} open={open} onOpenChange={setOpen} />
    </>
  );
}
