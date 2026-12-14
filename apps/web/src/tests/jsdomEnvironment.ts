import type { Environment } from 'vitest/environments';
import { builtinEnvironments } from 'vitest/environments';

/**
 * Node 22+ undici `fetch` rejects jsdom's AbortSignal across realms.
 * Preserve Node's native AbortController/AbortSignal so MSW and fetch share one realm.
 */
const jsdomWithNativeAbort: Environment = {
  ...builtinEnvironments.jsdom,
  name: 'jsdom-native-abort',
  async setup(global, options) {
    const NativeAbortController = globalThis.AbortController;
    const NativeAbortSignal = globalThis.AbortSignal;
    const result = await builtinEnvironments.jsdom.setup(global, options);
    Object.defineProperty(global, 'AbortController', {
      value: NativeAbortController,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(global, 'AbortSignal', {
      value: NativeAbortSignal,
      writable: true,
      configurable: true,
    });
    return result;
  },
};

export default jsdomWithNativeAbort;
