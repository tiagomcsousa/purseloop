import { afterNextRender, Component, computed, inject, Injector, signal } from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { AuthService } from '../../auth/auth-service';
import { CurrentSpace } from '../../space/current-space';
import { MAX_NAME_LENGTH } from '../../space/me';
import { changesIn } from '../../ui/changes-in';
import { SaveButton } from '../../ui/save-button/save-button';
import { Saving } from '../../ui/saving';
import { SheetHeader } from '../../ui/sheet-header/sheet-header';
import { Sheets } from '../../ui/sheets';
import { Toasts } from '../../ui/toasts';

@Component({
  imports: [SaveButton, SheetHeader, TranslocoDirective],
  selector: 'pl-household-form',
  templateUrl: './household-form.html',
  styleUrl: './household-form.scss',
  providers: [Saving],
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
  protected readonly saving = inject(Saving);
  private readonly injector = inject(Injector);

  constructor() {
    this.saving.protect(changesIn(() => [this.name(), this.displayName()]));
  }

  protected async save(): Promise<void> {
    if (!this.complete()) return;
    await this.saving.send(
      async () => {
        await this.currentSpace.createHousehold(this.name().trim(), this.displayName().trim());
        void this.toasts.show(this.transloco.translate('household.created'));
      },
      // The list takes the focus only if it is drawn while the sheet is still open.
      () => afterNextRender(() => void this.sheets.close(), { injector: this.injector }),
    );
  }
}
