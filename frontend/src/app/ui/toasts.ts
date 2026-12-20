import { inject, Injectable } from '@angular/core';
import { ToastController } from '@ionic/angular';

/** A short message at the bottom of the screen, also after a sheet has closed. */
@Injectable({ providedIn: 'root' })
export class Toasts {
  private readonly toasts = inject(ToastController);

  async show(message: string): Promise<void> {
    const toast = await this.toasts.create({ message, duration: 2500, cssClass: 'pl-toast' });
    await toast.present();
  }
}
