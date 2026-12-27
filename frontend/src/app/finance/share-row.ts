import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { LanguageService } from '../language/language-service';
import { CurrentSpace } from '../space/current-space';
import { formatAmount } from './amount';
import { formatDay } from './calendar';
import { ofHousehold } from './category';
import { CategoryIcon } from './category-icon';
import { CategoryStore } from './category-store';
import { OwnShare, titleAndDetails } from './entry';

type Translate = (key: string, params?: object) => string;

/** The user's share of a household expense. Only a member can open the expense. */
@Component({
  imports: [CategoryIcon, NgTemplateOutlet, TranslocoDirective],
  selector: 'pl-share-row',
  template: `
    <ng-container *transloco="let t">
      @let text = lines(t);
      <ng-template #content>
        @if (category(); as category) {
          <pl-category-icon [category]="category" [household]="true" />
        }
        <span class="text">
          <strong>{{ text.title }}</strong>
          @if (text.details) {
            <small>{{ text.details }}</small>
          }
        </span>
        <span class="amount">{{ amount() }}</span>
      </ng-template>
      @if (canOpen()) {
        <button type="button" [attr.aria-label]="label(text, t)" (click)="opened.emit()">
          <ng-container [ngTemplateOutlet]="content" />
        </button>
      } @else {
        <div class="row" tabindex="-1">
          <span class="spoken">{{ t('household.ownShare') }}</span>
          <ng-container [ngTemplateOutlet]="content" />
        </div>
      }
    </ng-container>
  `,
  styleUrls: ['./entry-row.scss', './share-row.scss'],
})
export class ShareRow {
  readonly share = input.required<OwnShare>();
  readonly opened = output();
  private readonly categories = inject(CategoryStore);
  private readonly currentSpace = inject(CurrentSpace);
  private readonly locale = inject(LanguageService).locale;

  protected readonly canOpen = computed(
    () => this.share().spaceId === this.currentSpace.household()?.id,
  );
  protected readonly category = computed(() => {
    const { categoryId, householdCategory } = this.share();
    return householdCategory
      ? ofHousehold(categoryId, householdCategory)
      : this.categories.find(categoryId);
  });
  protected readonly amount = computed(() => {
    const { amount, currency } = this.share();
    return '−' + formatAmount(amount, currency, this.locale());
  });

  protected lines(t: Translate): { title: string; details: string } {
    return titleAndDetails(this.share(), this.category(), t);
  }

  protected label({ title, details }: { title: string; details: string }, t: Translate): string {
    const date = formatDay(this.share().date, this.locale());
    return [t('household.ownShare'), title, details, this.amount(), date]
      .filter(Boolean)
      .join(', ');
  }
}
