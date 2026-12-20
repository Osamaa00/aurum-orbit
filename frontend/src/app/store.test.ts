import { describe, expect, it, vi } from 'vitest';
import { Store } from './store';

describe('Store', () => {
  it('merges patches immutably and notifies subscribers', () => {
    const store = new Store({ a: 1, b: 'x' });
    const before = store.get();
    const listener = vi.fn();
    store.subscribe(listener);
    store.update({ a: 2 });
    expect(store.get()).toEqual({ a: 2, b: 'x' });
    expect(before).toEqual({ a: 1, b: 'x' });
    expect(listener).toHaveBeenCalledWith({ a: 2, b: 'x' }, before);
  });

  it('select only fires when the slice changes', () => {
    const store = new Store({ a: 1, b: 1 });
    const listener = vi.fn();
    store.select((s) => s.a, listener, false);
    store.update({ b: 2 });
    store.update((s) => ({ a: s.a + 1 }));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(2, 1);
  });

  it('unsubscribes', () => {
    const store = new Store({ a: 1 });
    const listener = vi.fn();
    const off = store.subscribe(listener);
    off();
    store.update({ a: 2 });
    expect(listener).not.toHaveBeenCalled();
  });
});
