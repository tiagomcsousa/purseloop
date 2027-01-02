import { Component, ElementRef, inject, input, output, viewChild } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { arrowBackOutline, closeOutline } from 'ionicons/icons';
import { Sheets } from '../sheets';

/** The top of a sheet: a title, or other content in its place, and the close button. */
@Component({
  imports: [IonIcon, TranslocoDirective],
  selector: 'pl-sheet-header',
  template: `
    <ng-container *transloco="let t; prefix: 'common'">
      @if (canGoBack()) {
        <button
          type="button"
          [attr.aria-label]="t('back')"
          [attr.aria-disabled]="sheets.isSaving() || null"
          (click)="sheets.leave(goBack)"
        >
          <ion-icon aria-hidden="true" [icon]="backIcon" />
        </button>
      }
    </ng-container>
    @if (title()) {
      <h2 #heading tabindex="-1">{{ title() }}</h2>
    }
    <ng-content />
    <button
      *transloco="let t"
      type="button"
      [attr.aria-label]="t('common.close')"
      [attr.aria-disabled]="sheets.isSaving() || null"
      (click)="sheets.leave(close)"
    >
      <ion-icon aria-hidden="true" [icon]="closeIcon" />
    </button>
  `,
  styleUrl: './sheet-header.scss',
})
export class SheetHeader {
  readonly title = input('');
  readonly canGoBack = input(false);
  readonly back = output();
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  protected readonly sheets = inject(Sheets);
  protected readonly backIcon = arrowBackOutline;
  protected readonly closeIcon = closeOutline;

  protected readonly goBack = () => this.back.emit();
  protected readonly close = () => void this.sheets.close();

  /** For a new view inside the same sheet, so that screen readers announce it. */
  focusTitle(): void {
    this.heading()?.nativeElement.focus();
  }
}
