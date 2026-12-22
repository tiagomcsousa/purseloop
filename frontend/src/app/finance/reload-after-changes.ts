import { HttpResourceRef } from '@angular/common/http';
import { effect, Signal, untracked } from '@angular/core';

/**
 * A resource ignores `reload` while it loads or reloads, and that answer may be from before the change. So this waits
 * for it and then loads again.
 */
export function reloadAfterChanges(
  resource: HttpResourceRef<unknown>,
  changes: Signal<number>,
): void {
  let seen = untracked(changes);
  effect(() => {
    const count = changes();
    if (count === seen || resource.isLoading() || resource.status() === 'idle') return;
    seen = count;
    untracked(() => resource.reload());
  });
}
