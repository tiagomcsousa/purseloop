import { HttpResourceRef } from '@angular/common/http';
import { computed, effect, Signal, signal, untracked } from '@angular/core';

/**
 * A resource ignores `reload` while it loads or reloads, and that answer may be from before the change. So this waits
 * for it and then loads again. The result is false from the change until the answer after it has arrived.
 */
export function reloadAfterChanges(
  resource: HttpResourceRef<unknown>,
  changes: Signal<number>,
): Signal<boolean> {
  const seen = signal(untracked(changes));
  effect(() => {
    const count = changes();
    if (count === untracked(seen) || resource.isLoading() || resource.status() === 'idle') return;
    seen.set(count);
    untracked(() => resource.reload());
  });
  return computed(() => seen() === changes() && !resource.isLoading());
}
