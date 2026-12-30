import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom, Observable } from 'rxjs';
import { CategoryFilter } from '../finance/categories/category-filter';
import { EntryStore } from '../finance/entries/entry-store';
import { errorKey } from '../ui/error-message';
import { UsualSplitStore } from '../finance/splits/usual-split-store';
import { CurrentSpace } from '../space/current-space';
import { Space } from '../space/me';
import { Section } from '../space/section';
import { Sheets } from '../ui/sheets';
import { Toasts } from '../ui/toasts';
import { HouseholdStore, Member } from './household-store';

/**
 * Who leaves the household and who owns it. An answer can get lost, so a failure is checked against what the backend
 * says now: only the outcome counts.
 */
@Injectable({ providedIn: 'root' })
export class Membership {
  private readonly http = inject(HttpClient);
  private readonly currentSpace = inject(CurrentSpace);
  private readonly household = inject(HouseholdStore);
  private readonly entries = inject(EntryStore);
  private readonly usualSplit = inject(UsualSplitStore);
  private readonly section = inject(Section);
  private readonly filter = inject(CategoryFilter);
  private readonly sheets = inject(Sheets);
  private readonly toasts = inject(Toasts);
  private readonly transloco = inject(TranslocoService);
  private leaving = false;
  private checking?: Promise<void>;

  /** The backend refuses to close the household unless the user was asked about it. */
  async leave(mayClose: boolean): Promise<void> {
    const household = this.currentSpace.household();
    if (!household || this.leaving) return;
    this.leaving = true;
    try {
      const failure = await this.send(
        this.http.delete(this.memberUrl(this.currentSpace.myId()), {
          params: mayClose ? { closeHousehold: true } : {},
        }),
      );
      await this.currentSpace.reload();
      const isMember = this.currentSpace.household()?.id === household.id;
      if (failure && isMember && errorKey(failure.error) !== 'errors.identity.space.not_found') {
        // Someone may have just joined or left.
        this.household.reload();
        throw failure.error;
      }
      await this.showPersonal(household, mayClose ? 'closed' : 'left');
    } finally {
      this.leaving = false;
    }
  }

  async remove(userId: string): Promise<void> {
    await this.change(
      this.http.delete(this.memberUrl(userId)),
      (members) => !members.some((member) => member.userId === userId),
    );
    // What they were in is locked now, and the usual split is equal again.
    this.entries.refresh();
    this.usualSplit.resource.reload();
  }

  async makeOwner(userId: string): Promise<void> {
    await this.change(this.http.put(this.household.url('/owner')!, { userId }), (members) =>
      members.some((member) => member.userId === userId && member.role === 'OWNER'),
    );
  }

  /** The owner may have removed the user, or made them the owner. */
  check(): Promise<void> {
    this.checking ??= this.lookAgain().finally(() => (this.checking = undefined));
    return this.checking;
  }

  private async lookAgain(): Promise<void> {
    const before = this.currentSpace.household();
    if (!before || this.leaving) return;
    await this.currentSpace.reload();
    if (this.leaving || this.currentSpace.household()?.id === before.id) return;
    await this.showPersonal(before, 'removedByOther');
  }

  private async change(
    request: Observable<unknown>,
    isDone: (members: Member[]) => boolean,
  ): Promise<void> {
    const failure = await this.send(request);
    const [members] = await Promise.all([
      this.household.loadLatestMembers().catch(() => undefined),
      this.currentSpace.reload(),
    ]);
    // What is known would still have the old owner.
    if (!members) this.household.reload();
    if (failure && !(members && isDone(members))) throw failure.error;
  }

  private async send(request: Observable<unknown>): Promise<{ error: unknown } | undefined> {
    try {
      await firstValueFrom(request);
      return undefined;
    } catch (error) {
      return { error };
    }
  }

  private async showPersonal({ id, name }: Space, message: string): Promise<void> {
    const wasOnScreen = this.section.shown() === 'household';
    this.currentSpace.remove(id);
    if (wasOnScreen) {
      this.filter.clear();
      this.section.shown.set('personal');
    }
    this.entries.refresh();
    // A personal entry that is not saved yet stays open.
    if (wasOnScreen || this.sheets.isOfHousehold) await this.sheets.close();
    void this.toasts.show(
      this.transloco.translate(`household.leaving.${message}`, { household: name }),
    );
  }

  private memberUrl(userId: string): string {
    return this.household.url(`/members/${userId}`)!;
  }
}
