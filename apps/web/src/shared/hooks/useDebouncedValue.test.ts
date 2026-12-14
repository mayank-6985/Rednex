import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDebouncedValue } from './useDebouncedValue';

describe('useDebouncedValue', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('delays updates until the debounce window settles', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ val }) => useDebouncedValue(val, 250), {
      initialProps: { val: 'initial' },
    });

    expect(result.current).toBe('initial');

    rerender({ val: 'amox' });
    expect(result.current).toBe('initial');

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(result.current).toBe('initial');

    rerender({ val: 'amoxicillin' });
    act(() => {
      vi.advanceTimersByTime(249);
    });
    expect(result.current).toBe('initial');

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe('amoxicillin');
  });
});
