import { useEffect, useState } from 'react';

/**
 * Debounces a rapidly changing value.
 *
 * Used for free-text filters so a search box does not issue a request per keystroke. The timer is
 * cleared on unmount and on every change, which is the behaviour a filter input needs; anything more
 * elaborate belongs in a request-cancellation strategy rather than here.
 */
export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
