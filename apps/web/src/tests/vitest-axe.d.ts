import type { TestingLibraryMatchers } from '@testing-library/jest-dom/matchers';
import type { AxeMatchers } from 'vitest-axe/matchers';

declare module 'vitest' {
  interface Assertion<T = unknown>
    extends AxeMatchers, TestingLibraryMatchers<typeof expect.stringContaining, T> {
    toHaveNoViolations(): T;
  }
  interface AsymmetricMatchersContaining extends AxeMatchers {
    toHaveNoViolations(): unknown;
  }
}
