import { BreakpointObserver } from '@angular/cdk/layout';
import { inject, Injector } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SMALL_SCREEN } from '../../shared/small-screen';

// The address of a new transaction: the form on a phone, and the list with "Anote numa frase" open on
// a computer.
export const phraseGuard: CanActivateFn = async ({ queryParams }) => {
  if (inject(BreakpointObserver).isMatched(SMALL_SCREEN)) {
    return true;
  }
  const injector = inject(Injector);
  const list = inject(Router).createUrlTree(['/transactions'], { queryParams });
  // Loaded only here, to keep the dialog out of what the sign-in screen downloads.
  const { openPhraseDialog } = await import('./phrase.dialog');
  openPhraseDialog(injector);
  return list;
};
