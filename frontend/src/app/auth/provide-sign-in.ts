import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import {
  AbstractSecurityStorage,
  DefaultLocalStorageService,
  provideAuth,
} from 'angular-auth-oidc-client';
import { environment } from '../../environments/environment';

const { issuer, clientId, scope } = environment.auth;
const appUrl = `${window.location.origin}/`;

export function provideSignIn(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideAuth({
      config: {
        authority: issuer,
        clientId,
        scope,
        redirectUrl: appUrl,
        postLogoutRedirectUri: appUrl,
        responseType: 'code',
        useRefreshToken: true,
        // Without this, a page closed during a renewal makes the next one wait until it times out.
        useRefreshTokenLock: true,
        disableRefreshTokenOfflineAccessScopeWarning: true,
        silentRenewTimeoutInSeconds: 10,
        autoUserInfo: false,
        triggerAuthorizationResultEvent: true,
      },
    }),
    { provide: AbstractSecurityStorage, useClass: DefaultLocalStorageService },
  ]);
}
