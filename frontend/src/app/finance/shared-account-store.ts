import { HttpClient, httpResource } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { HouseholdStore } from '../household/household-store';

interface SharedAccount {
  enabled: boolean;
}

/** Whether the household uses a shared account. On screen and in the API, it is the side without a member ID. */
@Injectable({ providedIn: 'root' })
export class SharedAccountStore {
  private readonly http = inject(HttpClient);
  private readonly household = inject(HouseholdStore);
  readonly resource = httpResource<SharedAccount>(() => this.household.url('/shared-account'));
  readonly isOn = computed(() => this.resource.hasValue() && this.resource.value().enabled);

  async turn(enabled: boolean): Promise<void> {
    this.resource.set(
      await firstValueFrom(
        this.http.put<SharedAccount>(this.household.url('/shared-account')!, { enabled }),
      ),
    );
  }
}
