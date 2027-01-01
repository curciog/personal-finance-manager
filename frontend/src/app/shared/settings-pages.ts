import { inject, Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';

// The three pages of Ajustes, whose addresses say nothing of that.
export const SETTINGS_PAGES = [
  { label: 'Contas', path: '/accounts' },
  { label: 'Categorias', path: '/categories' },
  { label: 'Perfil', path: '/settings' },
];

// Whether the screen is one of Ajustes, their forms included.
export function injectInSettings(): Signal<boolean> {
  const router = inject(Router);
  const inside = (): boolean => {
    const path = router.url.split(/[?#]/)[0];
    return SETTINGS_PAGES.some((page) => path === page.path || path.startsWith(`${page.path}/`));
  };
  return toSignal(
    router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(inside),
    ),
    { initialValue: inside() },
  );
}
