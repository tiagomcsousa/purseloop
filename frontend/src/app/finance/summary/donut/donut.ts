import { Component, computed, input, output } from '@angular/core';

const RADIUS = 84;
const LENGTH = 2 * Math.PI * RADIUS;
const GAP = 3;
const SHORTEST = GAP + 3;

export interface DonutPart {
  id: string;
  colour: string;
  /** From 0 to 1. Together they are 1. */
  share: number;
}

/** Hidden from screen readers, because the tabs and bars beside it say and do the same. */
@Component({
  selector: 'pl-donut',
  templateUrl: './donut.html',
  styleUrl: './donut.scss',
})
export class Donut {
  readonly parts = input.required<DonutPart[]>();
  readonly canChoose = input(true);
  readonly selected = input<string>();
  readonly choose = output<string>();

  protected readonly radius = RADIUS;
  protected readonly slices = computed(() => {
    const parts = this.parts();
    const gap = parts.length > 1 ? GAP : 0;
    let start = 0;
    return lengths(parts.map(({ share }) => share)).map((length, index) => {
      const slice = {
        ...parts[index],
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
