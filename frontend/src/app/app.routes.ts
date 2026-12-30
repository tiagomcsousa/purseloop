import { Routes } from '@angular/router';
import { signedInGuard, signedOutGuard } from './auth/auth-guards';
import {
  INVITATION_PATH,
  invitationGuard,
  noInvitationGuard,
} from './invitation/invitation-guards';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [signedInGuard, noInvitationGuard],
    loadComponent: () => import('./home/home-page/home-page').then((m) => m.HomePage),
  },
  {
    path: 'welcome',
    canActivate: [signedOutGuard],
    loadComponent: () => import('./welcome/welcome-page').then((m) => m.WelcomePage),
  },
  {
    path: INVITATION_PATH,
    canActivate: [invitationGuard],
    // Another link in the same tab only changes the part after `#`.
    runGuardsAndResolvers: 'always',
    loadComponent: () =>
      import('./invitation/invitation-page/invitation-page').then((m) => m.InvitationPage),
  },
  { path: '**', redirectTo: '' },
];
