// The theme chosen in Ajustes, kept on this device only. public/theme.js, which reads it before the
// first paint, uses the same key and values.
export type Theme = 'sistema' | 'claro' | 'escuro';

const KEY = 'tema';

// The one on the page. Without one forced there, that of the system.
export function currentTheme(): Theme {
  return (document.documentElement.getAttribute('data-tema') as Theme | null) ?? 'sistema';
}

export function chooseTheme(theme: Theme): void {
  const forced = theme === 'sistema' ? null : theme;
  if (forced) {
    document.documentElement.setAttribute('data-tema', forced);
  } else {
    document.documentElement.removeAttribute('data-tema');
  }
  try {
    if (forced) {
      localStorage.setItem(KEY, forced);
    } else {
      localStorage.removeItem(KEY);
    }
  } catch {
    // Storage blocked: the choice lasts until the page is loaded again.
  }
}
