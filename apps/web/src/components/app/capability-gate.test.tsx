import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { CapabilityGate } from '@/components/app/capability-gate';
import { makeUser, renderWithProviders, VIEWER_CAPABILITIES, ALL_CAPABILITIES } from '@/test/test-utils';

/**
 * Capability gating is a presentation concern — the server enforces authorization independently — but
 * a mistake here either hides working features or offers buttons that always fail. Both directions are
 * covered.
 */
describe('CapabilityGate', () => {
  it('shows content when the operator holds the capability', async () => {
    renderWithProviders(
      <CapabilityGate capability="signing:sign">
        <button type="button">Sign firmware</button>
      </CapabilityGate>,
      { user: makeUser({ role: 'operator' }), capabilities: ALL_CAPABILITIES },
    );

    expect(await screen.findByRole('button', { name: 'Sign firmware' })).toBeInTheDocument();
  });

  it('hides content when the operator does not hold the capability', async () => {
    renderWithProviders(
      <div>
        <CapabilityGate capability="devices:read">
          <span>devices link</span>
        </CapabilityGate>
        <CapabilityGate capability="signing:sign">
          <button type="button">Sign firmware</button>
        </CapabilityGate>
      </div>,
      { user: makeUser({ role: 'viewer' }), capabilities: VIEWER_CAPABILITIES },
    );

    // The permitted gate rendering proves the session resolved, so the absence below is meaningful
    // rather than a side effect of the gate not having rendered yet.
    expect(await screen.findByText('devices link')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign firmware' })).not.toBeInTheDocument();
  });

  it('renders the fallback instead of the gated content', async () => {
    renderWithProviders(
      <CapabilityGate capability="users:manage" fallback={<span>Ask an administrator</span>}>
        <button type="button">Add operator</button>
      </CapabilityGate>,
      { user: makeUser({ role: 'viewer' }), capabilities: VIEWER_CAPABILITIES },
    );

    expect(await screen.findByText('Ask an administrator')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add operator' })).not.toBeInTheDocument();
  });

  it('shows nothing by default when gated content is not permitted', async () => {
    renderWithProviders(
      <div>
        <span>always visible</span>
        <CapabilityGate capability="audit:read">
          <span>audit link</span>
        </CapabilityGate>
      </div>,
      { user: makeUser({ role: 'viewer' }), capabilities: VIEWER_CAPABILITIES },
    );

    expect(await screen.findByText('always visible')).toBeInTheDocument();
    expect(screen.queryByText('audit link')).not.toBeInTheDocument();
  });

  it('grants nothing when there is no session', async () => {
    renderWithProviders(
      <div>
        <span>always visible</span>
        <CapabilityGate capability="users:manage">
          <span>admin only</span>
        </CapabilityGate>
      </div>,
      { user: null },
    );

    expect(await screen.findByText('always visible')).toBeInTheDocument();
    expect(screen.queryByText('admin only')).not.toBeInTheDocument();
  });
});
