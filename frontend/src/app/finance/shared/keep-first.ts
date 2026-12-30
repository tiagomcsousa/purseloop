import { HttpResourceRef } from '@angular/common/http';
import { linkedSignal, Signal } from '@angular/core';

/** The first value loaded from now on, so that a later one does not replace what the user is editing. */
export function keepFirst<T>(
  resource: HttpResourceRef<unknown>,
  value: Signal<T | undefined>,
): Signal<T | undefined> {
  return linkedSignal<T | undefined, T | undefined>({
    source: () => (resource.isLoading() ? undefined : value()),
    computation: (loaded, previous) => previous?.value ?? loaded,
  }).asReadonly();
}
