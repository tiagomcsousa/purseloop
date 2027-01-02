import {
  afterNextRender,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { MAX_NAME_LENGTH } from '../../space/me';
import { changesIn } from '../../ui/changes-in';
import { SaveButton } from '../../ui/save-button/save-button';
import { Saving } from '../../ui/saving';
import { SheetHeader } from '../../ui/sheet-header/sheet-header';

@Component({
  imports: [SaveButton, SheetHeader, TranslocoDirective],
  selector: 'pl-name-editor',
  templateUrl: './name-editor.html',
  styleUrl: './name-editor.scss',
  providers: [Saving],
})
export class NameEditor {
  readonly label = input.required<string>();
  readonly hint = input<string>();
  readonly current = input.required<string>();
  readonly save = input.required<(name: string) => Promise<void>>();
  readonly closed = output();

  protected readonly maxLength = MAX_NAME_LENGTH;
  // The current name can load again while the user types.
  protected readonly name = linkedSignal(() => untracked(this.current));
  protected readonly trimmed = computed(() => this.name().trim());
  protected readonly saving = inject(Saving);
  private readonly header = viewChild.required(SheetHeader);

  constructor() {
    this.saving.protect(changesIn(() => [this.name()]));
    afterNextRender(() => this.header().focusTitle());
  }

  protected async submit(): Promise<void> {
    if (!this.trimmed()) return;
    await this.saving.send(
      () => this.save()(this.trimmed()),
      () => this.closed.emit(),
    );
  }
}
