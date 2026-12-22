import { Injectable, signal } from '@angular/core';

/** The category that the summary highlights and the entries are limited to. */
@Injectable({ providedIn: 'root' })
export class CategoryFilter {
  private readonly chosen = signal<string | null>(null);
  readonly id = this.chosen.asReadonly();

  toggle(id: string): void {
    this.chosen.update((current) => (current === id ? null : id));
  }

  clear(): void {
    this.chosen.set(null);
  }
}
