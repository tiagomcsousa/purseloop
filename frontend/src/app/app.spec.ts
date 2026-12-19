import { registerLocaleData } from '@angular/common';
import localePtPt from '@angular/common/locales/pt-PT';
import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { App } from './app';
import { appConfig } from './app.config';
import { LanguageService } from './language/language-service';

// Intl uses several kinds of non-breaking space.
const text = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear();
    registerLocaleData(localePtPt);
    TestBed.configureTestingModule({ imports: [App], providers: appConfig.providers });
    await TestBed.inject(ApplicationInitStatus).donePromise;
  });

  it('shows the home page and switches language without a reload', async () => {
    const language = TestBed.inject(LanguageService);
    language.choose('en');
    const fixture = TestBed.createComponent(App);
    TestBed.inject(Router).initialNavigation();
    const page: HTMLElement = fixture.nativeElement;

    await vi.waitFor(() => expect(text(page.querySelector('h1'))).toBe('Welcome'));
    expect(text(page.querySelector('[data-testid=amount]'))).toBe('€1,234.56');
    expect(text(page.querySelector('[data-testid=date]'))).toBe('January 31, 2026');

    language.choose('pt');

    await vi.waitFor(() => expect(text(page.querySelector('h1'))).toBe('Olá'));
    expect(text(page.querySelector('[data-testid=amount]'))).toBe('1 234,56 €');
    expect(text(page.querySelector('[data-testid=date]'))).toBe('31 de janeiro de 2026');
  });
});
