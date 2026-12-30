import { Component, input, ResourceRef } from '@angular/core';
import { IonButton, IonSpinner } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';

/** Shows that something is loading, or why it could not be loaded, with "Try again". */
@Component({
  imports: [IonButton, IonSpinner, TranslocoDirective],
  selector: 'pl-load-state',
  templateUrl: './load-state.html',
  styleUrl: './load-state.scss',
})
export class LoadState {
  readonly resource = input.required<ResourceRef<unknown>>();
  readonly failure = input.required<string>();
  /** Also shows that it is loading while an old value is loaded again. */
  readonly waiting = input(false);
}
