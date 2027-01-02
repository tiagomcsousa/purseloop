import { Location } from '@angular/common';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MOCK_PLATFORM_LOCATION_CONFIG } from '@angular/common/testing';
import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { firstValueFrom, Observable, of, Subject } from 'rxjs';
import { App } from '../app/app';
import { appConfig } from '../app/app.config';
import { LanguageService } from '../app/language/language-service';
import { waitFor } from './wait-for';

export const ME = {
  id: 'user-id',
  spaces: [
    {
      id: 'space-id',
      type: 'PERSONAL',
      role: 'OWNER',
      defaultCurrency: 'EUR',
      name: null,
      displayName: null,
    },
  ],
};
/** The answer about a user who is also in a household. */
export const meWith = (household: object) => ({ ...ME, spaces: [...ME.spaces, household] });
export const UNAVAILABLE = { status: 503, statusText: 'Unavailable' };

export class FakeOidc {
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

/** jsdom has no layout, so tests say what is on screen. */
class FakeIntersectionObserver {
  static readonly active = new Map<Element, FakeIntersectionObserver>();

  constructor(private readonly callback: IntersectionObserverCallback) {}

  observe(element: Element): void {
    FakeIntersectionObserver.active.set(element, this);
  }

  disconnect(): void {
    for (const [element, observer] of FakeIntersectionObserver.active) {
      if (observer === this) FakeIntersectionObserver.active.delete(element);
    }
  }

  static report(element: Element, isIntersecting: boolean): void {
    const observer = this.active.get(element)!;
    const entry = { isIntersecting, target: element } as unknown as IntersectionObserverEntry;
    observer.callback([entry], observer as unknown as IntersectionObserver);
  }
}

/** The whole app with its real configuration, a fake provider and a fake API. Create one for each test. */
export class AppHarness {
  readonly oidc = new FakeOidc();
  http!: HttpTestingController;
  page!: HTMLElement;
  private readonly openSheets = new WeakSet<EventTarget>();
  private readonly rememberOpenSheet = ({ target }: Event) => this.openSheets.add(target!);

