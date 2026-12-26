import { Injectable, signal } from '@angular/core';

const STORAGE_KEY = 'purseloop.invitation';

/** The secret of the invitation link that was opened. It outlives the trip to the sign-in page, but not the tab. */
@Injectable({ providedIn: 'root' })
export class PendingInvitation {
  private readonly current = signal(this.saved());
  readonly secret = this.current.asReadonly();

  keep(secret: string): void {
    this.current.set(secret);
    try {
      sessionStorage.setItem(STORAGE_KEY, secret);
    } catch {
      // Storage can be blocked by the browser. The link must then be opened again after signing in.
    }
  }

  clear(): void {
    this.current.set(null);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Then nothing was stored either.
    }
  }

  private saved(): string | null {
    try {
      return sessionStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  }
}
