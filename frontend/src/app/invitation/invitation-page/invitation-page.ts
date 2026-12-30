import { httpResource } from '@angular/common/http';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { IonContent, IonIcon, NavController } from '@ionic/angular';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { eyeOutline, homeOutline, personOutline } from 'ionicons/icons';
import { AuthService } from '../../auth/auth-service';
import { errorKey } from '../../ui/error-message';
import { Section } from '../../space/section';
import { CurrentSpace } from '../../space/current-space';
import { MAX_NAME_LENGTH } from '../../space/me';
import { LoadState } from '../../ui/load-state/load-state';
import { Toasts } from '../../ui/toasts';
import { PendingInvitation } from '../pending-invitation';

const REFUSAL = 'errors.identity.invitation.';

/** Shows which household an invitation is for. Only "Join" changes something. */
@Component({
  imports: [IonContent, IonIcon, LoadState, TranslocoDirective],
  selector: 'pl-invitation-page',
  templateUrl: './invitation-page.html',
  styleUrl: './invitation-page.scss',
})
export class InvitationPage {
  protected readonly currentSpace = inject(CurrentSpace);
  private readonly pending = inject(PendingInvitation);
  private readonly section = inject(Section);
  private readonly nav = inject(NavController);
  private readonly toasts = inject(Toasts);
  private readonly transloco = inject(TranslocoService);

  /** Stays after the invitation was answered, so that the page is not empty while it closes. */
  private readonly secret = linkedSignal<string | null, string | null>({
    source: this.pending.secret,
    computation: (secret, previous) => secret ?? previous?.value ?? null,
  });
  // The first call to `/api/me` creates the user, who may be new here.
  private readonly signedUp = computed(() => !!this.currentSpace.space());
  protected readonly invitation = httpResource<{ householdName: string }>(() =>
    this.signedUp()
      ? { url: '/api/invitations/preview', method: 'POST', body: { secret: this.secret() } }
      : undefined,
  );
  private readonly refusedJoining = linkedSignal<string | null, string | null>({
    source: this.secret,
    computation: () => null,
  });
  /** Why the invitation cannot be used, or null. Trying again does not help. */
  protected readonly refusal = computed(
    () => this.refusedJoining() ?? refusalKey(this.invitation.error()),
  );
  protected readonly alreadyMember = computed(() => this.refusal() === `${REFUSAL}already_member`);
  protected readonly needsNewLink = computed(
    () => !this.alreadyMember() && this.refusal() !== `${REFUSAL}other_household`,
  );

  protected readonly maxLength = MAX_NAME_LENGTH;
  protected readonly displayName = signal(
    (inject(AuthService).userName() ?? '').slice(0, MAX_NAME_LENGTH),
  );
  protected readonly joining = signal(false);
  protected readonly failure = signal<string | null>(null);
  protected readonly householdIcon = homeOutline;
  protected readonly historyIcon = eyeOutline;
  protected readonly nameIcon = personOutline;

  protected async join(householdName: string): Promise<void> {
    const displayName = this.displayName().trim();
    if (!displayName || this.joining()) return;
    this.joining.set(true);
    this.failure.set(null);
    try {
      await this.currentSpace.joinHousehold(this.secret()!, displayName);
      this.leave('household');
      void this.toasts.show(
        this.transloco.translate('invitation.joined', { household: householdName }),
      );
    } catch (error) {
      this.refusedJoining.set(refusalKey(error));
      this.failure.set(errorKey(error));
      this.joining.set(false);
    }
  }

  protected leave(section: 'personal' | 'household'): void {
    // They may have joined on another device, or without an answer reaching this one.
    if (this.alreadyMember() || this.failure()) this.currentSpace.me.reload();
    this.pending.clear();
    this.section.shown.set(section);
    void this.nav.navigateRoot('/');
  }
}

function refusalKey(error: unknown): string | null {
  const key = errorKey(error);
  return key.startsWith(REFUSAL) ? key : null;
}
