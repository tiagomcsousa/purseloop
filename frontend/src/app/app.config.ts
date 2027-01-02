import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, RouteReuseStrategy } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular';
import { provideTransloco, provideTranslocoTranspiler } from '@jsverse/transloco';
import { routes } from './app.routes';
import { authInterceptor } from './auth/auth-interceptor';
import { AuthService } from './auth/auth-service';
import { provideSignIn } from './auth/provide-sign-in';
import { DEFAULT_LANGUAGE, LANGUAGES } from './language/language';
import { noLongerMemberInterceptor } from './household/no-longer-member-interceptor';
import { timeLimitInterceptor } from './ui/time-limit-interceptor';
import { LanguageService } from './language/language-service';
import { SinglePassTranspiler } from './language/single-pass-transpiler';
import { TranslationLoader } from './language/translation-loader';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(
      withInterceptors([timeLimitInterceptor, noLongerMemberInterceptor, authInterceptor]),
    ),
    provideSignIn(),
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    // The iOS look everywhere, so development on a desktop matches the iPhone.
    provideIonicAngular({
      mode: 'ios',
      useSetInputAPI: true,
      animated: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    }),
    provideTransloco({
      config: {
        availableLangs: [...LANGUAGES],
        defaultLang: DEFAULT_LANGUAGE,
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
      },
      loader: TranslationLoader,
    }),
    provideTranslocoTranspiler(SinglePassTranspiler),
    // Loads the first language before rendering, so untranslated keys never flash.
    provideAppInitializer(() => inject(LanguageService).initialise()),
    // Runs before routing, so the guards know whether the user is signed in.
    provideAppInitializer(() => inject(AuthService).initialise()),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
