import { Component, inject, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { closeOutline } from 'ionicons/icons';
import { Sheets } from './sheets';

/** The top of a sheet: a title, or other content in its place, and the close button. */
@Component({
  imports: [IonIcon, TranslocoDirective],
  selector: 'pl-sheet-header',
  template: `
    @if (title()) {
      <h2>{{ title() }}</h2>
    }
    <ng-content />
    <button
      *transloco="let t"
      type="button"
      [attr.aria-label]="t('common.close')"
      (click)="sheets.close()"
    >
      <ion-icon aria-hidden="true" [icon]="closeIcon" />
    </button>
  `,
  styleUrl: './sheet-header.scss',
})
export class SheetHeader {
  readonly title = input('');
  protected readonly sheets = inject(Sheets);
  protected readonly closeIcon = closeOutline;
}
