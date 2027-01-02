import {
  afterNextRender,
  Component,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { HouseholdStore } from '../../../household/household-store';
import { LanguageService } from '../../../language/language-service';
import { LoadState } from '../../../ui/load-state/load-state';
import { SaveButton } from '../../../ui/save-button/save-button';
import { Saving } from '../../../ui/saving';
import { SheetHeader } from '../../../ui/sheet-header/sheet-header';
import { Sheets } from '../../../ui/sheets';
import { errorKey } from '../../../ui/error-message';
import { keepFirst } from '../../shared/keep-first';
import { SplitDraft } from '../split-draft';
import { SplitEditor } from '../split-editor/split-editor';
import { UsualSplitStore } from '../usual-split-store';

const MEMBERS_CHANGED = 'household.usualSplit.membersChanged';

/** A sheet of its own, or in the place of the settings. */
@Component({
  imports: [LoadState, SaveButton, SheetHeader, SplitEditor, TranslocoDirective],
  selector: 'pl-usual-split-editor',
  templateUrl: './usual-split-editor.html',
  styleUrl: './usual-split-editor.scss',
  providers: [Saving],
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
  protected readonly saving = inject(Saving);
  protected readonly canSave = computed(() => {
    const { members } = this.household;
    return members.hasValue() && !members.isLoading() && !!this.draft.details();
  });
  private readonly sheets = inject(Sheets);
  private readonly header = viewChild.required(SheetHeader);

  constructor() {
    this.saving.protect(() => this.draft.isChanged());
    this.household.reload();
    this.store.resource.reload();
    afterNextRender(() => this.header().focusTitle());
  }

  protected async submit(): Promise<void> {
    if (!this.canSave()) return;
    await this.saving.send(
      async () => {
        const members = this.household.shownMembers().map(({ userId }) => userId);
        const { wasReset } = await this.store.set(this.draft.details()!, members);
        if (wasReset) throw new MembersChanged();
      },
      () => this.close(),
      failureKey,
    );
    if (this.saving.failure() === MEMBERS_CHANGED) this.household.reload();
  }

  private close(): void {
    if (this.inSettings()) this.closed.emit();
    else void this.sheets.close();
  }
}

/** Someone joined before it was saved, so it does not count. */
class MembersChanged extends Error {}

function failureKey(error: unknown): string {
  const key = errorKey(error);
  const isOld = error instanceof MembersChanged || key === 'errors.finance.entry.split_not_member';
  return isOld ? MEMBERS_CHANGED : key;
}
