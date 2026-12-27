import { Component, inject } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { CategoryFilter } from '../finance/category-filter';
import { Section } from '../space/section';

@Component({
  imports: [TranslocoDirective],
  selector: 'pl-section-switch',
  template: `
    <div *transloco="let t; prefix: 'home'" role="group" [attr.aria-label]="t('section')">
      @for (each of sections; track each) {
        <button type="button" [attr.aria-pressed]="section.shown() === each" (click)="show(each)">
          {{ t(each) }}
        </button>
      }
    </div>
  `,
  styleUrl: './section-switch.scss',
})
export class SectionSwitch {
  protected readonly section = inject(Section);
  protected readonly sections = ['personal', 'household'] as const;
  private readonly filter = inject(CategoryFilter);

  protected show(section: (typeof this.sections)[number]): void {
    if (section === this.section.shown()) return;
    this.filter.clear();
    this.section.shown.set(section);
  }
}
