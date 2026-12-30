import { NgTemplateOutlet } from '@angular/common';
import { afterNextRender, Component, computed, inject, Injector, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import {
  card,
  cash,
  chevronForward,
  globe,
  home,
  lockClosed,
  logOutOutline,
  person,
  pieChart,
} from 'ionicons/icons';
import { AuthService } from '../../auth/auth-service';
import { currencyName, currencyOptions } from '../../finance/amounts/currency';
import { errorKey } from '../../ui/error-message';
import { SharedAccountStore } from '../../finance/shared/shared-account-store';
import { UsualSplitEditor } from '../../finance/splits/usual-split-editor/usual-split-editor';
import { UsualSplitStore } from '../../finance/splits/usual-split-store';
import { HouseholdStore } from '../../household/household-store';
import { LANGUAGE_NAMES, LANGUAGES } from '../../language/language';
import { LanguageService } from '../../language/language-service';
import { CurrentSpace } from '../../space/current-space';
import { Avatar } from '../../ui/avatar/avatar';
import { LoadState } from '../../ui/load-state/load-state';
import { SheetHeader } from '../../ui/sheet-header/sheet-header';
import { Toasts } from '../../ui/toasts';
import { Space } from '../../space/me';
import { CurrencyList } from '../currency-list/currency-list';
import { NameEditor } from '../name-editor/name-editor';

type Setting = 'currency' | 'name' | 'displayName' | 'usualSplit';

@Component({
  imports: [
    Avatar,
    CurrencyList,
    IonIcon,
    LoadState,
    NameEditor,
    NgTemplateOutlet,
    SheetHeader,
    TranslocoDirective,
    UsualSplitEditor,
  ],
  selector: 'pl-settings-sheet',
  templateUrl: './settings-sheet.html',
  styleUrl: './settings-sheet.scss',
  host: { class: 'ion-content-scroll-host' },
})
export class SettingsSheet {
  protected readonly auth = inject(AuthService);
  protected readonly languages = inject(LanguageService);
  protected readonly languageCodes = LANGUAGES;
  protected readonly languageNames = LANGUAGE_NAMES;
  protected readonly space = inject(CurrentSpace);
  protected readonly members = inject(HouseholdStore);
  protected readonly usualSplit = inject(UsualSplitStore);
  protected readonly sharedAccount = inject(SharedAccountStore);
  protected readonly accountIcon = card;
  protected readonly turning = signal(false);
  /** The key of the message that says why it did not turn on or off. */
  protected readonly turningFailed = signal<string | null>(null);
  /** The setting whose editor takes the place of the list, while the user has its space. */
  protected readonly editing = signal<{ what: Setting; spaceId: string } | null>(null);
  protected readonly editedSpace = computed(() => this.find(this.editing()?.spaceId));
  /** Chosen but not saved yet, by space. */
  private readonly newCurrencies = signal<Record<string, string>>({});
  protected readonly currencies = currencyOptions(() => {
    const space = this.editedSpace();
    return space ? [this.currencyOf(space)] : [];
  });
  protected readonly currencyName = currencyName;
  private readonly toasts = inject(Toasts);
  private readonly transloco = inject(TranslocoService);
  private readonly injector = inject(Injector);
  protected readonly privateIcon = lockClosed;
  protected readonly householdIcon = home;
  private readonly icons: Record<Setting, string> = {
    currency: cash,
    name: home,
    displayName: person,
    usualSplit: pieChart,
  };
  protected readonly openIcon = chevronForward;
  protected readonly languageIcon = globe;
  protected readonly signOutIcon = logOutOutline;

  constructor() {
    // Another member may have turned it on or become the owner. Does nothing during the first load.
    this.sharedAccount.resource.reload();
    this.members.reload();
  }

  protected readonly rename = (name: string) =>
    this.space.renameHousehold(this.editing()!.spaceId, name);
  protected readonly changeDisplayName = (name: string) =>
    this.space.changeDisplayName(this.editing()!.spaceId, name);

  protected async turnSharedAccount(): Promise<void> {
    if (this.turning()) return;
    this.turning.set(true);
    this.turningFailed.set(null);
    try {
      await this.sharedAccount.turn(!this.sharedAccount.isOn());
    } catch (error) {
      this.turningFailed.set(errorKey(error));
    } finally {
      this.turning.set(false);
    }
  }

  protected icon(what: Setting): string {
    return this.icons[what];
  }

  protected isOwnerOf(space: Space): boolean {
    return space.type === 'HOUSEHOLD' ? this.members.isOwner() : space.role === 'OWNER';
  }

  protected isForEveryMember(what: Setting): boolean {
    return what === 'displayName' || what === 'usualSplit';
  }

  protected currencyOf(space: Space): string {
    return this.newCurrencies()[space.id] ?? space.defaultCurrency;
  }

  protected rowId(what: Setting, spaceId: string): string {
    return `pl-setting-${what}-${spaceId}`;
  }

  protected close(): void {
    const { what, spaceId } = this.editing()!;
    this.editing.set(null);
    afterNextRender(() => document.getElementById(this.rowId(what, spaceId))?.focus(), {
      injector: this.injector,
    });
  }

  /** One request at a time for a space, because the user can choose again before the answer comes. */
  protected async chooseCurrency(code: string): Promise<void> {
    const { spaceId } = this.editing()!;
    this.close();
    const saving = spaceId in this.newCurrencies();
    this.newCurrencies.update((all) => ({ ...all, [spaceId]: code }));
    if (saving) return;
    const wanted = () => this.newCurrencies()[spaceId];
    try {
      while (wanted() !== this.find(spaceId)?.defaultCurrency) {
        await this.space.changeDefaultCurrency(spaceId, wanted());
      }
    } catch (error) {
      void this.toasts.show(this.transloco.translate(errorKey(error)));
    } finally {
      this.newCurrencies.update((all) =>
        Object.fromEntries(Object.entries(all).filter(([id]) => id !== spaceId)),
      );
    }
  }

  private find(spaceId?: string): Space | undefined {
    return [this.space.space(), this.space.household()].find((space) => space?.id === spaceId);
  }
}
