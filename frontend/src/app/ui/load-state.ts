import { HttpResourceRef } from '@angular/common/http';
import { Component, input } from '@angular/core';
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
  readonly resource = input.required<HttpResourceRef<unknown>>();
  readonly failure = input.required<string>();
}
