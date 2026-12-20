/** A synchronous notification local to its owner. New subscribers start with
 * the next emission. Removing a subscriber during delivery takes effect now. */
export function createSignal<T>() {
  const listeners = new Set<(value: T) => void>();
  return {
    subscribe(listener: (value: T) => void) {
      const entry = (value: T) => listener(value);
      listeners.add(entry);
      return () => {
        listeners.delete(entry);
      };
    },
    emit(value: T) {
      for (const listener of [...listeners])
        if (listeners.has(listener)) listener(value);
    },
  };
}
