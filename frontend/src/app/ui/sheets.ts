import { inject, Injectable, InputSignal, Type, signal } from '@angular/core';
import { NavigationStart, Router } from '@angular/router';
import { AnimationBuilder, createAnimation, ModalController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { filter } from 'rxjs';

const WIDE = '(min-width: 992px)';
const HAS_MOUSE = '(hover: hover) and (pointer: fine)';

type Inputs<C> = {
  [K in keyof C]?: C[K] extends InputSignal<infer T> ? T : never;
};

export interface SheetOptions<C> {
  inputs?: Inputs<C>;
  /** On desktop, a panel on the right instead of a dialog in the middle. */
  sidePanel?: boolean;
  /** Has something of the household, also while the personal space is on screen. */
  ofHousehold?: boolean;
}

/** Opens a component over the current screen: a bottom sheet on a phone, a dialog or side panel on desktop. */
@Injectable({ providedIn: 'root' })
export class Sheets {
  private readonly modals = inject(ModalController);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly openState = signal(false);
  /** True from the moment a sheet starts to open until it has closed. */
  readonly isOpen = this.openState.asReadonly();
  /** Of the last sheet that was opened. */
  isOfHousehold = false;
  private opening = false;
  private current?: HTMLIonModalElement;
  private closed?: Promise<void>;

  async open<C>(
    titleKey: string,
    load: () => Promise<Type<C>>,
    { inputs, sidePanel, ofHousehold = false }: SheetOptions<C> = {},
  ): Promise<void> {
    if (this.opening || this.current) return;
    this.opening = true;
    this.isOfHousehold = ofHousehold;
    this.openState.set(true);
    try {
      const wide = matchMedia(WIDE).matches;
      const modal = await this.modals.create({
        component: await load(),
        componentProps: inputs,
        cssClass: sidePanel ? ['pl-sheet', 'pl-side-panel'] : 'pl-sheet',
        htmlAttributes: { 'aria-label': this.transloco.translate(titleKey) },
        // Ionic's own handle has a label that cannot be translated.
        handle: false,
        ...(wide ? {} : { breakpoints: [0, 1], initialBreakpoint: 1 }),
        ...(wide && sidePanel ? { enterAnimation: slideIn, leaveAnimation: slideOut } : {}),
      });
      this.current = modal;
      // Losing the session leads to the welcome page, where no sheet may stay open.
      const navigation = this.router.events
        .pipe(filter((event) => event instanceof NavigationStart))
        .subscribe(() => void modal.dismiss());
      this.closed = modal.onDidDismiss().then(() => {
        this.current = undefined;
        this.openState.set(false);
        navigation.unsubscribe();
      });
      await modal.present();
      // On a phone, the keyboard would cover half of the sheet.
      if (matchMedia(HAS_MOUSE).matches) {
        modal.querySelector<HTMLElement>('.pl-focus-first input')?.focus();
      }
    } finally {
      this.opening = false;
      this.openState.set(!!this.current);
    }
  }

  /** When it is done, another sheet can open. */
  async close(): Promise<void> {
    await this.current?.dismiss();
    await this.closed;
  }
}

const slideIn: AnimationBuilder = (modal: HTMLElement) => {
  const part = (selector: string) =>
    createAnimation().addElement(modal.shadowRoot!.querySelector(selector)!);
  return createAnimation()
    .duration(280)
    .easing('ease-out')
    .addAnimation([
      part('ion-backdrop').fromTo('opacity', 0.01, 'var(--backdrop-opacity)'),
      part('.modal-wrapper')
        .beforeStyles({ opacity: 1 })
        .fromTo('transform', 'translateX(110%)', 'translateX(0)'),
    ]);
};

const slideOut: AnimationBuilder = (modal: HTMLElement) => slideIn(modal).direction('reverse');
