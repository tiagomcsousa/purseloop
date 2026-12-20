import { httpResource } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { AuthService } from '../auth/auth-service';
import { Me } from './me';

/** The space whose data the app shows. Until groups exist, that is the personal space. */
@Injectable({ providedIn: 'root' })
export class CurrentSpace {
  private readonly auth = inject(AuthService);

  readonly me = httpResource<Me>(() => (this.auth.signedIn() ? '/api/me' : undefined));
  readonly space = computed(() =>
    this.me.hasValue() ? this.me.value().spaces.find(({ type }) => type === 'PERSONAL') : undefined,
  );

  /** The URL of something in this space, or undefined while the space is not known. */
  url(path: string): string | undefined {
    const space = this.space();
    return space && `/api/spaces/${space.id}${path}`;
  }
}
