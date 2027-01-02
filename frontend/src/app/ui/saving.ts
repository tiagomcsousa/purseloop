import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { errorKey } from './error-message';
import { Sheets } from './sheets';
import { Toasts } from './toasts';

/** Sends what a form saves or deletes, one request at a time. Provide one for each form. */
@Injectable()
export class Saving {
  readonly busy = signal(false);
  /** The key of the message that says why it failed. */
  readonly failure = signal<string | null>(null);
  /** True while the form asks whether to delete. */
  readonly confirming = signal(false);
  /** An answer was lost, so what was sent may be stored. */
  readonly mayBeStored = signal(false);
  protected readonly toasts = inject(Toasts);
  protected readonly sheets = inject(Sheets);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);
  private open = true;

  constructor() {
    this.destroyRef.onDestroy(() => (this.open = false));
  }

  /** Keeps the form open while it saves, and asks before its changes are lost. */
  protect(isChanged: () => boolean, question = () => 'common.discard.changes'): void {
    const release = this.sheets.protect({ busy: this.busy.asReadonly(), isChanged, question });
    this.destroyRef.onDestroy(release);
  }

  /**
   * The form can still go away before the answer comes, for example when the session ends. Then `finish` does not run,
   * and a failure is a toast.
   */
  async send<T>(
    work: () => Promise<T>,
    finish: (result: T) => void,
    failureKey: (error: unknown) => string = errorKey,
  ): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.failure.set(null);
    try {
      const result = await work();
      if (this.open) finish(result);
    } catch (error) {
      const failure = failureKey(error);
      this.failure.set(failure);
      if (!isRefusal(error)) this.mayBeStored.set(true);
      this.busy.set(false);
      this.confirming.set(false);
      if (!this.open) void this.toasts.show(this.transloco.translate(failure));
    }
  }
}

function isRefusal(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500;
}
