import { HttpClient, httpResource } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CurrentSpace } from '../space/current-space';
import { Space } from '../space/me';

export interface Member {
  userId: string;
  displayName: string;
  role: Space['role'];
}

/** Not offered for anything new, but old expenses still say who paid. */
export interface FormerMember {
  userId: string;
  displayName: string;
}

export interface Invitation {
  id: string;
  createdAt: string;
  expiresAt: string;
}

/** Who is in the user's household, and the invitations to it. */
@Injectable({ providedIn: 'root' })
export class HouseholdStore {
  private readonly http = inject(HttpClient);
  private readonly currentSpace = inject(CurrentSpace);
  /** On its own, so that a new name does not load the members again. */
  private readonly householdId = computed(() => this.currentSpace.household()?.id);

  readonly members = httpResource<Member[]>(() => this.url('/members'));
  readonly formerMembers = httpResource<FormerMember[]>(() => this.url('/former-members'));
  /** The user is known before the others are loaded, and a new name is seen at once. */
  readonly shownMembers = computed(() => {
    const household = this.currentSpace.household();
    const me = this.currentSpace.myId();
    if (!household) return [];
    const displayName = household.displayName ?? '';
    const own = { userId: me, displayName, role: household.role };
    const members = this.members.hasValue() ? this.members.value() : [own];
    return members.map((member) =>
      member.userId === me ? { ...member, displayName, isMe: true } : { ...member, isMe: false },
    );
  });
  /** As the members say, so that the owner on screen and what the user can do always agree. */
  readonly isOwner = computed(() =>
    this.shownMembers().some(({ isMe, role }) => isMe && role === 'OWNER'),
  );
  readonly ownerIsAlone = computed(
    () => this.isOwner() && this.members.hasValue() && this.members.value().length === 1,
  );

  /** Also of someone who left. */
  nameOf(userId: string): string | undefined {
    const former = this.formerMembers.hasValue() ? this.formerMembers.value() : [];
    return [...this.shownMembers(), ...former].find((each) => each.userId === userId)?.displayName;
  }

  /** Someone may have joined or left. Does nothing during the first load. */
  reload(): void {
    this.members.reload();
    this.formerMembers.reload();
  }

  async loadLatestMembers(): Promise<Member[]> {
    const url = this.url('/members')!;
    const latest = await firstValueFrom(this.http.get<Member[]>(url));
    if (url === this.url('/members')) this.members.set(latest);
    this.formerMembers.reload();
    return latest;
  }

  url(path: string): string | undefined {
    const id = this.householdId();
    return id && `/api/spaces/${id}${path}`;
  }

  /** The only moment its secret is known. */
  invite(): Promise<Invitation & { secret: string }> {
    return firstValueFrom(
      this.http.post<Invitation & { secret: string }>(this.url('/invitations')!, {}),
    );
  }

  async cancel(invitationId: string): Promise<void> {
    await firstValueFrom(this.http.delete(this.url(`/invitations/${invitationId}`)!));
  }
}
