import { Component, computed, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { personOutline } from 'ionicons/icons';

@Component({
  imports: [IonIcon],
  selector: 'pl-avatar',
  template: `
    @if (initials(); as initials) {
      {{ initials }}
    } @else {
      <ion-icon [icon]="icon()" />
    }
  `,
  styleUrl: './avatar.scss',
  host: { 'aria-hidden': 'true' },
})
export class Avatar {
  readonly name = input.required<string | null>();
  /** In the place of the initials, when there is no name. */
  readonly icon = input(personOutline);
  protected readonly initials = computed(() => {
    const words = this.name()?.trim().split(/\s+/) ?? [];
    const ends = words.length > 1 ? [words[0], words[words.length - 1]] : words;
    return ends.map((word) => (Array.from(word)[0] ?? '').toLocaleUpperCase()).join('');
  });
}
