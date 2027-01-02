import { afterNextRender } from '@angular/core';

/** Whether the values differ from those a form opened with. */
export function changesIn(values: () => unknown[]): () => boolean {
  let before: string | undefined;
  afterNextRender(() => (before = JSON.stringify(values())));
  return () => {
    // Read first, so that an effect follows the values from the start.
    const now = JSON.stringify(values());
    return before !== undefined && now !== before;
  };
}
