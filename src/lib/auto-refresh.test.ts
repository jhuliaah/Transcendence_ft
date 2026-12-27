import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startAutoRefresh } from './auto-refresh';

let visibilityDescriptor: PropertyDescriptor | undefined;

describe('automatic page-data refresh', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    visibilityDescriptor = Object.getOwnPropertyDescriptor(document, 'visibilityState');
  });

  afterEach(() => {
    if (visibilityDescriptor) {
      Object.defineProperty(document, 'visibilityState', visibilityDescriptor);
    } else {
      Reflect.deleteProperty(document, 'visibilityState');
    }

    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('refreshes on focus and periodically, then removes its listeners', async () => {
    const refresh = vi.fn().mockResolvedValue(undefined);
    const stop = startAutoRefresh(refresh);

    window.dispatchEvent(new Event('focus'));
    await Promise.resolve();
    expect(refresh).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(5_000);
    expect(refresh).toHaveBeenCalledTimes(2);

    stop();
    window.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('waits while hidden and refreshes when the tab becomes visible', async () => {
    const refresh = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden'
    });

    const stop = startAutoRefresh(refresh);
    window.dispatchEvent(new Event('focus'));
    vi.advanceTimersByTime(5_000);
    expect(refresh).not.toHaveBeenCalled();

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible'
    });
    document.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
    expect(refresh).toHaveBeenCalledOnce();

    stop();
  });
});
