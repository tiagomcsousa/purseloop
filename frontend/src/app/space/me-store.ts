import { httpResource } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AuthService } from '../auth/auth-service';
import { Me } from './me';

/** On its own, so that everything that looks at a space shares one answer. */
@Injectable({ providedIn: 'root' })
export class MeStore {
  private readonly auth = inject(AuthService);
  readonly resource = httpResource<Me>(() => (this.auth.signedIn() ? '/api/me' : undefined));
}
