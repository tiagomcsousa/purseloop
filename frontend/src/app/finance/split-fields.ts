import { Component, inject, input, model } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { HouseholdStore } from '../household/household-store';
import { Avatar } from '../ui/avatar';
import { LoadState } from '../ui/load-state';
import { SplitDraft } from './split-draft';
import { SplitEditor } from './split-editor';
import { UsualSplitStore } from './usual-split-store';

/** Who paid a household expense and how it is split. */
@Component({
  imports: [Avatar, LoadState, SplitEditor, TranslocoDirective],
  selector: 'pl-split-fields',
  templateUrl: './split-fields.html',
  styleUrl: './split-fields.scss',
})
export class SplitFields {
  readonly draft = input.required<SplitDraft>();
  readonly currency = input.required<string>();
  readonly payerId = model.required<string>();
  protected readonly household = inject(HouseholdStore);
  protected readonly usualSplit = inject(UsualSplitStore);
}
