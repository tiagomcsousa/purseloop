import { Component, inject, input, model } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { HouseholdStore } from '../household/household-store';
import { LoadState } from '../ui/load-state';
import { MemberPicker } from './member-picker';
import { SharedAccountStore } from './shared-account-store';
import { SplitDraft } from './split-draft';
import { SplitEditor } from './split-editor';
import { UsualSplitStore } from './usual-split-store';

@Component({
  imports: [LoadState, MemberPicker, SplitEditor, TranslocoDirective],
  selector: 'pl-split-fields',
  templateUrl: './split-fields.html',
  styleUrl: './split-fields.scss',
})
export class SplitFields {
  readonly draft = input.required<SplitDraft>();
  readonly currency = input.required<string>();
  /** Nobody is the shared account. */
  readonly payerId = model.required<string | null>();
  readonly offersAccount = input.required<boolean>();
  protected readonly household = inject(HouseholdStore);
  protected readonly usualSplit = inject(UsualSplitStore);
  protected readonly sharedAccount = inject(SharedAccountStore);
}
