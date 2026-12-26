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
  /** The user is known before the others are loaded, and a new name is seen at once. */
  readonly shownMembers = computed(() => {
    const household = this.currentSpace.household();
    const me = this.currentSpace.myId();
    if (!household) return [];
    const own = { userId: me, displayName: household.displayName ?? '', role: household.role };
    const members = this.members.hasValue() ? this.members.value() : [own];
    return members.map((member) => ({
      ...(member.userId === me ? own : member),
      isMe: member.userId === me,
    }));
  });
  readonly isOwner = computed(() => this.currentSpace.household()?.role === 'OWNER');
  readonly ownerIsAlone = computed(
    () => this.isOwner() && this.members.hasValue() && this.members.value().length === 1,
  );

  nameOf(userId: string): string | undefined {
    return this.shownMembers().find((member) => member.userId === userId)?.displayName;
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
