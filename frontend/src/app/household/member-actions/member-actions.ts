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
import { errorKey } from '../../ui/error-message';
import { SettlingStore } from '../../finance/settling/settling-store';
import { CurrentSpace } from '../../space/current-space';
import { Confirmation } from '../../ui/confirmation/confirmation';
import { Toasts } from '../../ui/toasts';
import { HouseholdStore, Member } from '../household-store';
import { Membership } from '../membership';
import { Unsettled } from '../unsettled/unsettled';

type Action = 'leave' | 'remove' | 'makeOwner';
/** The last member closes the household when they leave. */
type Question = Action | 'close';

const QUESTION_KEYS = { leave: 'Leave', close: 'Close', remove: 'Remove', makeOwner: 'MakeOwner' };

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
  protected readonly asking = signal<Question | null>(null);
  protected readonly questionKeys = QUESTION_KEYS;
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
    const closes = action === 'leave' && this.household.ownerIsAlone();
    if (action === 'leave' && this.household.isOwner() && !closes) {
      this.failure.set('household.leaving.ownerFirst');
    } else if (
      action !== 'makeOwner' &&
      this.settling.positionsOf(this.member().userId).length > 0
    ) {
      this.showUnsettled();
    } else {
      this.asking.set(closes ? 'close' : action);
    }
  }

  protected keep(): void {
    const question = this.asking()!;
    this.asking.set(null);
    this.focus(question);
  }

  protected async confirm(question: Question): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    const { userId } = this.member();
    const names = this.names();
    try {
      if (question === 'leave' || question === 'close') {
        return await this.membership.leave(question === 'close');
      }
      await (question === 'remove'
        ? this.membership.remove(userId)
        : this.membership.makeOwner(userId));
      const done = question === 'remove' ? 'removed' : 'madeOwner';
      void this.toasts.show(this.transloco.translate(`household.leaving.${done}`, names));
      if (this.open) this.changed.emit();
    } catch (error) {
      this.fail(errorKey(error), question);
    } finally {
      this.busy.set(false);
      this.asking.set(null);
    }
  }

  private fail(key: string, question: Question): void {
    if (key === NOT_SETTLED) this.showUnsettled();
    this.failure.set(key);
    // The user may have closed the sheet before the answer came.
    if (this.open) this.focus(question);
    else void this.toasts.show(this.transloco.translate(key));
  }

  /** What is known may be older than the last expense or transfer. */
  private showUnsettled(): void {
    this.triedUnsettled.set(true);
    this.settling.resource.reload();
  }

  /** The button that asked it. */
  private focus(question: Question): void {
    const index = this.actions().indexOf(question === 'close' ? 'leave' : question);
    afterNextRender(
      () => this.host.querySelectorAll<HTMLElement>('.actions button')[index]?.focus(),
      {
        injector: this.injector,
      },
    );
  }
}
