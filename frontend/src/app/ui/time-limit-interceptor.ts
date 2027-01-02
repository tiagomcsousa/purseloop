import { HttpInterceptorFn } from '@angular/common/http';
import { timeout } from 'rxjs';

const TIME_LIMIT_MS = 20_000;

/** Gives up when our API does not answer, because a form cannot be closed while it saves. */
export const timeLimitInterceptor: HttpInterceptorFn = (request, next) =>
  request.url.startsWith('/api/') ? next(request).pipe(timeout(TIME_LIMIT_MS)) : next(request);
