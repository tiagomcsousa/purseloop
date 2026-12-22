import { Component, inject } from '@angular/core';
import { IonContent } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { CurrentSpace } from '../space/current-space';
import { LoadState } from '../ui/load-state';
import { HomeHeader } from './home-header';

@Component({
  imports: [HomeHeader, IonContent, LoadState, TranslocoDirective],
  selector: 'pl-home-page',
  templateUrl: './home-page.html',
})
export class HomePage {
  protected readonly currentSpace = inject(CurrentSpace);
}
