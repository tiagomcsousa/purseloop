import { Component, inject } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { lockClosedOutline, pricetags } from 'ionicons/icons';
import { AuthService } from '../auth/auth-service';
import { CurrentSpace } from '../space/current-space';
import { Avatar } from '../ui/avatar';
import { RoundButton } from '../ui/round-button';
import { Sheets } from '../ui/sheets';

@Component({
  imports: [Avatar, IonIcon, RoundButton, TranslocoDirective],
  selector: 'pl-home-header',
  templateUrl: './home-header.html',
  styleUrl: './home-header.scss',
})
export class HomeHeader {
  protected readonly space = inject(CurrentSpace).space;
  protected readonly auth = inject(AuthService);
  protected readonly lockIcon = lockClosedOutline;
  protected readonly categoriesIcon = pricetags;
  private readonly sheets = inject(Sheets);

  protected openSettings(): void {
    void this.sheets.open('settings.title', () =>
      import('../settings/settings-sheet').then((m) => m.SettingsSheet),
    );
  }

  protected openCategories(): void {
    void this.sheets.open('categories.title', () =>
      import('../finance/categories-sheet').then((m) => m.CategoriesSheet),
    );
  }
}
