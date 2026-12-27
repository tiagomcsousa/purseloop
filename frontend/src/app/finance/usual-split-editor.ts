import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { HouseholdStore } from '../household/household-store';
import { LanguageService } from '../language/language-service';
import { LoadState } from '../ui/load-state';
import { SheetHeader } from '../ui/sheet-header';
import { Sheets } from '../ui/sheets';
import { Toasts } from '../ui/toasts';
import { errorKey } from './error-message';
import { keepFirst } from './keep-first';
import { SplitDraft } from './split-draft';
import { SplitEditor } from './split-editor';
import { UsualSplitStore } from './usual-split-store';

/** A sheet of its own, or in the place of the settings. */
@Component({
  imports: [LoadState, SheetHeader, SplitEditor, TranslocoDirective],
  selector: 'pl-usual-split-editor',
  templateUrl: './usual-split-editor.html',
  styleUrl: './usual-split-editor.scss',
  host: { '[class.ion-content-scroll-host]': '!inSettings()' },
})
export class UsualSplitEditor {
  readonly inSettings = input(false);
  readonly closed = output();

  protected readonly household = inject(HouseholdStore);
  protected readonly store = inject(UsualSplitStore);
  protected readonly draft = new SplitDraft({
    members: this.household.shownMembers,
    start: keepFirst(this.store.resource, this.store.value),
    locale: inject(LanguageService).locale,
  });
  protected readonly saving = signal(false);
  protected readonly failure = signal<string | null>(null);
  protected readonly canSave = computed(() => {
    const { members } = this.household;
    return members.hasValue() && !members.isLoading() && !!this.draft.details() && !this.saving();
  });
  private readonly sheets = inject(Sheets);
  private readonly toasts = inject(Toasts);
  private readonly transloco = inject(TranslocoService);
  private readonly header = viewChild.required(SheetHeader);
  private open = true;

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.open = false));
    this.household.reload();
    this.store.resource.reload();
    afterNextRender(() => this.header().focusTitle());
  }

  protected async submit(): Promise<void> {
    if (!this.canSave()) return;
    this.saving.set(true);
    this.failure.set(null);
    try {
      const members = this.household.shownMembers().map(({ userId }) => userId);
      const { wasReset } = await this.store.set(this.draft.details()!, members);
      if (wasReset) {
        this.failBecauseMembersChanged();
      } else if (this.open) {
        this.close();
      }
    } catch (error) {
      const key = errorKey(error);
      if (key === 'errors.finance.entry.split_not_member') this.failBecauseMembersChanged();
      else this.fail(key);
    }
  }

  private close(): void {
    if (this.inSettings()) this.closed.emit();
    else void this.sheets.close();
  }

  private failBecauseMembersChanged(): void {
    this.household.reload();
    this.fail('household.usualSplit.membersChanged');
  }

  private fail(key: string): void {
    this.failure.set(key);
    this.saving.set(false);
    // The user may have left the editor before the answer came.
    if (!this.open) void this.toasts.show(this.transloco.translate(key));
  }
}
