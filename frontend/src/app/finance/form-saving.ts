import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { Sheets } from '../ui/sheets';
import { Toasts } from '../ui/toasts';
import { errorKey } from './error-message';

/** Sends what a form in a sheet saves or deletes. Provide one for each form. */
@Injectable()
export class FormSaving {
  readonly busy = signal(false);
  /** The key of the message that says why it failed. */
  readonly failure = signal<string | null>(null);
  /** True while the form asks whether to delete. */
  readonly confirming = signal(false);
  private readonly sheets = inject(Sheets);
  private readonly toasts = inject(Toasts);
  private readonly transloco = inject(TranslocoService);
  private open = true;

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.open = false));
  }

  /** The work returns the message to show when it is done. */
  async send(work: () => Promise<string>, generalFailure?: string): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.failure.set(null);
    try {
      const message = await work();
      if (this.open) void this.sheets.close();
      void this.toasts.show(message);
    } catch (error) {
      const failure = errorKey(error, generalFailure);
      this.failure.set(failure);
      this.busy.set(false);
      this.confirming.set(false);
      // The user may have closed the form before the answer came.
      if (!this.open) void this.toasts.show(this.transloco.translate(failure));
    }
  }
}
