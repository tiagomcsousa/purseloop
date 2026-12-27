import { HttpInterceptorFn } from '@angular/common/http';
import { inject, Injector } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { errorKey } from '../finance/error-message';

/** The owner can remove the user while the app is open. Then nothing of the household is found any more. */
export const noLongerMemberInterceptor: HttpInterceptorFn = (request, next) => {
  const injector = inject(Injector);
  return next(request).pipe(
    catchError((error: unknown) => {
      if (errorKey(error) === 'errors.identity.space.not_found') {
        // Loaded only now, to keep the start of the app small.
        void import('./membership').then(({ Membership }) => injector.get(Membership).check());
      }
      return throwError(() => error);
    }),
  );
};
