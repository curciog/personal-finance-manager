import { BreakpointObserver } from '@angular/cdk/layout';
import { computed, DestroyRef, inject, Signal, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { currentTheme, Theme } from '../core/theme';

// Changes every time the theme of the page may have.
function injectThemeChanges(): Signal<number> {
  const changes = signal(0);
  const changed = (): void => changes.update((count) => count + 1);
  // The system went from light to dark, or back, with the app open.
  inject(BreakpointObserver)
    .observe('(prefers-color-scheme: dark)')
    .pipe(takeUntilDestroyed())
    .subscribe(changed);
  // Or a theme was forced on the page, with data-tema on <html>, as lazuri.scss allows.
  const forced = new MutationObserver(changed);
  forced.observe(document.documentElement, { attributeFilter: ['data-tema'] });
  inject(DestroyRef).onDestroy(() => forced.disconnect());
  return changes.asReadonly();
}

// The chosen theme, also when it is changed from elsewhere, as by the button of the menu.
export function injectChosenTheme(): Signal<Theme> {
  const changes = injectThemeChanges();
  return computed(() => {
    changes();
    return currentTheme();
  });
}

// Whether the page is dark, by the chosen theme or, without one, by that of the system.
export function injectDarkTheme(): Signal<boolean> {
  const chosen = injectChosenTheme();
  const system = toSignal(
    inject(BreakpointObserver)
      .observe('(prefers-color-scheme: dark)')
      .pipe(map((result) => result.matches)),
    { initialValue: false },
  );
  return computed(() => (chosen() === 'sistema' ? system() : chosen() === 'escuro'));
}
