import { Injectable, signal } from '@angular/core';

/** Which part of the home screen is shown. It starts with the personal one. */
@Injectable({ providedIn: 'root' })
export class Section {
  readonly shown = signal<'personal' | 'household'>('personal');
}
