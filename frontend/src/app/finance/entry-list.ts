import { Component, computed, inject } from '@angular/core';
import { IonButton, IonIcon, IonSpinner } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { close } from 'ionicons/icons';
import { LanguageService } from '../language/language-service';
import { LoadState } from '../ui/load-state';
import { Visibility } from '../ui/visibility';
import { addDays, formatDay, today } from './calendar';
import { categoryName } from './category';
import { CategoryFilter } from './category-filter';
import { CategoryStore } from './category-store';
import { Entry } from './entry';
import { EntryRow } from './entry-row';
import { EntryStore } from './entry-store';

/** The entries of the selected period, grouped by day. */
@Component({
  imports: [EntryRow, IonButton, IonIcon, IonSpinner, LoadState, TranslocoDirective, Visibility],
  selector: 'pl-entry-list',
  templateUrl: './entry-list.html',
  styleUrl: './entry-list.scss',
})
export class EntryList {
  protected readonly store = inject(EntryStore);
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
    const days: { date: string; entries: Entry[] }[] = [];
    for (const entry of this.store.entries()) {
      const last = days[days.length - 1];
      if (last?.date === entry.date) last.entries.push(entry);
      else days.push({ date: entry.date, entries: [entry] });
    }
    return days;
  });

  protected dayName(date: string, t: (key: string) => string): string {
    if (date === today()) return t('entries.today');
    if (date === addDays(today(), -1)) return t('entries.yesterday');
    return formatDay(date, this.locale());
  }
}
