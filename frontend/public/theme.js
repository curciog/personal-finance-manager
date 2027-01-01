// Runs before the first paint, so that a theme chosen in Ajustes does not flash the other one.
// The key and the values are those of src/app/core/theme.ts.
try {
  const theme = localStorage.getItem('tema');
  if (theme === 'claro' || theme === 'escuro') {
    document.documentElement.setAttribute('data-tema', theme);
  }
} catch {
  // Storage blocked: the theme of the system.
}
