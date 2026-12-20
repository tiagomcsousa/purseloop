import { DestroyRef, DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { today } from './calendar';

/** An installed app can stay open for days, so the date is read again each time the user comes back to it. */
@Injectable({ providedIn: 'root' })
export class CurrentDate {
  private readonly date = signal(today());
  readonly value = this.date.asReadonly();

  constructor() {
    const document = inject(DOCUMENT);
    const update = () => this.date.set(today());
    document.addEventListener('visibilitychange', update);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('visibilitychange', update));
  }
}
