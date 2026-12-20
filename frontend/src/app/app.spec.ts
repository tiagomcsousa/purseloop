import { HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { NEVER, Observable, of, Subject, throwError } from 'rxjs';
import { App } from './app';
import { appConfig } from './app.config';
import { LanguageService } from './language/language-service';

const ME = { id: 'user-id', spaces: [{ id: 'space-id', type: 'PERSONAL', role: 'OWNER' }] };
const UNAUTHORIZED = { status: 401, statusText: 'Unauthorized' };

class FakeOidc {
  session: { access: string; refresh: string } | null = null;
  checkResult: Observable<{ errorMessage?: string }> = of({});
  renewals = new Subject<string>();

  checkAuth = () => this.checkResult;
  getAccessToken = () => of(this.session?.access ?? '');
  getRefreshToken = () => of(this.session?.refresh ?? '');
  claims: object = { given_name: 'Ana', name: 'Ana Test' };
  getPayloadFromIdToken = () => of(this.session ? this.claims : {});
  preloadAuthWellKnownDocument = vi.fn((): Observable<unknown> => of({}));
  authorize = vi.fn();
  logoff = vi.fn(() => of(null));
  logoffLocal = vi.fn(() => (this.session = null));
  forceRefreshSession = vi.fn(
    () =>
      new Observable((subscriber) =>
        this.renewals.subscribe({
          next: (accessToken) => {
            this.session = { access: accessToken, refresh: 'refresh-2' };
            subscriber.next({ accessToken });
            subscriber.complete();
          },
          error: (error) => subscriber.error(error),
        }),
      ),
  );

  rejectRenewal(): void {
    this.session = null;
    this.renewals.error(new Error('invalid_grant'));
  }
}

describe('App', () => {
  let oidc: FakeOidc;
  let http: HttpTestingController;
  let page: HTMLElement;

  const text = () => page.textContent?.replace(/\s+/g, ' ') ?? '';
  const shows = (expected: string) => vi.waitFor(() => expect(text()).toContain(expected));
  const click = (label: string, within: HTMLElement = page) =>
    Array.from(within.querySelectorAll<HTMLElement>('ion-button, button'))
      .find(
        (element) =>
          element.textContent?.trim() === label || element.getAttribute('aria-label') === label,
      )!
      .click();
  const renewing = () => vi.waitFor(() => expect(oidc.forceRefreshSession).toHaveBeenCalled());
  const apiCall = () => vi.waitFor(() => http.expectOne('/api/me'));

  async function start(): Promise<void> {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        ...appConfig.providers,
        provideHttpClientTesting(),
        { provide: OidcSecurityService, useValue: oidc },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    await TestBed.inject(ApplicationInitStatus).donePromise;
    TestBed.inject(LanguageService).choose('en');
    const fixture = TestBed.createComponent(App);
    page = fixture.nativeElement;
    TestBed.inject(Router).initialNavigation();
  }

  beforeEach(() => {
    localStorage.clear();
    // jsdom has no Web Locks API.
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: { request: (_: string, run: () => unknown) => run() },
    });
    oidc = new FakeOidc();
  });

  afterEach(() => document.querySelectorAll('ion-modal').forEach((modal) => modal.remove()));

  describe('signed out', () => {
    it('shows the welcome page instead of the space', async () => {
      await start();

      await shows('Your household finances, in one place.');
      expect(TestBed.inject(Router).url).toBe('/welcome');
      expect(page.querySelector('.notice')).toBeNull();
      http.expectNone('/api/me');
    });

    it('switches language', async () => {
      await start();
      await shows('Sign in');

      click('Português');

      await shows('Iniciar sessão');
    });

    it('goes to the provider in the chosen language', async () => {
      await start();
      await shows('Sign in');

      click('Sign in');

      expect(oidc.authorize).toHaveBeenCalledWith(undefined, {
        customParams: { ui_locales: 'en' },
      });
    });

    it('says so when the provider is unreachable', async () => {
      oidc.preloadAuthWellKnownDocument.mockReturnValue(throwError(() => new Error('offline')));
      await start();
      await shows('Sign in');

      click('Sign in');

      await shows('We could not sign you in.');
      expect(oidc.authorize).not.toHaveBeenCalled();
    });

    it('says so when returning from the provider fails', async () => {
      oidc.checkResult = of({ errorMessage: 'access_denied' });
      await start();

      await shows('We could not sign you in.');
    });

    it('does not wait forever for the provider', async () => {
      vi.useFakeTimers();
      try {
        oidc.checkResult = NEVER;
        const started = start();
        await vi.advanceTimersByTimeAsync(10_000);
        await started;
      } finally {
        vi.useRealTimers();
      }

      await shows('We could not sign you in.');
    });
  });

  describe('signed in', () => {
    beforeEach(() => {
      oidc.session = { access: 'access-1', refresh: 'refresh-1' };
    });

    it('shows the personal space and the initials of the user', async () => {
      await start();
      const call = await apiCall();
      expect(call.request.headers.get('Authorization')).toBe('Bearer access-1');

      call.flush(ME);

      await shows('Personal');
      expect(page.querySelector('pl-avatar')?.textContent?.trim()).toBe('AT');
    });

    it.each([
      [{ name: 'Ana Maria de Test' }, 'AT'],
      [{ given_name: 'élia' }, 'É'],
      [{}, ''],
    ])('shows initials for %o', async (claims, expected) => {
      oidc.claims = claims;
      await start();
      (await apiCall()).flush(ME);

      await shows('Personal');
      expect(page.querySelector('pl-avatar')?.textContent?.trim()).toBe(expected);
    });

    it('never shows the welcome page', async () => {
      await start();
      (await apiCall()).flush(ME);

      await TestBed.inject(Router).navigateByUrl('/welcome');

      expect(TestBed.inject(Router).url).toBe('/');
    });

    it('stays signed in when the backend fails, and can try again', async () => {
      await start();
      (await apiCall()).flush(null, { status: 503, statusText: 'Unavailable' });
      await shows('We could not load your space.');

      click('Try again');

      (await apiCall()).flush(ME);
      await shows('Personal');
      expect(oidc.forceRefreshSession).not.toHaveBeenCalled();
    });

    it('renews an expired access token and repeats the call', async () => {
      await start();
      (await apiCall()).flush(null, UNAUTHORIZED);

      await renewing();
      oidc.renewals.next('access-2');

      const repeated = await apiCall();
      expect(repeated.request.headers.get('Authorization')).toBe('Bearer access-2');
      repeated.flush(ME);
      await shows('Personal');
    });

    it('uses the token of another tab that has just renewed it', async () => {
      await start();
      const call = await apiCall();
      oidc.session = { access: 'access-from-other-tab', refresh: 'refresh-2' };
      call.flush(null, UNAUTHORIZED);

      const repeated = await apiCall();

      expect(repeated.request.headers.get('Authorization')).toBe('Bearer access-from-other-tab');
      expect(oidc.forceRefreshSession).not.toHaveBeenCalled();
    });

    it('renews only once when the API rejects the new token too', async () => {
      await start();
      (await apiCall()).flush(null, UNAUTHORIZED);
      await renewing();
      oidc.renewals.next('access-2');

      (await apiCall()).flush(null, UNAUTHORIZED);

      await shows('We could not load your space.');
      expect(oidc.forceRefreshSession).toHaveBeenCalledTimes(1);
    });

    it('returns to the welcome page with a message when the session has ended', async () => {
      await start();
      (await apiCall()).flush(null, UNAUTHORIZED);

      await renewing();
      oidc.rejectRenewal();

      await shows('Your session ended.');
      expect(TestBed.inject(Router).url).toBe('/welcome');
    });

    it('stays signed in when the provider is unreachable during a renewal', async () => {
      await start();
      (await apiCall()).flush(null, UNAUTHORIZED);

      await renewing();
      oidc.renewals.error(new Error('timeout'));

      await shows('We could not load your space.');
      expect(TestBed.inject(Router).url).toBe('/');
    });

    it('shares one renewal between parallel calls', async () => {
      await start();
      (await apiCall()).flush(ME);
      const client = TestBed.inject(HttpClient);
      client.get('/api/first').subscribe();
      client.get('/api/second').subscribe();
      http.expectOne('/api/first').flush(null, UNAUTHORIZED);
      http.expectOne('/api/second').flush(null, UNAUTHORIZED);

      await renewing();
      oidc.renewals.next('access-2');

      (await vi.waitFor(() => http.expectOne('/api/first'))).flush({});
      (await vi.waitFor(() => http.expectOne('/api/second'))).flush({});
      expect(oidc.forceRefreshSession).toHaveBeenCalledTimes(1);
    });

    it.each(['https://other.test/api/me', '/apis', '/assets/api/me'])(
      'does not send the token to %s',
      async (url) => {
        await start();
        (await apiCall()).flush(ME);

        TestBed.inject(HttpClient).get(url).subscribe();

        expect(http.expectOne(url).request.headers.has('Authorization')).toBe(false);
      },
    );

    describe('settings', () => {
      const sheet = () => document.querySelector<HTMLElement>('ion-modal');
      const openSettings = async () => {
        await vi.waitFor(() => click('Settings'));
        await vi.waitFor(() => expect(sheet()?.textContent).toContain('Sign out'));
      };
      const clickInSheet = (label: string) => click(label, sheet()!);

      it('opens over the home screen and closes again', async () => {
        await start();
        (await apiCall()).flush(ME);
        await shows('Personal');

        await openSettings();

        expect(sheet()?.textContent).toContain('Ana Test');
        const dialog = sheet()?.shadowRoot?.querySelector('[role=dialog]');
        expect(dialog?.getAttribute('aria-label')).toBe('Settings');
        await shows('Personal');
        clickInSheet('Close');
        await vi.waitFor(() => expect(sheet()).toBeNull());
      });

      it('changes the language everywhere', async () => {
        await start();
        (await apiCall()).flush(ME);
        await openSettings();

        const select = sheet()!.querySelector('select')!;
        expect(select.value).toBe('en');
        select.value = 'pt';
        select.dispatchEvent(new Event('change'));

        await shows('Pessoal');
        await vi.waitFor(() => expect(sheet()?.textContent).toContain('Terminar sessão'));
        expect(localStorage.getItem('purseloop.language')).toBe('pt');
      });

      it('signs out here and at the provider, even when the space did not load', async () => {
        await start();
        (await apiCall()).flush(null, { status: 503, statusText: 'Unavailable' });
        await openSettings();

        clickInSheet('Sign out');

        expect(oidc.logoff).toHaveBeenCalled();
        expect(oidc.logoffLocal).toHaveBeenCalled();
      });

      it('closes when the session ends', async () => {
        await start();
        const call = await apiCall();
        await openSettings();

        call.flush(null, UNAUTHORIZED);
        await renewing();
        oidc.rejectRenewal();

        await shows('Your session ended.');
        await vi.waitFor(() => expect(sheet()).toBeNull());
      });
    });
  });
});
