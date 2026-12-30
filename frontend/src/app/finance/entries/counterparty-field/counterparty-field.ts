import { Component, computed, inject, input, linkedSignal, model, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { locationOutline } from 'ionicons/icons';
import { EntryKind } from '../../categories/category';
import { CounterpartyStore } from '../counterparty-store';

const MAX_NAMES = 5;

@Component({
  imports: [IonIcon, TranslocoDirective],
  selector: 'pl-counterparty-field',
  templateUrl: './counterparty-field.html',
  styleUrl: './counterparty-field.scss',
  host: { class: 'pl-icon-field' },
})
export class CounterpartyField {
  readonly kind = input.required<EntryKind>();
  readonly counterparty = model.required<string>();
  private readonly store = inject(CounterpartyStore);

  protected readonly icon = locationOutline;
  protected readonly typing = signal(false);
  protected readonly names = computed(() =>
    this.typing() ? this.store.matching(this.kind(), this.counterparty(), MAX_NAMES) : [],
  );
  /** The name that the arrow keys have reached. */
  protected readonly active = linkedSignal<string[], number | null>({
    source: this.names,
    computation: () => null,
  });

  protected type(text: string): void {
    this.counterparty.set(text);
    this.typing.set(true);
  }

  protected choose(name: string): void {
    this.counterparty.set(name);
    this.typing.set(false);
  }

  protected onKey(event: KeyboardEvent): void {
    const names = this.names();
    if (!names.length) return;
    const active = this.active();
    if (event.key === 'ArrowDown') {
      this.moveTo(active === null ? 0 : (active + 1) % names.length);
    } else if (event.key === 'ArrowUp') {
      this.moveTo(((active ?? 0) + names.length - 1) % names.length);
    } else if (event.key === 'Enter' && active !== null) {
      this.choose(names[active]);
    } else if (event.key === 'Escape') {
      this.typing.set(false);
      // Otherwise it would close the whole form.
      event.stopPropagation();
    } else {
      return;
    }
    event.preventDefault();
  }

  private moveTo(index: number): void {
    this.active.set(index);
    document.getElementById(`known-name-${index}`)?.scrollIntoView({ block: 'nearest' });
  }
}
