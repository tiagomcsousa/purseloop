import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth-service';

/** Adds the access token to our own API only, and renews it once if the API rejects it. */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/')) return next(request);

  const auth = inject(AuthService);
  const send = (token: string) =>
    next(request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }));

  return auth
    .accessToken()
    .pipe(
      switchMap((token) =>
        send(token).pipe(
          catchError((error: unknown) =>
            error instanceof HttpErrorResponse && error.status === 401
              ? auth.renewAccessToken(token).pipe(switchMap(send))
              : throwError(() => error),
          ),
        ),
      ),
    );
};
