import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NEVER, of, throwError } from 'rxjs';
import { AppHarness, FakeOidc, ME, UNAVAILABLE } from '../testing/app-harness';

const UNAUTHORIZED = { status: 401, statusText: 'Unauthorized' };

describe('App', () => {
  let app: AppHarness;
  let oidc: FakeOidc;

  const start = () => app.start();
  const shows = (expected: string) => app.shows(expected);
  const click = (label: string) => app.click(label);
  const renewing = () => vi.waitFor(() => expect(oidc.forceRefreshSession).toHaveBeenCalled());
  const apiCall = () => app.call('/api/me');

  beforeEach(() => {
    app = new AppHarness();
    oidc = app.oidc;
  });

  afterEach(() => app.cleanUp());

  describe('signed out', () => {
    it('shows the welcome page instead of the space', async () => {
      await start();

      await shows('Your household finances, in one place.');
      expect(TestBed.inject(Router).url).toBe('/welcome');
      expect(app.page.querySelector('.notice')).toBeNull();
      app.http.expectNone('/api/me');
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
      expect(app.page.querySelector('pl-avatar')?.textContent?.trim()).toBe('AT');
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
      expect(app.page.querySelector('pl-avatar')?.textContent?.trim()).toBe(expected);
    });

    it('never shows the welcome page', async () => {
      await start();
      (await apiCall()).flush(ME);

      await TestBed.inject(Router).navigateByUrl('/welcome');

      expect(TestBed.inject(Router).url).toBe('/');
    });

    it('stays signed in when the backend fails, and can try again', async () => {
      await start();
      (await apiCall()).flush(null, UNAVAILABLE);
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
      app.http.expectOne('/api/first').flush(null, UNAUTHORIZED);
      app.http.expectOne('/api/second').flush(null, UNAUTHORIZED);

      await renewing();
      oidc.renewals.next('access-2');

      (await vi.waitFor(() => app.http.expectOne('/api/first'))).flush({});
      (await vi.waitFor(() => app.http.expectOne('/api/second'))).flush({});
      expect(oidc.forceRefreshSession).toHaveBeenCalledTimes(1);
    });

    it.each(['https://other.test/api/me', '/apis', '/assets/api/me'])(
      'does not send the token to %s',
      async (url) => {
        await start();
        (await apiCall()).flush(ME);

        TestBed.inject(HttpClient).get(url).subscribe();

        expect(app.http.expectOne(url).request.headers.has('Authorization')).toBe(false);
      },
    );

    describe('settings', () => {
      const openSettings = async () => {
        await vi.waitFor(() => click('Settings'));
        await app.sheetShows('Sign out');
      };

      it('opens over the home screen and closes again', async () => {
        await start();
        (await apiCall()).flush(ME);
        await shows('Personal');

        await openSettings();

        expect(app.sheet()?.textContent).toContain('Ana Test');
        const dialog = app.sheet()?.shadowRoot?.querySelector('[role=dialog]');
        expect(dialog?.getAttribute('aria-label')).toBe('Settings');
        await shows('Personal');
        app.clickInSheet('Close');
        await vi.waitFor(() => expect(app.sheet()).toBeNull());
      });

      it('changes the language everywhere', async () => {
        await start();
        (await apiCall()).flush(ME);
        await openSettings();

        const select = app.sheet()!.querySelector<HTMLSelectElement>('#settings-language')!;
        expect(select.value).toBe('en');
        select.value = 'pt';
        select.dispatchEvent(new Event('change'));

        await shows('Pessoal');
        await app.sheetShows('Terminar sessão');
        expect(localStorage.getItem('purseloop.language')).toBe('pt');
      });

      it('signs out here and at the provider, even when the space did not load', async () => {
        await start();
        (await apiCall()).flush(null, UNAVAILABLE);
        await openSettings();

        app.clickInSheet('Sign out');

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
        await vi.waitFor(() => expect(app.sheet()).toBeNull());
      });
    });
  });
});
