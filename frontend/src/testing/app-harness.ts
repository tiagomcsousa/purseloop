import { Location } from '@angular/common';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MOCK_PLATFORM_LOCATION_CONFIG } from '@angular/common/testing';
import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { Observable, of, Subject } from 'rxjs';
import { App } from '../app/app';
import { appConfig } from '../app/app.config';
import { LanguageService } from '../app/language/language-service';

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

  constructor() {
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
    this.oidc.session = { access: 'access-1', refresh: 'refresh-1' };
    await this.start();
    (await this.call('/api/me')).flush(ME);
    await this.shows('Personal');
  }

  /** The first call also waits for lazy-loaded code, which takes over a second on a busy computer. */
  call(url: string) {
    return vi.waitFor(() => this.http.expectOne(url), { timeout: 4000 });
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
        await vi.waitFor(() =>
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
    return vi.waitFor(() => expect(this.text()).toContain(expected));
  }

  click(label: string, within: HTMLElement = this.page): void {
    Array.from(within.querySelectorAll<HTMLElement>('ion-button, button'))
      .find(
        (element) =>
          element.textContent?.trim() === label || element.getAttribute('aria-label') === label,
      )!
      .click();
  }

  sheet(): HTMLElement | null {
    return document.querySelector<HTMLElement>('ion-modal');
  }

  sheetShows(expected: string): Promise<void> {
    return vi.waitFor(() => expect(this.text(this.sheet())).toContain(expected));
  }

  clickInSheet(label: string): void {
    this.click(label, this.sheet()!);
  }

  async chooseLanguage(language: 'en' | 'pt'): Promise<void> {
    TestBed.inject(LanguageService).choose(language);
  }

  /** Opens the calendar of months in the title, goes to the year in the label, and chooses it. */
  async choosePeriod(label: string): Promise<void> {
    const picker = this.page.querySelector<HTMLElement>('pl-period-picker')!;
    const shown = () => Number(picker.querySelector('.years strong')?.textContent);
    const year = Number(/\d{4}/.exec(label));
    picker.querySelector('button')!.click();
    await vi.waitFor(() => expect(shown()).toBeGreaterThan(0));
    while (shown() !== year) {
      const next = shown() + Math.sign(year - shown());
      const [back, forward] = picker.querySelectorAll<HTMLElement>('.years button');
      (year < shown() ? back : forward).click();
      await vi.waitFor(() => expect(shown()).toBe(next));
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
    await vi.waitFor(() => expect(all('[role="gridcell"]')).toHaveLength(42));
    all('.title')[0].click();
    await vi.waitFor(() => expect(all('.months button')).toHaveLength(12));
    const shown = () => Number(this.text(all('.title')[0]));
    while (shown() !== year) {
      const next = shown() + Math.sign(year - shown());
      all('.round')[year < shown() ? 0 : 1].click();
      await vi.waitFor(() => expect(shown()).toBe(next));
    }
    all('.months button')[month - 1].click();
    await vi.waitFor(() => expect(all('[role="gridcell"]')).toHaveLength(42));
    all('[role="gridcell"]:not(.outside)')[day - 1].click();
    await vi.waitFor(() => expect(all('.title')).toEqual([]));
  }

  toasts(message: string): Promise<void> {
    return vi.waitFor(() =>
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
    document.querySelectorAll('ion-modal, ion-toast').forEach((overlay) => overlay.remove());
    vi.unstubAllGlobals();
  }
}
