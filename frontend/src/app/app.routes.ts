import { Routes } from '@angular/router';
import { signedInGuard, signedOutGuard } from './auth/auth-guards';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [signedInGuard],
    loadComponent: () => import('./space/space-page').then((m) => m.SpacePage),
  },
  {
    path: 'welcome',
    canActivate: [signedOutGuard],
    loadComponent: () => import('./welcome/welcome-page').then((m) => m.WelcomePage),
  },
  { path: '**', redirectTo: '' },
];
