import { afterRenderEffect, Component, computed, ElementRef, inject } from '@angular/core';
import { IonButton, IonIcon, IonSpinner } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { close } from 'ionicons/icons';
import { LanguageService } from '../language/language-service';
import { CurrentSpace } from '../space/current-space';
import { LoadState } from '../ui/load-state';
import { Sheets } from '../ui/sheets';
import { Visibility } from '../ui/visibility';
import { addDays, formatDay } from './calendar';
import { categoryName } from './category';
import { CategoryFilter } from './category-filter';
import { CategoryStore } from './category-store';
import { Entry } from './entry';
import { CurrentDate } from './current-date';
import { EntryForms } from './entry-forms';
import { EntryRow } from './entry-row';
import { EntryStore } from './entry-store';
import { SelectedPeriod } from './selected-period';
import { Transfer } from './settling';
import { TransferRow } from './transfer-row';

@Component({
  imports: [
    EntryRow,
    IonButton,
    IonIcon,
    IonSpinner,
    LoadState,
    TransferRow,
    TranslocoDirective,
    Visibility,
  ],
  selector: 'pl-entry-list',
  templateUrl: './entry-list.html',
  styleUrl: './entry-list.scss',
  host: { '(document:visibilitychange)': 'reloadWhenVisible()' },
})
export class EntryList {
  protected readonly store = inject(EntryStore);
  protected readonly period = inject(SelectedPeriod);
  private readonly isHousehold = inject(CurrentSpace).isHousehold;
  private readonly currentDate = inject(CurrentDate).value;
  private readonly categoryStore = inject(CategoryStore);
  private readonly categories = this.categoryStore.resource;
  private readonly locale = inject(LanguageService).locale;

  protected readonly filter = inject(CategoryFilter);
  protected readonly filtered = computed(() => {
    const id = this.filter.id();
    return id ? this.categoryStore.find(id) : undefined;
  });
  protected readonly categoryName = categoryName;
  protected readonly clearIcon = close;

  protected readonly ready = computed(
    () => this.store.firstPage.hasValue() && this.categories.hasValue(),
  );
  protected readonly pending = computed(() =>
    this.store.firstPage.hasValue() ? this.categories : this.store.firstPage,
  );
  protected readonly days = computed(() => {
    const days: { date: string; rows: (Entry | Transfer)[] }[] = [];
    for (const row of this.store.rows()) {
      const last = days[days.length - 1];
      if (last?.date === row.date) last.rows.push(row);
      else days.push({ date: row.date, rows: [row] });
    }
    return days;
  });

  private readonly forms = inject(EntryForms);
  private readonly sheets = inject(Sheets);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  /** Under a sheet that is already open, the list replaces the button that opened it. */
  private openedIndex: number | null = this.sheets.isOpen() ? 0 : null;

  constructor() {
    afterRenderEffect(() => {
      if (this.sheets.isOpen() || this.store.firstPage.isLoading() || !this.ready()) return;
      const index = this.openedIndex;
      this.openedIndex = null;
      // The row that had the focus is gone when its entry was deleted or moved.
      if (index !== null && document.activeElement === document.body) this.focusNear(index);
    });
  }

  /** Other members can change what the household has. */
  protected reloadWhenVisible(): void {
    if (document.visibilityState !== 'visible' || !this.isHousehold()) return;
    this.store.refresh();
    this.categories.reload();
  }

  protected isTransfer(row: Entry | Transfer): row is Transfer {
    return 'fromId' in row;
  }

  protected open(row: Entry | Transfer): void {
    this.openedIndex = this.store.rows().indexOf(row);
    if (this.isTransfer(row)) this.forms.settle(row);
    else this.forms.edit(row);
  }

  private focusNear(index: number): void {
    const rows = this.host.querySelectorAll<HTMLElement>('li button');
    const target = rows[Math.min(index, rows.length - 1)] ?? this.host.querySelector('.empty');
    target?.focus();
  }

  protected dayName(date: string, t: (key: string) => string): string {
    if (date === this.currentDate()) return t('entries.today');
    if (date === addDays(this.currentDate(), -1)) return t('entries.yesterday');
    return formatDay(date, this.locale());
  }
}
