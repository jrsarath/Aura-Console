import type { TestingLibraryMatchers } from '@testing-library/jest-dom/matchers';

/**
 * Typed DOM matchers for Vitest.
 *
 * `@testing-library/jest-dom` ships its own Vitest augmentation (`types/vitest.d.ts`), but it declares
 * `interface Assertion<T = any>` while Vitest 5's own interface takes two parameters
 * (`Assertion<R extends void | Promise<void> = void, T = unknown>`). TypeScript requires identical type
 * parameter lists for interface merging, so the two do not merge — and because `skipLibCheck` is on, the
 * mismatch is silent and every `toBeInTheDocument()`-style matcher loses its type.
 *
 * Rather than pin Vitest down to match the library (the installed version of jest-dom 7 has the same
 * one-parameter declaration), the augmentation is restated here with the correct arity:
 * `E` is the element type (anything, matching the library's own usage) and `R` is the return type that
 * Vitest's chaining expects.
 *
 * The runtime side is unaffected and already correct — `src/test/setup.ts` imports
 * `@testing-library/jest-dom/vitest`, which installs the matchers for real.
 */
/* eslint-disable @typescript-eslint/no-empty-object-type, @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars --
 * Declaration merging requires an empty body and exactly the library's generic parameters: `T` exists so
 * the signature matches Vitest's, not because it is used here, and `E` is `any` because the matchers must
 * accept a plain value (an element or a `null` query result), which is what jest-dom itself passes. */
declare module 'vitest' {
  interface Assertion<R = void, T = unknown> extends TestingLibraryMatchers<any, R> {}
  interface AsymmetricMatchersContaining extends TestingLibraryMatchers<any, any> {}
}
