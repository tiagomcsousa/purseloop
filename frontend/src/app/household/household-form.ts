import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { AuthService } from '../auth/auth-service';
import { errorKey } from '../finance/error-message';
import { CurrentSpace } from '../space/current-space';
import { MAX_NAME_LENGTH } from '../space/me';
import { SheetHeader } from '../ui/sheet-header';
import { Sheets } from '../ui/sheets';
import { Toasts } from '../ui/toasts';

@Component({
  imports: [SheetHeader, TranslocoDirective],
  selector: 'pl-household-form',
  templateUrl: './household-form.html',
  styleUrl: './household-form.scss',
  host: { class: 'ion-content-scroll-host' },
})
export class HouseholdForm {
  private readonly currentSpace = inject(CurrentSpace);
  private readonly sheets = inject(Sheets);
  private readonly toasts = inject(Toasts);
  private readonly transloco = inject(TranslocoService);
  protected readonly maxLength = MAX_NAME_LENGTH;
  protected readonly name = signal(this.transloco.translate('household.suggestedName'));
  protected readonly displayName = signal(
    (inject(AuthService).userName() ?? '').slice(0, MAX_NAME_LENGTH),
  );
  protected readonly complete = computed(() => !!this.name().trim() && !!this.displayName().trim());
  protected readonly saving = signal(false);
  protected readonly failure = signal<string | null>(null);
  private readonly injector = inject(Injector);
  private open = true;

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.open = false));
  }

  protected async save(): Promise<void> {
    if (!this.complete() || this.saving()) return;
    this.saving.set(true);
    this.failure.set(null);
    try {
      await this.currentSpace.createHousehold(this.name().trim(), this.displayName().trim());
      // The list takes the focus only if it is drawn while the sheet is still open.
      if (this.open) afterNextRender(() => void this.sheets.close(), { injector: this.injector });
      void this.toasts.show(this.transloco.translate('household.created'));
    } catch (error) {
      this.failure.set(errorKey(error));
      this.saving.set(false);
      // The user may have closed the form before the answer came.
      if (!this.open) void this.toasts.show(this.transloco.translate(errorKey(error)));
    }
  }
}
