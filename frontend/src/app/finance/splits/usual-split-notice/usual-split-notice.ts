import { Component, ElementRef, inject, signal } from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { Sheets } from '../../../ui/sheets';
import { Toasts } from '../../../ui/toasts';
import { errorKey } from '../../../ui/error-message';
import { UsualSplitStore } from '../usual-split-store';

/** Tells every member that the usual split went back to equal, until one of them decides what to do. */
@Component({
  imports: [TranslocoDirective],
  selector: 'pl-usual-split-notice',
  template: `
    @if (store.value()?.wasReset) {
      <section *transloco="let t; prefix: 'household.usualSplit'" [attr.aria-label]="t('title')">
        <p>{{ t('reset') }}</p>
        <div>
          <button type="button" class="main" [disabled]="saving()" (click)="open()">
            {{ t('set') }}
          </button>
          <button type="button" [disabled]="saving()" (click)="keepEqual()">
            {{ t('keepEqual') }}
          </button>
        </div>
      </section>
    }
  `,
  styleUrl: './usual-split-notice.scss',
  host: { tabindex: '-1', '(document:visibilitychange)': 'reloadWhenVisible()' },
})
export class UsualSplitNotice {
  protected readonly store = inject(UsualSplitStore);
  protected readonly saving = signal(false);
  private readonly sheets = inject(Sheets);
  private readonly toasts = inject(Toasts);
  private readonly transloco = inject(TranslocoService);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;

  constructor() {
    // Someone may have joined since. Does nothing during the first load.
    this.store.resource.reload();
  }

  protected reloadWhenVisible(): void {
    if (document.visibilityState === 'visible') this.store.resource.reload();
  }

  protected open(): void {
    void this.sheets.open('household.usualSplit.title', () =>
      import('../usual-split-editor/usual-split-editor').then((m) => m.UsualSplitEditor),
    );
  }

  protected async keepEqual(): Promise<void> {
    this.saving.set(true);
    try {
      // Another member may have set it since this notice appeared.
      const { wasReset, shares } = await this.store.loadLatest();
      // After a reset, everyone in the household is in it.
      const memberIds = shares.map(({ memberId }) => memberId);
      if (wasReset) await this.store.set({ method: 'EQUAL', memberIds }, memberIds);
      // The button that had the focus is gone.
      this.host.focus();
    } catch (error) {
      void this.toasts.show(this.transloco.translate(errorKey(error)));
    } finally {
      this.saving.set(false);
    }
  }
}
