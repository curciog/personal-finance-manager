import { Params } from '@angular/router';

// Goes with a navigation to the login made right after the app found out that there is no session,
// so that the login does not ask the API about it again.
export const SIGNED_OUT = Symbol('signed out');

// Keeps in the address of the login the page that was asked for.
export function returnParams(asked: string): Params {
  return asked === '/' ? {} : { returnUrl: asked };
}

// The address to open from a returnUrl. Anyone can write one into a link to the real login, so only
// a page of this app is accepted: another site, made to look like this one, could ask for the
// password again. One slash and not two, as "//site" and "/\site" are other sites to a browser,
// which also drops the tabs and line breaks that could hide them.
export function appUrl(returnUrl: string | null): string {
  return returnUrl && /^\/(?!\/)[^\\\s]*$/.test(returnUrl) ? returnUrl : '/';
}