  constructor() {
    // Angular does not reset this when the clean-up of the test before failed, and then every later test fails too.
    TestBed.resetTestingModule();
    document.addEventListener('ionModalDidPresent', this.rememberOpenSheet);
    document.addEventListener('ionAlertDidPresent', this.rememberOpenSheet);
    localStorage.clear();
    sessionStorage.clear();
    // jsdom has no Web Locks API.
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: { request: (_: string, run: () => unknown) => run() },
    });
  }

  async start(path = '/'): Promise<void> {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        ...appConfig.providers,
        provideHttpClientTesting(),
        {
          provide: MOCK_PLATFORM_LOCATION_CONFIG,
          useValue: { startUrl: `http://localhost:4200${path}` },
        },
        { provide: OidcSecurityService, useValue: this.oidc },
      ],
    });
    this.http = TestBed.inject(HttpTestingController);
    await TestBed.inject(ApplicationInitStatus).donePromise;
    TestBed.inject(LanguageService).choose('en');
    this.page = TestBed.createComponent(App).nativeElement;
    TestBed.inject(Router).initialNavigation();
  }

  /** Starts with a saved session and a loaded personal space. */
  async startSignedIn(): Promise<void> {
    await this.signIn(ME);
    await this.shows('Personal');
  }

  /** Starts with a saved session, and answers who the user is. */
  async signIn(me: object, path?: string): Promise<void> {
    this.oidc.session = { access: 'access-1', refresh: 'refresh-1' };
    await this.start(path);
    (await this.call('/api/me')).flush(me);
  }

  /** Starts on the household side. What it loads is still to be answered. */
  async openHousehold(household: object): Promise<void> {
    await this.signIn(meWith(household));
    await this.shows('Personal');
    this.click('Household');
  }

  call(url: string) {
    return waitFor(() => this.http.expectOne(url));
  }

  request(method: string, url: string) {
    return waitFor(() => this.http.expectOne({ method, url }));
  }

  /** Answers every waiting call: the same data can be asked for again before the first answer. */
  answer(url: string, body: object): Promise<void> {
    return waitFor(() => {
      const calls = this.http.match({ method: 'GET', url }).filter(({ cancelled }) => !cancelled);
      expect(calls).not.toEqual([]);
      calls.forEach((call) => call.flush(body));
    });
  }

  /** Answers what the household side loads for its month and its list, whatever the period. */
  async answerHousehold(
    entries: object[] = [],
    categories: object[] = [],
    summary: object = { totals: [], categories: [] },
    { transfers = [], positions = [] }: { transfers?: object[]; positions?: object[] } = {},
  ): Promise<void> {
    const answer = async (path: string, body: object) =>
      (
        await waitFor(() =>
          this.http.expectOne(({ url }) => url === `/api/spaces/household-id/${path}`),
        )
      ).flush(body);
    await answer('entries', { entries, transfers, shares: [], nextCursor: null });
    await answer('categories', categories);
    await answer('summary', summary);
    // Asked for before the switch, and again after it if the first answer came in time.
    this.http
      .match('/api/spaces/household-id/positions')
      .filter(({ cancelled }) => !cancelled)
      .forEach((call) => call.flush(positions));
  }

  /** What the address bar shows, with the part after `#`. */
  address(): string {
    return TestBed.inject(Location).path(true) || '/';
  }

  /** As when the user pastes a link in the tab that is already open. */
  openAddress(path: string): Promise<boolean> {
    return TestBed.inject(Router).navigateByUrl(path);
  }

  text(within: HTMLElement | null = this.page): string {
    return within?.textContent?.replace(/\s+/g, ' ') ?? '';
  }

  shows(expected: string): Promise<void> {
    return waitFor(() => expect(this.text()).toContain(expected));
  }

  click(label: string, within: HTMLElement | null = this.page): void {
    const button = Array.from(
      within?.querySelectorAll<HTMLElement>('ion-button, button') ?? [],
    ).find(
      (element) =>
        element.textContent?.trim() === label || element.getAttribute('aria-label') === label,
    );
    if (!button) throw new Error(`There is no button "${label}" to click.`);
    button.click();
  }

  sheet(): HTMLElement | null {
    return document.querySelector<HTMLElement>('ion-modal');
  }

  /** Also waits until the sheet is open. */
  async sheetShows(expected: string): Promise<void> {
    await waitFor(() => expect(this.text(this.sheet())).toContain(expected));
    await this.sheetOpens();
  }

  /** Ionic moves the focus to a sheet once it is open, which could take it from the next step. */
  sheetOpens(): Promise<void> {
    return waitFor(() => {
      const sheet = this.sheet();
      expect(sheet && this.openSheets.has(sheet), 'the sheet is open').toBe(true);
    });
  }

  sheetCloses(): Promise<void> {
    return waitFor(() => expect(this.sheet()).toBeNull());
  }

  question(): HTMLIonAlertElement | null {
    return document.querySelector<HTMLIonAlertElement>('ion-alert');
  }

  /** Also waits until the question is open, because its buttons do nothing before. */
  async asks(expected: string): Promise<void> {
    await waitFor(() => {
      const question = this.question();
      expect(this.text(question)).toContain(expected);
      expect(this.openSheets.has(question!), 'the question is open').toBe(true);
    });
  }

  async answerQuestion(label: string): Promise<void> {
    this.click(label, this.question());
    await waitFor(() => expect(this.question()).toBeNull());
  }

  clickInSheet(label: string): void {
    this.click(label, this.sheet());
  }

  /** Dates change at once, but texts only when their translation is loaded, so this waits for it. */
  async chooseLanguage(language: 'en' | 'pt'): Promise<void> {
    TestBed.inject(LanguageService).choose(language);
    await firstValueFrom(TestBed.inject(TranslocoService).load(language));
    TestBed.tick();
  }

  /** Opens the calendar of months in the title, goes to the year in the label, and chooses it. */
  async choosePeriod(label: string): Promise<void> {
    const picker = this.page.querySelector<HTMLElement>('pl-period-picker')!;
    const shown = () => Number(picker.querySelector('.years strong')?.textContent);
    const year = Number(/\d{4}/.exec(label));
    picker.querySelector('button')!.click();
    await waitFor(() => expect(shown()).toBeGreaterThan(0));
    while (shown() !== year) {
      const next = shown() + Math.sign(year - shown());
      const [back, forward] = picker.querySelectorAll<HTMLElement>('.years button');
      (year < shown() ? back : forward).click();
      await waitFor(() => expect(shown()).toBe(next));
    }
    this.click(label, picker);
  }

  /** A field of the open sheet, by its label. */
  field(label: string): HTMLInputElement | HTMLSelectElement {
    return this.sheet()!.querySelector(`[aria-label="${label}"]`)!;
  }

  type(label: string, value: string): void {
    const field = this.field(label);
    field.value = value;
    field.dispatchEvent(new Event('input'));
    field.dispatchEvent(new Event('change'));
    field.dispatchEvent(new Event('blur'));
  }

  /** Opens the calendar of the entry form, goes to the year and the month, and chooses the day. */
  async chooseDate(date: string): Promise<void> {
    const [year, month, day] = date.split('-').map(Number);
    const all = (selector: string) =>
      Array.from(this.sheet()!.querySelectorAll<HTMLElement>(`pl-day-calendar ${selector}`));
    this.sheet()!.querySelector<HTMLElement>('pl-date-field [aria-haspopup]')!.click();
    await waitFor(() => expect(all('[role="gridcell"]')).toHaveLength(42));
    all('.title')[0].click();
    await waitFor(() => expect(all('.months button')).toHaveLength(12));
    const shown = () => Number(this.text(all('.title')[0]));
    while (shown() !== year) {
      const next = shown() + Math.sign(year - shown());
      all('.round')[year < shown() ? 0 : 1].click();
      await waitFor(() => expect(shown()).toBe(next));
    }
    all('.months button')[month - 1].click();
    await waitFor(() => expect(all('[role="gridcell"]')).toHaveLength(42));
    all('[role="gridcell"]:not(.outside)')[day - 1].click();
    await waitFor(() => expect(all('.title')).toEqual([]));
  }

  toasts(message: string): Promise<void> {
    return waitFor(() =>
      expect(
        Array.from(document.querySelectorAll('ion-toast'), (toast) => toast.message),
      ).toContain(message),
    );
  }

  scrollTo(selector: string): void {
    FakeIntersectionObserver.report(this.page.querySelector(selector)!, true);
  }

  scrollPast(selector: string): void {
    FakeIntersectionObserver.report(this.page.querySelector(selector)!, false);
  }

  cleanUp(): void {
    document.removeEventListener('ionModalDidPresent', this.rememberOpenSheet);
    document.removeEventListener('ionAlertDidPresent', this.rememberOpenSheet);
    document
      .querySelectorAll('ion-modal, ion-toast, ion-alert')
      .forEach((overlay) => overlay.remove());
    vi.unstubAllGlobals();
  }
}
