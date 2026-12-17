import { describe, expect, it } from 'vitest';
import {
  allowedTransitions,
  canTransition,
  defineTransitions,
  isApiErrorCode,
  isRequestId,
  isTerminalState,
  isUuid,
} from './index.js';

describe('state machine helpers', () => {
  const table = defineTransitions({
    draft: ['active', 'cancelled'],
    active: ['completed', 'cancelled'],
    completed: [],
    cancelled: [],
  } as const);

  it('enumerates allowed and forbidden transitions', () => {
    expect(canTransition(table, 'draft', 'active')).toBe(true);
    expect(canTransition(table, 'completed', 'active')).toBe(false);
    expect(allowedTransitions(table, 'active')).toEqual(['completed', 'cancelled']);
    expect(isTerminalState(table, 'cancelled')).toBe(true);
    expect(isTerminalState(table, 'draft')).toBe(false);
  });

  it('freezes transition tables', () => {
    expect(Object.isFrozen(table)).toBe(true);
  });
});

describe('http helpers', () => {
  it('validates request IDs and UUIDs', () => {
    expect(isRequestId('req-12345678')).toBe(true);
    expect(isRequestId('short')).toBe(false);
    expect(isRequestId('bad id with spaces')).toBe(false);
    expect(isUuid('01890a5d-ac96-774b-bcce-b302099a8057')).toBe(true);
    expect(isUuid('AURS-000001')).toBe(false);
  });

  it('recognises closed error codes', () => {
    expect(isApiErrorCode('INVALID_TRANSITION')).toBe(true);
    expect(isApiErrorCode('SOMETHING_ELSE')).toBe(false);
  });
});
