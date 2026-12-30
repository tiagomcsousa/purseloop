import { httpResource } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { errorKey } from '../../ui/error-message';
import { SettlingStore } from '../../finance/settling/settling-store';
import { INVITATION_PATH } from '../../invitation/invitation-guards';
import { LanguageService } from '../../language/language-service';
import { Confirmation } from '../../ui/confirmation/confirmation';
import { LoadState } from '../../ui/load-state/load-state';
import { shareLink, sharesFromMenu } from '../../ui/share-link';
import { SheetHeader } from '../../ui/sheet-header/sheet-header';
import { Toasts } from '../../ui/toasts';
import { HouseholdStore, Invitation } from '../household-store';
import { MemberActions } from '../member-actions/member-actions';
import { MemberList } from '../member-list/member-list';

/** Who is in the household, the way out of it and, for its owner, the invitations to it. */
@Component({
  imports: [Confirmation, LoadState, MemberActions, MemberList, SheetHeader, TranslocoDirective],
  selector: 'pl-members-sheet',
  templateUrl: './members-sheet.html',
  styleUrl: './members-sheet.scss',
  host: { class: 'ion-content-scroll-host' },
})
export class MembersSheet {
  protected readonly store = inject(HouseholdStore);
  protected readonly me = computed(() => this.store.shownMembers().find(({ isMe }) => isMe));
  protected readonly invitations = httpResource<Invitation[]>(() =>
    this.store.isOwner() ? this.store.url('/invitations') : undefined,
  );
  /** Shown only until the sheet closes, because afterwards nobody knows its secret. */
  protected readonly created = signal<{ id: string; link: string } | null>(null);
  protected readonly cancelling = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly failure = signal<string | null>(null);
  protected readonly shareKey = sharesFromMenu() ? 'share' : 'copy';
  private readonly origin = inject(DOCUMENT).location.origin;
  private readonly languages = inject(LanguageService);
  private readonly toasts = inject(Toasts);
  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  private readonly header = viewChild.required(SheetHeader);
  private readonly shareButton = viewChild<ElementRef<HTMLElement>>('shareButton');
  private readonly inviteButton = viewChild<ElementRef<HTMLElement>>('inviteButton');
  private readonly dates = computed(
    () =>
      new Intl.DateTimeFormat(this.languages.locale(), {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
  );
  private open = true;

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.open = false));
    this.store.reload();
    // Says who can leave.
    inject(SettlingStore).resource.reload();
  }

  protected date(instant: string): string {
    return this.dates().format(new Date(instant));
  }

  protected invite(): Promise<void> {
    return this.run(async () => {
      const { id, secret } = await this.store.invite();
      this.created.set({ id, link: `${this.origin}/${INVITATION_PATH}#${secret}` });
      this.focus(() => this.shareButton()?.nativeElement);
    });
  }

  protected async share(link: string): Promise<void> {
    try {
      const result = await shareLink(link, this.transloco.translate('household.invite.message'));
      if (result === 'copied') this.say('household.invite.copied');
    } catch {
      this.say('household.invite.copyFailed');
    }
  }

  protected async cancel(id: string): Promise<void> {
    await this.run(async () => {
      await this.store.cancel(id);
      if (this.created()?.id === id) this.created.set(null);
    });
    this.cancelling.set(null);
    this.focus(() => this.inviteButton()?.nativeElement);
  }

  /** Without whoever left, the links that nobody had used no longer work. */
  protected membersChanged(): void {
    this.created.set(null);
    this.invitations.reload();
    this.header().focusTitle();
  }

  protected keep(id: string): void {
    this.cancelling.set(null);
    this.focus(() => document.getElementById(this.cancelId(id)));
  }

  protected cancelId(id: string): string {
    return `pl-cancel-${id}`;
  }

  private async run(change: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.failure.set(null);
    try {
      await change();
    } catch (error) {
      this.failure.set(errorKey(error));
      // The user may have closed the sheet before the answer came.
      if (!this.open) this.say(errorKey(error));
    } finally {
      this.busy.set(false);
      // Also after a failure: someone may just have used the invitation.
      if (this.open) this.invitations.reload();
      this.store.reload();
    }
  }

  private say(key: string): void {
    void this.toasts.show(this.transloco.translate(key));
  }

  private focus(button: () => HTMLElement | null | undefined): void {
    if (!this.open) return;
    afterNextRender(() => button()?.focus(), { injector: this.injector });
  }
}
