import {
  computed,
  effect,
  inject,
  Injectable,
  Injector,
  InputSignal,
  Signal,
  Type,
  signal,
} from '@angular/core';
import { NavigationStart, Router } from '@angular/router';
import {
  AlertController,
  AnimationBuilder,
  createAnimation,
  ModalController,
} from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { filter } from 'rxjs';

const WIDE = '(min-width: 992px)';
const HAS_MOUSE = '(hover: hover) and (pointer: fine)';

/** The role of a close that nothing may stop. */
const WITHOUT_ASKING = 'without-asking';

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

/** What a form in a sheet says about itself, so that nothing is lost without asking. */
export interface OpenForm {
  busy: Signal<boolean>;
  isChanged: () => boolean;
  /** The key of the question before its changes are lost. */
  question: () => string;
}

/** Opens a component over the current screen: a bottom sheet on a phone, a dialog or side panel on desktop. */
@Injectable({ providedIn: 'root' })
export class Sheets {
  private readonly injector = inject(Injector);
  private readonly modals = inject(ModalController);
  private readonly alerts = inject(AlertController);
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
  private readonly form = signal<OpenForm | undefined>(undefined);
  /** The form in the sheet is saving, so the sheet stays open until the answer comes. */
  readonly isSaving = computed(() => !!this.form()?.busy());
  private question?: HTMLIonAlertElement;
  private asking = false;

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
      // Only when needed, because a sheet with a check does not follow the finger.
      const check = effect(() => (modal.canDismiss = this.isFree() || this.mayDismiss), {
        injector: this.injector,
      });
      // Losing the session leads to the welcome page, where no sheet may stay open.
      const navigation = this.router.events
        .pipe(filter((event) => event instanceof NavigationStart))
        .subscribe(() => void this.close());
      this.closed = modal.onDidDismiss().then(() => {
        this.current = undefined;
        void this.question?.dismiss();
        this.openState.set(false);
        navigation.unsubscribe();
        check.destroy();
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

  /** Returns what to do when the form goes away. */
  protect(form: OpenForm): () => void {
    this.form.set(form);
    return () => this.form.update((current) => (current === form ? undefined : current));
  }

  /** Runs it at once, or after the user agreed to lose their changes. Does nothing while the form saves. */
  leave(go: () => void): void {
    const form = this.form();
    if (form?.busy()) return;
    if (form?.isChanged()) void this.ask(form.question(), go);
    else go();
  }

  /** Without asking. When it is done, another sheet can open. */
  async close(): Promise<void> {
    await this.current?.dismiss(undefined, WITHOUT_ASKING);
    await this.closed;
  }

  private isFree(): boolean {
    const form = this.form();
    return !form?.busy() && !form?.isChanged();
  }

  /**
   * For a swipe, Escape or a tap outside. Ionic lets nothing else close the sheet before this is done, so it does not
   * wait for the user. They close the sheet with their answer.
   */
  private readonly mayDismiss = async (_: unknown, role?: string): Promise<boolean> => {
    if (role === WITHOUT_ASKING || this.isFree()) return true;
    this.leave(() => void this.close());
    return false;
  };

  private async ask(question: string, go: () => void): Promise<void> {
    if (this.asking) return;
    this.asking = true;
    try {
      const alert = await this.alerts.create({
        header: this.transloco.translate(question),
        cssClass: 'pl-question',
        buttons: [
          { text: this.transloco.translate('common.discard.keepEditing'), role: 'cancel' },
          { text: this.transloco.translate('common.discard.yes'), role: 'destructive' },
        ],
      });
      // The sheet may have closed meanwhile, for example when the session ended.
      if (!this.current) return void alert.remove();
      this.question = alert;
      await alert.present();
      const { role } = await alert.onDidDismiss();
      if (role === 'destructive') go();
    } finally {
      this.question = undefined;
      this.asking = false;
    }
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
