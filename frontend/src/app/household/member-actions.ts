import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
} from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { errorKey } from '../finance/error-message';
import { SettlingStore } from '../finance/settling-store';
import { CurrentSpace } from '../space/current-space';
import { Confirmation } from '../ui/confirmation';
import { Toasts } from '../ui/toasts';
import { HouseholdStore, Member } from './household-store';
import { Membership } from './membership';
import { Unsettled } from './unsettled';

type Action = 'leave' | 'remove' | 'makeOwner';

const NOT_SETTLED = 'errors.finance.member.not_settled';

/** Leaving, for the user themselves. For another member, what only the owner can do. */
@Component({
  imports: [Confirmation, TranslocoDirective, Unsettled],
  selector: 'pl-member-actions',
  templateUrl: './member-actions.html',
  styleUrl: './member-actions.scss',
})
export class MemberActions {
  readonly member = input.required<Member & { isMe: boolean }>();
  /** The buttons may be gone after this. */
  readonly changed = output();

  protected readonly actions = computed<Action[]>(() =>
    this.member().isMe ? ['leave'] : ['makeOwner', 'remove'],
  );
  protected readonly asking = signal<Action | null>(null);
  protected readonly busy = signal(false);
  /** The key of the message that says why it is not possible. */
  protected readonly failure = signal<string | null>(null);
  private readonly triedUnsettled = signal(false);
  /** Goes away by itself once everything is settled. */
  protected readonly isUnsettled = computed(
    () => this.triedUnsettled() && this.settling.positionsOf(this.member().userId).length > 0,
  );
  protected readonly names = computed(() => ({
    name: this.member().displayName,
    household: this.currentSpace.household()?.name ?? '',
  }));
  private readonly currentSpace = inject(CurrentSpace);
  private readonly household = inject(HouseholdStore);
  private readonly settling = inject(SettlingStore);
  private readonly membership = inject(Membership);
  private readonly toasts = inject(Toasts);
  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private open = true;

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.open = false));
  }

  protected ask(action: Action): void {
    this.failure.set(null);
    this.triedUnsettled.set(false);
    if (action === 'leave' && this.household.ownerIsAlone()) {
      this.failure.set('errors.identity.household.last_member');
    } else if (action === 'leave' && this.household.isOwner()) {
      this.failure.set('household.leaving.ownerFirst');
    } else if (
      action !== 'makeOwner' &&
      this.settling.positionsOf(this.member().userId).length > 0
    ) {
      this.showUnsettled();
    } else {
      this.asking.set(action);
    }
  }

  protected keep(): void {
    const index = this.actions().indexOf(this.asking()!);
    this.asking.set(null);
    this.focus(index);
  }

  protected async confirm(action: Action): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    const { userId } = this.member();
    const names = this.names();
    try {
      if (action === 'leave') return await this.membership.leave();
      await (action === 'remove'
        ? this.membership.remove(userId)
        : this.membership.makeOwner(userId));
      const done = action === 'remove' ? 'removed' : 'madeOwner';
      void this.toasts.show(this.transloco.translate(`household.leaving.${done}`, names));
      if (this.open) this.changed.emit();
    } catch (error) {
      this.fail(errorKey(error), this.actions().indexOf(action));
    } finally {
      this.busy.set(false);
      this.asking.set(null);
    }
  }

  private fail(key: string, index: number): void {
    if (key === NOT_SETTLED) this.showUnsettled();
    this.failure.set(key);
    // The user may have closed the sheet before the answer came.
    if (this.open) this.focus(index);
    else void this.toasts.show(this.transloco.translate(key));
  }

  /** What is known may be older than the last expense or transfer. */
  private showUnsettled(): void {
    this.triedUnsettled.set(true);
    this.settling.resource.reload();
  }

  private focus(index: number): void {
    afterNextRender(
      () => this.host.querySelectorAll<HTMLElement>('.actions button')[index]?.focus(),
      {
        injector: this.injector,
      },
    );
  }
}
