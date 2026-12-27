import { HttpClient, httpResource } from '@angular/common/http';
import { computed, inject, Injectable, linkedSignal, Signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { HouseholdStore } from '../household/household-store';
import { LanguageService } from '../language/language-service';
import { formatPercentage } from './amount';
import { SplitDetails, SplitMethod } from './entry';

export interface UsualSplit {
  method: SplitMethod;
  shares: { memberId: string; percentage: string | null }[];
  /** It went back to equal because someone joined, and nobody has set it since. */
  wasReset: boolean;
}

/** How the household usually splits its expenses. It only fills in new ones. */
@Injectable({ providedIn: 'root' })
export class UsualSplitStore {
  private readonly http = inject(HttpClient);
  private readonly household = inject(HouseholdStore);
  private readonly locale = inject(LanguageService).locale;
  readonly resource = httpResource<UsualSplit>(() => this.household.url('/usual-split'));
  readonly value = computed(() => (this.resource.hasValue() ? this.resource.value() : undefined));

  /** The first one loaded from now on, so that a later one does not replace what the user is editing. */
  keepFirst(): Signal<UsualSplit | undefined> {
    return linkedSignal<UsualSplit | undefined, UsualSplit | undefined>({
      source: () => (this.resource.isLoading() ? undefined : this.value()),
      computation: (loaded, previous) => previous?.value ?? loaded,
    }).asReadonly();
  }

  async loadLatest(): Promise<UsualSplit> {
    const latest = await firstValueFrom(
      this.http.get<UsualSplit>(this.household.url('/usual-split')!),
    );
    this.resource.set(latest);
    return latest;
  }

  /** Needs everyone the user saw, because someone may join before it is saved. */
  async set(split: SplitDetails, householdMemberIds: string[]): Promise<UsualSplit> {
    const saved = await firstValueFrom(
      this.http.put<UsualSplit>(this.household.url('/usual-split')!, {
        ...split,
        householdMemberIds,
      }),
    );
    this.resource.set(saved);
    return saved;
  }

  /** Takes the translations of the household. */
  describe(t: (key: string, params?: object) => string): string {
    const split = this.value();
    if (!split) return '';
    const members = this.household.shownMembers();
    const shares = members.flatMap(({ userId, displayName }) => {
      const share = split.shares.find(({ memberId }) => memberId === userId);
      return share ? [{ name: displayName, percentage: share.percentage }] : [];
    });
    if (split.method === 'PERCENTAGE') {
      return shares
        .map(({ name, percentage }) => `${name} ${formatPercentage(percentage!, this.locale())}`)
        .join(' · ');
    }
    if (shares.length === members.length) return t('split.methods.EQUAL');
    const names = new Intl.ListFormat(this.locale()).format(shares.map(({ name }) => name));
    return t(shares.length === 1 ? 'usualSplit.only' : 'usualSplit.equalBetween', { names });
  }
}
