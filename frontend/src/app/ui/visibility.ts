import { DestroyRef, Directive, ElementRef, inject, output } from '@angular/core';

/** Says when the element scrolls into view or out of it. */
@Directive({ selector: '[plVisibility]' })
export class Visibility {
  readonly plVisibility = output<boolean>();

  constructor() {
    const observer = new IntersectionObserver((changes) =>
      this.plVisibility.emit(changes[changes.length - 1].isIntersecting),
    );
    observer.observe(inject<ElementRef<Element>>(ElementRef).nativeElement);
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }
}
