import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { Confirmation } from '../ui/confirmation';
import { SheetHeader } from '../ui/sheet-header';
import { Toasts } from '../ui/toasts';
import {
  Category,
  CATEGORY_COLOURS,
  CategoryColour,
  CategoryDetails,
  categoryName,
  EntryKind,
} from './category';
import { CategoryIcon } from './category-icon';
import { CATEGORY_ICON_GROUPS, CategoryIconKey } from './category-icons';
import { CategoryStore } from './category-store';
import { errorKey } from './error-message';

@Component({
  imports: [CategoryIcon, Confirmation, SheetHeader, TranslocoDirective],
  selector: 'pl-category-editor',
  templateUrl: './category-editor.html',
  styleUrl: './category-editor.scss',
})
export class CategoryEditor {
  readonly kind = input.required<EntryKind>();
  /** The category to change. Without one, the editor creates a category. */
  readonly category = input<Category>();
  /** The ID of the saved category, or null when it was removed. */
  readonly saved = output<string | null>();
  readonly back = output();

  protected readonly colours = CATEGORY_COLOURS;
  protected readonly iconGroups = CATEGORY_ICON_GROUPS;
  protected readonly categoryName = categoryName;

  protected readonly name = linkedSignal(() => this.category()?.name ?? '');
  protected readonly colour = linkedSignal(() => this.category()?.colour ?? this.unusedColour());
  protected readonly icon = linkedSignal<CategoryIconKey>(() => this.category()?.icon ?? 'HEART');
  protected readonly isStarter = computed(() => !!this.category()?.starterKey);
  protected readonly canRemove = computed(() => {
    const category = this.category();
    return category && category.starterKey !== 'OTHER';
  });
  /** What to send, or null while the name is missing. */
  protected readonly details = computed<CategoryDetails | null>(() => {
    const name = this.name().trim() || null;
    if (!name && !this.isStarter()) return null;
    return { name, icon: this.icon(), colour: this.colour() };
  });

  protected readonly confirming = signal(false);
  protected readonly saving = signal(false);
  protected readonly failure = signal<string | null>(null);

  private readonly store = inject(CategoryStore);
  private readonly toasts = inject(Toasts);
  private readonly transloco = inject(TranslocoService);
  private readonly header = viewChild.required(SheetHeader);
  private readonly removeButton = viewChild<ElementRef<HTMLElement>>('removeButton');
  private readonly injector = inject(Injector);
  private open = true;
  private readonly saveId = crypto.randomUUID();

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.open = false));
    afterNextRender(() => this.header().focusTitle());
  }

  protected save(): Promise<void> {
    const details = this.details();
    const category = this.category();
    if (!details) return Promise.resolve();
    return this.send(async () => {
      const saved = category
        ? await this.store.change(category.id, details)
        : await this.store.create(this.saveId, this.kind(), details);
      return saved.id;
    });
  }

  protected remove(): Promise<void> {
    return this.send(async () => {
      await this.store.archive(this.category()!.id);
      return null;
    });
  }

  protected keep(): void {
    this.confirming.set(false);
    afterNextRender(() => this.removeButton()?.nativeElement.focus(), { injector: this.injector });
  }

  private async send(work: () => Promise<string | null>): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.failure.set(null);
    try {
      const id = await work();
      if (this.open) this.saved.emit(id);
    } catch (error) {
      this.failure.set(errorKey(error));
      this.saving.set(false);
      this.confirming.set(false);
      // The user may have left the editor before the answer came.
      if (!this.open) void this.toasts.show(this.transloco.translate(errorKey(error)));
    }
  }

  private unusedColour(): CategoryColour {
    const used = new Set(this.store.ofKind(this.kind()).map(({ colour }) => colour));
    return CATEGORY_COLOURS.find((colour) => !used.has(colour)) ?? 'BLUE';
  }
}
