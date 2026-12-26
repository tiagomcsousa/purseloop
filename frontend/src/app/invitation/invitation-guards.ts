import { inject } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router } from '@angular/router';
import { AuthService } from '../auth/auth-service';
import { PendingInvitation } from './pending-invitation';

export const INVITATION_PATH = 'invitation';

/** Takes the secret out of the address, so that it does not stay in the browser's history. */
export const invitationGuard: CanActivateFn = ({ fragment }) => {
  const router = inject(Router);
  const pending = inject(PendingInvitation);
  if (fragment) {
    pending.keep(fragment);
    return new RedirectCommand(router.parseUrl(`/${INVITATION_PATH}`), {
      replaceUrl: true,
      onSameUrlNavigation: 'reload',
    });
  }
  if (!pending.secret()) return router.parseUrl('/');
  return inject(AuthService).signedIn() || router.parseUrl('/welcome');
};

/** The sign-in provider always sends the browser back to the start page. */
export const noInvitationGuard: CanActivateFn = () =>
  !inject(PendingInvitation).secret() || inject(Router).parseUrl(`/${INVITATION_PATH}`);
