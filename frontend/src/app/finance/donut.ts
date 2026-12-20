import { Component, computed, input, output } from '@angular/core';
import { CategoryColour } from './category';
import { CategorySpending } from './summary-store';

const RADIUS = 84;
const LENGTH = 2 * Math.PI * RADIUS;
const GAP = 3;
const SHORTEST = GAP + 3;

/** Neighbours in this order can be told apart by colour-blind users. */
const COLOUR_ORDER: CategoryColour[] = [
  'BLUE',
  'ORANGE',
  'AQUA',
  'YELLOW',
  'MAGENTA',
  'GREEN',
  'VIOLET',
  'RED',
  'GREY',
];

/** Hidden from screen readers, because the bars beside it say and do the same. */
@Component({
  selector: 'pl-donut',
  templateUrl: './donut.html',
  styleUrl: './donut.scss',
})
export class Donut {
  readonly spending = input.required<CategorySpending[]>();
  readonly selected = input<string>();
  readonly choose = output<string>();

  protected readonly radius = RADIUS;
  protected readonly slices = computed(() => {
    const ordered = [...this.spending()].sort(
      (a, b) => COLOUR_ORDER.indexOf(a.category.colour) - COLOUR_ORDER.indexOf(b.category.colour),
    );
    const gap = ordered.length > 1 ? GAP : 0;
    let start = 0;
    return lengths(ordered.map(({ share }) => share)).map((length, index) => {
      const { id, colour } = ordered[index].category;
      const slice = {
        id,
        colour: `var(--pl-category-${colour.toLowerCase()})`,
        dash: `${length - gap} ${LENGTH}`,
        offset: -start,
      };
      start += length;
      return slice;
    });
  });
}

/** Very small shares get a length that can still be seen, taken from the others. */
function lengths(shares: number[]): number[] {
  const isSmall = (share: number) => share * LENGTH < SHORTEST;
  const small = shares.filter(isSmall);
  const large = shares.reduce((sum, share) => sum + (isSmall(share) ? 0 : share), 0);
  const left = LENGTH - small.length * SHORTEST;
  return shares.map((share) => (isSmall(share) ? SHORTEST : (share / large) * left));
}
