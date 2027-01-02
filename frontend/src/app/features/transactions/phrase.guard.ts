import { BreakpointObserver } from '@angular/cdk/layout';
import { inject, Injector } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SMALL_SCREEN } from '../../shared/small-screen';

// The address of a new transaction: the list, with what writes one open over it. A sheet on a phone,
// and "Anote numa frase" on a computer.
export const phraseGuard: CanActivateFn = async ({ queryParams }) => {
  const phone = inject(BreakpointObserver).isMatched(SMALL_SCREEN);
  const injector = inject(Injector);
  const list = inject(Router).createUrlTree(['/transactions'], { queryParams });
  // Loaded only here, to keep the dialogs out of what the sign-in screen downloads.
  if (phone) {
    (await import('./entry-sheet.component')).openEntrySheet(injector);
  } else {
    (await import('./phrase.dialog')).openPhraseDialog(injector);
  }
  return list;
};
