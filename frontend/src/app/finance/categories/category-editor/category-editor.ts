import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Confirmation } from '../../../ui/confirmation/confirmation';
import { changesIn } from '../../../ui/changes-in';
import { SaveButton } from '../../../ui/save-button/save-button';
import { Saving } from '../../../ui/saving';
import { SheetHeader } from '../../../ui/sheet-header/sheet-header';
import {
  Category,
  CATEGORY_COLOURS,
  CategoryColour,
  CategoryDetails,
  categoryName,
  EntryKind,
} from '../category';
import { CategoryIcon } from '../category-icon/category-icon';
import { CATEGORY_ICON_GROUPS, CategoryIconKey } from '../icon-catalogue';
import { CategoryStore } from '../category-store';

@Component({
  imports: [CategoryIcon, Confirmation, SaveButton, SheetHeader, TranslocoDirective],
  selector: 'pl-category-editor',
  templateUrl: './category-editor.html',
  styleUrl: './category-editor.scss',
  providers: [Saving],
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
  /** The suggestion stays when the categories load again, because that would also undo the user's choice. */
  protected readonly colour = linkedSignal(
    () => this.category()?.colour ?? untracked(() => this.unusedColour()),
  );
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

  protected readonly saving = inject(Saving);

  private readonly store = inject(CategoryStore);
  private readonly header = viewChild.required(SheetHeader);
  private readonly removeButton = viewChild<ElementRef<HTMLElement>>('removeButton');
  private readonly injector = inject(Injector);
  private readonly saveId = crypto.randomUUID();

  constructor() {
    this.saving.protect(changesIn(() => [this.name(), this.colour(), this.icon()]));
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
    this.saving.confirming.set(false);
    afterNextRender(() => this.removeButton()?.nativeElement.focus(), { injector: this.injector });
  }

  private send(work: () => Promise<string | null>): Promise<void> {
    return this.saving.send(work, (id) => this.saved.emit(id));
  }

  private unusedColour(): CategoryColour {
    const used = new Set(this.store.ofKind(this.kind()).map(({ colour }) => colour));
    return CATEGORY_COLOURS.find((colour) => !used.has(colour)) ?? 'BLUE';
  }
}
