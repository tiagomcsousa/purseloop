import {
  afterRenderEffect,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  untracked,
} from '@angular/core';
import { IonButton, IonIcon, IonSpinner } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { close, home } from 'ionicons/icons';
import { HouseholdStore } from '../../../household/household-store';
import { Membership } from '../../../household/membership';
import { LanguageService } from '../../../language/language-service';
import { CurrentSpace } from '../../../space/current-space';
import { LoadState } from '../../../ui/load-state/load-state';
import { Sheets } from '../../../ui/sheets';
import { Visibility } from '../../../ui/visibility';
import { addDays, formatDay } from '../../dates/calendar';
import { categoryName } from '../../categories/category';
import { CategoryFilter } from '../../categories/category-filter';
import { CategoryStore } from '../../categories/category-store';
import { isOwnShare, isTransfer, Row, rowId } from '../entry';
import { CurrentDate } from '../../dates/current-date';
import { OpenEntryForms } from '../open-entry-forms';
import { EntryRow } from '../entry-row/entry-row';
import { EntryStore } from '../entry-store';
import { SelectedPeriod } from '../../dates/selected-period';
import { ShareRow } from '../share-row/share-row';
import { SummaryStore } from '../../summary/summary-store';
import { TransferRow } from '../../settling/transfer-row/transfer-row';

@Component({
  imports: [
    EntryRow,
    IonButton,
    IonIcon,
    IonSpinner,
    LoadState,
    ShareRow,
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
  private readonly currentSpace = inject(CurrentSpace);
  private readonly household = inject(HouseholdStore);
  private readonly membership = inject(Membership);
  private readonly currentDate = inject(CurrentDate).value;
  private readonly categories = inject(CategoryStore).resource;
  private readonly summary = inject(SummaryStore);
  private readonly locale = inject(LanguageService).locale;

  protected readonly filter = inject(CategoryFilter);
  protected readonly filtered = computed(() => {
    const id = this.filter.id();
    return id ? this.summary.category(id) : undefined;
  });
  protected readonly categoryName = categoryName;
  protected readonly clearIcon = close;
  protected readonly householdIcon = home;
  protected readonly isTransfer = isTransfer;
  protected readonly isOwnShare = isOwnShare;
  protected readonly rowId = rowId;

  protected readonly ready = computed(
    () => this.store.firstPage.hasValue() && this.categories.hasValue(),
  );
  protected readonly pending = computed(() =>
    this.store.firstPage.hasValue() ? this.categories : this.store.firstPage,
  );
  protected readonly days = computed(() => {
    const days: { date: string; rows: Row[] }[] = [];
    for (const row of this.store.rows()) {
      const last = days[days.length - 1];
      if (last?.date === row.date) last.rows.push(row);
      else days.push({ date: row.date, rows: [row] });
    }
    return days;
  });

  private readonly forms = inject(OpenEntryForms);
  private readonly sheets = inject(Sheets);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private openedIndex: number | null = null;
  private readonly spaceId = computed(() => this.currentSpace.shown()?.id);

  constructor() {
    effect(() => {
      this.spaceId();
      // Under a sheet that is already open, the list replaces the button that opened it.
      if (untracked(this.sheets.isOpen)) this.openedIndex = 0;
    });
    afterRenderEffect(() => {
      if (this.sheets.isOpen() || this.store.firstPage.isLoading() || !this.ready()) return;
      const index = this.openedIndex;
      this.openedIndex = null;
      // The row that had the focus is gone when its entry was deleted or moved.
      if (index !== null && document.activeElement === document.body) this.focusNear(index);
    });
  }

  /** Someone may have joined or left, or changed what the household has and so the user's shares and transfers. */
  protected reloadWhenVisible(): void {
    if (document.visibilityState !== 'visible' || !this.currentSpace.household()) return;
    this.store.refresh();
    this.categories.reload();
    this.household.reload();
    void this.membership.check();
  }

  protected open(row: Row): void {
    this.openedIndex = this.store.rows().indexOf(row);
    if (isTransfer(row)) this.forms.settle(row);
    else if (isOwnShare(row)) this.forms.editShared(row);
    else this.forms.edit(row);
  }

  private focusNear(index: number): void {
    const rows = this.host.querySelectorAll<HTMLElement>('li button, li [tabindex]');
    const target = rows[Math.min(index, rows.length - 1)] ?? this.host.querySelector('.empty');
    target?.focus();
  }

  protected dayName(date: string, t: (key: string) => string): string {
    if (date === this.currentDate()) return t('entries.today');
    if (date === addDays(this.currentDate(), -1)) return t('entries.yesterday');
    return formatDay(date, this.locale());
  }
}
