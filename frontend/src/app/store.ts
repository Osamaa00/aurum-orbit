type Listener<S> = (state: S, previous: S) => void;

/**
 * Tiny observable store (Observer pattern). State is replaced immutably;
 * subscribers can watch a slice and are only called when it changes.
 */
export class Store<S extends object> {
  private listeners = new Set<Listener<S>>();

  constructor(private state: S) {}

  get(): S {
    return this.state;
  }

  update(patch: Partial<S> | ((state: S) => Partial<S>)): void {
    const previous = this.state;
    const changes = typeof patch === 'function' ? patch(previous) : patch;
    this.state = { ...previous, ...changes };
    for (const listener of this.listeners) listener(this.state, previous);
  }

  subscribe(listener: Listener<S>): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Call ``listener`` with the selected slice whenever it changes (by ===). */
  select<T>(selector: (state: S) => T, listener: (value: T, previous: T) => void, fireNow = true): () => void {
    if (fireNow) {
      const value = selector(this.state);
      listener(value, value);
    }
    return this.subscribe((state, previous) => {
      const next = selector(state);
      const prev = selector(previous);
      if (next !== prev) listener(next, prev);
    });
  }
}
