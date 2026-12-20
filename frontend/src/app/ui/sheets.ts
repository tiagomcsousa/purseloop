import { inject, Injectable, Type } from '@angular/core';
import { NavigationStart, Router } from '@angular/router';
import { ModalController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { filter } from 'rxjs';

const WIDE = '(min-width: 992px)';

/** Opens a component over the current screen: a bottom sheet on a phone, a dialog on desktop. */
@Injectable({ providedIn: 'root' })
export class Sheets {
  private readonly modals = inject(ModalController);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private opening = false;
  private current?: HTMLIonModalElement;

  async open(titleKey: string, load: () => Promise<Type<unknown>>): Promise<void> {
    if (this.opening || this.current) return;
    this.opening = true;
    try {
      const modal = await this.modals.create({
        component: await load(),
        cssClass: 'pl-sheet',
        htmlAttributes: { 'aria-label': this.transloco.translate(titleKey) },
        // Ionic's own handle has a label that cannot be translated.
        handle: false,
        ...(matchMedia(WIDE).matches ? {} : { breakpoints: [0, 1], initialBreakpoint: 1 }),
      });
      this.current = modal;
      // Losing the session leads to the welcome page, where no sheet may stay open.
      const navigation = this.router.events
        .pipe(filter((event) => event instanceof NavigationStart))
        .subscribe(() => void modal.dismiss());
      void modal.onDidDismiss().then(() => {
        this.current = undefined;
        navigation.unsubscribe();
      });
      await modal.present();
    } finally {
      this.opening = false;
    }
  }

  async close(): Promise<void> {
    await this.current?.dismiss();
  }
}
