import { HttpClient, httpResource } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth/auth-service';
import { Me } from './me';

/** The space whose data the app shows. Until groups exist, that is the personal space. */
@Injectable({ providedIn: 'root' })
export class CurrentSpace {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);

  readonly me = httpResource<Me>(() => (this.auth.signedIn() ? '/api/me' : undefined));
  readonly space = computed(() =>
    this.me.hasValue() ? this.me.value().spaces.find(({ type }) => type === 'PERSONAL') : undefined,
  );
  readonly defaultCurrency = computed(() => this.space()?.defaultCurrency ?? '');
  /** On its own, so that a changed setting does not load the data of the space again. */
  private readonly id = computed(() => this.space()?.id);

  /** The URL of something in this space, or undefined while the space is not known. */
  url(path: string): string | undefined {
    const id = this.id();
    return id && `/api/spaces/${id}${path}`;
  }

  async changeDefaultCurrency(currency: string): Promise<void> {
    const id = this.id();
    await firstValueFrom(this.http.put(this.url('/default-currency')!, { currency }));
    this.me.update(
      (me) =>
        me && {
          ...me,
          spaces: me.spaces.map((space) =>
            space.id === id ? { ...space, defaultCurrency: currency } : space,
          ),
        },
    );
  }
}
