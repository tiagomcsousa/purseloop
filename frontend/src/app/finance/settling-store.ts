import { HttpClient, httpResource } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { HouseholdStore } from '../household/household-store';
import { LanguageService } from '../language/language-service';
import { CurrentSpace } from '../space/current-space';
import { formatAmount } from './amount';
import { EntryStore } from './entry-store';
import { errorKey } from './error-message';
import { reloadAfterChanges } from './reload-after-changes';
import { Headline, headlineOf, Positions, ToSettle, Transfer, TransferDetails } from './settling';

type Translate = (key: string, params?: object) => string;

/** What is left to settle in the household, on both sides of the switch, and every change to its transfers. */
@Injectable({ providedIn: 'root' })
export class SettlingStore {
  private readonly http = inject(HttpClient);
  private readonly household = inject(HouseholdStore);
  private readonly currentSpace = inject(CurrentSpace);
  private readonly entries = inject(EntryStore);
  private readonly locale = inject(LanguageService).locale;

  readonly resource = httpResource<ToSettle[]>(() => this.household.url('/positions'));
  /** The default currency first. */
  readonly value = computed(() =>
    this.resource.hasValue() ? this.defaultFirst(this.resource.value()) : undefined,
  );
  readonly isUnsettled = computed(() => !!this.value()?.length);

  constructor() {
    reloadAfterChanges(this.resource, this.entries.changes);
  }

  headlines(all: Positions[]): Headline[] {
    return this.defaultFirst(all).flatMap(
      (each) => headlineOf(each, this.currentSpace.myId()) ?? [],
    );
  }

  /** Someone may have joined a moment ago, before the members were loaded again. */
  nameOf(memberId: string, t: Translate): string {
    return this.household.nameOf(memberId) ?? t('household.settling.someone');
  }

  /** Without the amount, for example "Bruno owes you". */
  describe({ key, memberIds }: Headline, t: Translate): string {
    const names = new Intl.ListFormat(this.locale()).format(
      memberIds.map((id) => this.nameOf(id, t)),
    );
    return t(`household.settling.headline.${key}`, { names });
  }

  amountOf({ amount, currency }: { amount: string; currency: string }): string {
    return formatAmount(amount, currency, this.locale());
  }

  /** Send the same save ID when trying again, so that the transfer is stored once. */
  add(saveId: string, details: TransferDetails): Promise<Transfer> {
    return this.change(this.http.post<Transfer>(this.url(), { saveId, ...details }));
  }

  update(id: string, details: TransferDetails): Promise<Transfer> {
    return this.change(this.http.put<Transfer>(this.url(id), details));
  }

  async remove(id: string): Promise<void> {
    await this.change(this.http.delete(this.url(id)));
  }

  private url(id?: string): string {
    return this.household.url('/transfers')! + (id ? `/${id}` : '');
  }

  private async change<T>(request: Parameters<typeof firstValueFrom<T>>[0]): Promise<T> {
    try {
      const answer = await firstValueFrom(request);
      this.entries.refresh();
      return answer;
    } catch (error) {
      // Another member may have deleted it.
      if (errorKey(error) === 'errors.finance.transfer.not_found') this.entries.refresh();
      throw error;
    }
  }

  private defaultFirst<T extends Positions>(all: T[]): T[] {
    const main = this.currentSpace.household()?.defaultCurrency;
    return [...all].sort(
      (a, b) =>
        Number(b.currency === main) - Number(a.currency === main) ||
        a.currency.localeCompare(b.currency),
    );
  }
}
