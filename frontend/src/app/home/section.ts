import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class Section {
  readonly shown = signal<'personal' | 'household'>('personal');
}
