import { Component, inject } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { CategoryFilter } from '../finance/category-filter';
import { SettlingStore } from '../finance/settling-store';
import { Section } from '../space/section';

@Component({
  imports: [TranslocoDirective],
  selector: 'pl-section-switch',
  template: `
    <div *transloco="let t; prefix: 'home'" role="group" [attr.aria-label]="t('section')">
      @for (each of sections; track each) {
        <button type="button" [attr.aria-pressed]="section.shown() === each" (click)="show(each)">
          {{ t(each) }}
          @if (each === 'household' && section.shown() !== each && settling.isUnsettled()) {
            <i role="img" [attr.aria-label]="t('leftToSettle')"></i>
          }
        </button>
      }
    </div>
  `,
  styleUrl: './section-switch.scss',
  host: { '(document:visibilitychange)': 'reloadWhenVisible()' },
})
export class SectionSwitch {
  protected readonly section = inject(Section);
  protected readonly sections = ['personal', 'household'] as const;
  protected readonly settling = inject(SettlingStore);
  private readonly filter = inject(CategoryFilter);

  /** For the dot. On the household side, everything loads again. */
  protected reloadWhenVisible(): void {
    if (document.visibilityState !== 'visible' || this.section.shown() === 'household') return;
    this.settling.resource.reload();
  }

  protected show(section: (typeof this.sections)[number]): void {
    if (section === this.section.shown()) return;
    this.filter.clear();
    this.section.shown.set(section);
  }
}
