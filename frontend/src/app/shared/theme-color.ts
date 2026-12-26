// A color of styles.scss, by the name of its variable, for who cannot use the variable itself, such
// as a canvas.
export function themeColor(name: `--${string}`): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
