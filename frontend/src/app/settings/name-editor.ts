import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { errorKey } from '../finance/error-message';
import { MAX_NAME_LENGTH } from '../space/me';
import { SheetHeader } from '../ui/sheet-header';
import { Toasts } from '../ui/toasts';

@Component({
  imports: [SheetHeader, TranslocoDirective],
  selector: 'pl-name-editor',
  templateUrl: './name-editor.html',
  styleUrl: './name-editor.scss',
})
export class NameEditor {
  readonly label = input.required<string>();
  readonly hint = input<string>();
  readonly current = input.required<string>();
  readonly save = input.required<(name: string) => Promise<void>>();
  readonly closed = output();

  protected readonly maxLength = MAX_NAME_LENGTH;
  // An earlier change can be saved while the user types the next one.
  protected readonly name = linkedSignal(() => untracked(this.current));
  protected readonly trimmed = computed(() => this.name().trim());
  protected readonly saving = signal(false);
  protected readonly failure = signal<string | null>(null);
  private readonly toasts = inject(Toasts);
  private readonly transloco = inject(TranslocoService);
  private readonly header = viewChild.required(SheetHeader);
  private open = true;

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.open = false));
    afterNextRender(() => this.header().focusTitle());
  }

  protected async submit(): Promise<void> {
    if (!this.trimmed() || this.saving()) return;
    this.saving.set(true);
    this.failure.set(null);
    try {
      await this.save()(this.trimmed());
      if (this.open) this.closed.emit();
    } catch (error) {
      this.failure.set(errorKey(error));
      this.saving.set(false);
      // The user may have left the editor before the answer came.
      if (!this.open) void this.toasts.show(this.transloco.translate(errorKey(error)));
    }
  }
}
