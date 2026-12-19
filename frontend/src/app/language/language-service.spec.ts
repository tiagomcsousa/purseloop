import { TestBed } from '@angular/core/testing';
import { provideTransloco } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { languageFromTag } from './language';
import { LanguageService } from './language-service';
import { TranslationLoader } from './translation-loader';

describe('languageFromTag', () => {
  it.each([
    ['pt-PT', 'pt'],
    ['pt-BR', 'pt'],
    ['PT', 'pt'],
    ['en-GB', 'en'],
    ['fr-FR', 'en'],
    ['', 'en'],
  ])('maps "%s" to %s', (tag, expected) => {
    expect(languageFromTag(tag)).toBe(expected);
  });
});

describe('LanguageService', () => {
  let service: LanguageService;

  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('pt-BR');
    TestBed.configureTestingModule({
      providers: [
        provideTransloco({
          config: { availableLangs: ['en', 'pt'], defaultLang: 'en' },
          loader: TranslationLoader,
        }),
      ],
    });
    service = TestBed.inject(LanguageService);
  });

  afterEach(() => vi.restoreAllMocks());

  it('starts in the browser language when nothing is saved', async () => {
    await firstValueFrom(service.initialise());

    expect(service.language()).toBe('pt');
    expect(service.locale()).toBe('pt-PT');
    expect(document.documentElement.lang).toBe('pt-PT');
  });

  it('prefers the language the user chose before', async () => {
    service.choose('en');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideTransloco({
          config: { availableLangs: ['en', 'pt'], defaultLang: 'en' },
          loader: TranslationLoader,
        }),
      ],
    });
    const reloaded = TestBed.inject(LanguageService);
    await firstValueFrom(reloaded.initialise());

    expect(reloaded.language()).toBe('en');
  });

  it('ignores an unsupported saved value', async () => {
    localStorage.setItem('purseloop.language', 'fr');
    await firstValueFrom(service.initialise());

    expect(service.language()).toBe('pt');
  });

  it('still switches when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });

    service.choose('en');

    expect(service.language()).toBe('en');
  });
});
