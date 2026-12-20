import { Component, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';

@Component({
  imports: [IonIcon],
  selector: 'pl-round-button',
  template: `
    <button type="button">
      <span><ion-icon aria-hidden="true" [icon]="icon()" /></span>
      <ng-content />
    </button>
  `,
  styleUrl: './round-button.scss',
})
export class RoundButton {
  readonly icon = input.required<string>();
}
