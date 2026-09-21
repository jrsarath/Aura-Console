import { describe, expect, it } from 'vitest';
import { cn } from './utils';

describe('cn', () => {
  it('joins class names', () => {
    expect(cn('a', 'b')).toBe('a b');
  });

  it('drops falsy values', () => {
    // Written as calls rather than literals so the case mirrors real usage (`enabled && 'class'`).
    const conditionalClass = (enabled: boolean) => enabled && 'conditional';

    expect(cn('a', conditionalClass(false), undefined, null, 'c')).toBe('a c');
  });

  it('keeps a conditional class when the condition holds', () => {
    const conditionalClass = (enabled: boolean) => enabled && 'conditional';

    expect(cn('a', conditionalClass(true))).toBe('a conditional');
  });

  it('resolves conflicting tailwind utilities in favour of the last one', () => {
    expect(cn('p-2', 'p-4')).toBe('p-4');
    expect(cn('text-sm', 'text-lg')).toBe('text-lg');
  });

  it('keeps utilities that do not conflict', () => {
    expect(cn('px-2', 'py-4')).toBe('px-2 py-4');
  });

  it('supports conditional object syntax', () => {
    expect(cn('base', { active: true, disabled: false })).toBe('base active');
  });
});
