import { HttpClient, httpResource } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth/auth-service';
import { Me, Space } from './me';

/** The user's spaces. The entries on screen are those of the personal one. */
@Injectable({ providedIn: 'root' })
export class CurrentSpace {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);

  readonly me = httpResource<Me>(() => (this.auth.signedIn() ? '/api/me' : undefined));
  readonly space = computed(() => this.ofType('PERSONAL'));
  readonly household = computed(() => this.ofType('HOUSEHOLD'));
  readonly defaultCurrency = computed(() => this.space()?.defaultCurrency ?? '');
  /** On its own, so that a changed setting does not load the data of the space again. */
  private readonly id = computed(() => this.space()?.id);

  /** The URL of something in this space, or undefined while the space is not known. */
  url(path: string): string | undefined {
    const id = this.id();
    return id && `/api/spaces/${id}${path}`;
  }

  changeDefaultCurrency(spaceId: string, defaultCurrency: string): Promise<void> {
    const body = { currency: defaultCurrency };
    return this.change(spaceId, 'default-currency', body, { defaultCurrency });
  }

  renameHousehold(spaceId: string, name: string): Promise<void> {
    return this.change(spaceId, 'name', { name }, { name });
  }

  changeDisplayName(spaceId: string, displayName: string): Promise<void> {
    return this.change(spaceId, 'display-name', { displayName }, { displayName });
  }

  /** Safe to repeat: the backend never makes a second household for the same user. */
  async createHousehold(name: string, displayName: string): Promise<void> {
    this.add(await firstValueFrom(this.http.post<Space>('/api/households', { name, displayName })));
  }

  /** Safe to repeat: the member who used the invitation can send it again. */
  async joinHousehold(secret: string, displayName: string): Promise<void> {
    this.add(
      await firstValueFrom(this.http.post<Space>('/api/invitations/join', { secret, displayName })),
    );
  }

  private add(added: Space): void {
    this.updateSpaces((spaces) => [...spaces.filter(({ id }) => id !== added.id), added]);
  }

  private async change(
    spaceId: string,
    path: string,
    body: object,
    changes: Partial<Space>,
  ): Promise<void> {
    await firstValueFrom(this.http.put(`/api/spaces/${spaceId}/${path}`, body));
    this.updateSpaces((spaces) =>
      spaces.map((space) => (space.id === spaceId ? { ...space, ...changes } : space)),
    );
  }

  private updateSpaces(change: (spaces: Space[]) => Space[]): void {
    this.me.update((me) => me && { ...me, spaces: change(me.spaces) });
  }

  private ofType(wanted: Space['type']): Space | undefined {
    return this.me.hasValue()
      ? this.me.value().spaces.find(({ type }) => type === wanted)
      : undefined;
  }
}
