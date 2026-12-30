import { inject, Injectable } from '@angular/core';
import { HouseholdStore } from '../../household/household-store';
import { errorKey } from '../../ui/error-message';
import { Saving } from '../../ui/saving';
import { Sheets } from '../../ui/sheets';

const NOT_MEMBER = [
  'errors.finance.entry.payer_not_member',
  'errors.finance.entry.split_not_member',
  'errors.finance.transfer.not_member',
];

/** For a form in a sheet of its own, which closes when it is done. */
@Injectable()
export class FormSaving extends Saving {
  private readonly sheets = inject(Sheets);
  private readonly household = inject(HouseholdStore);

  /** The work returns the message to show when it is done. */
  async sendAndClose(work: () => Promise<string>, generalFailure?: string): Promise<void> {
    await this.send(
      async () => void this.toasts.show(await work()),
      () => void this.sheets.close(),
      (error) => errorKey(error, generalFailure),
    );
    // The form then no longer offers whoever left.
    if (NOT_MEMBER.includes(this.failure() ?? '')) this.household.reload();
  }
}
