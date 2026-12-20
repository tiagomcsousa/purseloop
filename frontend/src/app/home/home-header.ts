import { Component, inject, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoDirective } from '@jsverse/transloco';
import { lockClosedOutline } from 'ionicons/icons';
import { AuthService } from '../auth/auth-service';
import { Avatar } from '../ui/avatar';
import { Sheets } from '../ui/sheets';
import { Space } from './me';

@Component({
  imports: [Avatar, IonIcon, TranslocoDirective],
  selector: 'pl-home-header',
  templateUrl: './home-header.html',
  styleUrl: './home-header.scss',
})
export class HomeHeader {
  readonly space = input.required<Space | undefined>();
  protected readonly auth = inject(AuthService);
  protected readonly lockIcon = lockClosedOutline;
  private readonly sheets = inject(Sheets);

  protected openSettings(): void {
    void this.sheets.open('settings.title', () =>
      import('../settings/settings-sheet').then((m) => m.SettingsSheet),
    );
  }
}
