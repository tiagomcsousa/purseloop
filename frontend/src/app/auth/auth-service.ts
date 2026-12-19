import { inject, Injectable, signal } from '@angular/core';
import { NavController } from '@ionic/angular';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import {
  catchError,
  defer,
  finalize,
  firstValueFrom,
  map,
  Observable,
  of,
  shareReplay,
  switchMap,
  tap,
  timeout,
  timer,
} from 'rxjs';
import { LanguageService } from '../language/language-service';

export type SignInNotice = 'sessionEnded' | 'signInFailed';

interface NameClaims {
  given_name?: string;
  name?: string;
}

const CALLBACK_TIMEOUT_MS = 10_000;
const RENEWAL_LOCK = 'purseloop.token-renewal';
// Browsers pass localStorage changes on to other tabs with a small delay.
const STORAGE_SETTLE_MS = 100;

/** The only place that knows how sign-in works. Uses standard OIDC only (ADR-0004). */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly oidc = inject(OidcSecurityService);
  private readonly nav = inject(NavController);
  private readonly language = inject(LanguageService);
  private readonly signedInState = signal(false);
  private readonly userNameState = signal<string | null>(null);
  private readonly noticeState = signal<SignInNotice | null>(null);
  private renewal?: Observable<string>;

  readonly signedIn = this.signedInState.asReadonly();
  readonly userName = this.userNameState.asReadonly();
  readonly notice = this.noticeState.asReadonly();

  /** Completes a sign-in that is returning from the provider, or restores the saved session. */
  initialise(): Observable<unknown> {
    return this.oidc.checkAuth().pipe(
      map(({ errorMessage }) => !errorMessage),
      // The library retries forever while the provider is unreachable.
      timeout(CALLBACK_TIMEOUT_MS),
      catchError(() => of(false)),
      tap((succeeded) => this.noticeState.set(succeeded ? null : 'signInFailed')),
      // An expired access token is not the end of the session: the first API call renews it.
      switchMap(() => this.oidc.getRefreshToken()),
      tap((refreshToken) => this.signedInState.set(!!refreshToken)),
      switchMap((refreshToken) => (refreshToken ? this.oidc.getPayloadFromIdToken() : of(null))),
      tap((claims: NameClaims | null) =>
        this.userNameState.set(claims?.given_name ?? claims?.name ?? null),
      ),
    );
  }

  signIn(): void {
    this.noticeState.set(null);
    this.oidc.preloadAuthWellKnownDocument().subscribe({
      next: () =>
        this.oidc.authorize(undefined, { customParams: { ui_locales: this.language.language() } }),
      error: () => this.noticeState.set('signInFailed'),
    });
  }

  /** Also ends the session at the provider, which then sends the browser back to the app. */
  signOut(): void {
    this.oidc.logoff().subscribe(() => {
      this.oidc.logoffLocal();
      this.signedInState.set(false);
    });
  }

  accessToken(): Observable<string> {
    return this.oidc.getAccessToken();
  }

  /** Parallel callers share one renewal. Fails if the session has ended or the provider is unreachable. */
  renewAccessToken(rejectedToken: string): Observable<string> {
    this.renewal ??= defer(() =>
      navigator.locks.request(RENEWAL_LOCK, () => this.renewUnlessReplaced(rejectedToken)),
    ).pipe(
      catchError((error) => this.endSessionIfRejected(error)),
      finalize(() => (this.renewal = undefined)),
      shareReplay(1),
    );
    return this.renewal;
  }

  // Each refresh token works once, and the library's own lock renews again right after another tab
  // did, sometimes with the used token. That would end the session in every tab.
  private async renewUnlessReplaced(rejectedToken: string): Promise<string> {
    await firstValueFrom(timer(STORAGE_SETTLE_MS));
    const current = await firstValueFrom(this.oidc.getAccessToken());
    if (current && current !== rejectedToken) return current;

    const { accessToken } = await firstValueFrom(this.oidc.forceRefreshSession());
    if (!accessToken) throw new Error('The session was not renewed');
    return accessToken;
  }

  // The library deletes the tokens when the provider rejects them, and keeps them on network errors.
  private endSessionIfRejected(error: unknown): Observable<never> {
    return this.oidc.getRefreshToken().pipe(
      map((refreshToken) => {
        if (!refreshToken) {
          this.signedInState.set(false);
          this.userNameState.set(null);
          this.noticeState.set('sessionEnded');
          void this.nav.navigateRoot('/welcome');
        }
        throw error;
      }),
    );
  }
}
