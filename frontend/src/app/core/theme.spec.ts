// @ts-expect-error The script of the <head>, read as text: TypeScript has no type for that.
import onLoad from '../../../public/theme.js' with { loader: 'text' };
import { chooseTheme, currentTheme } from './theme';

describe('the chosen theme', () => {
  const onPage = (): string | null => document.documentElement.getAttribute('data-tema');
  // What the script threw: a <script> reports it to the window instead of to who appended it.
  let errors: ErrorEvent[];
  const record = (error: ErrorEvent): number => errors.push(error);

  // Loads the page again: a new <html>, on which public/theme.js runs as it does in the <head>.
  const reload = (): void => {
    document.documentElement.removeAttribute('data-tema');
    const script = document.createElement('script');
    script.textContent = onLoad;
    document.head.append(script);
    script.remove();
  };

  beforeEach(() => {
    errors = [];
    window.addEventListener('error', record);
  });

  afterEach(() => {
    window.removeEventListener('error', record);
    vi.restoreAllMocks();
    localStorage.clear();
    document.documentElement.removeAttribute('data-tema');
  });

  it.each(['claro', 'escuro'] as const)('is "%s" at once, and again on the next load', (theme) => {
    chooseTheme(theme);
    expect(onPage()).toBe(theme);

    reload();

    expect(onPage()).toBe(theme);
    expect(currentTheme()).toBe(theme);
  });

  it('goes back to that of the system, and keeps nothing on the device', () => {
    chooseTheme('escuro');

    chooseTheme('sistema');
    expect(onPage()).toBeNull();
    expect(localStorage.getItem('tema')).toBeNull();

    reload();

    expect(currentTheme()).toBe('sistema');
  });

  it.each(['', 'sistema', 'ESCURO', 'azul'])('ignores "%s" kept on the device', (kept) => {
    localStorage.setItem('tema', kept);

    reload();

    expect(onPage()).toBeNull();
    expect(errors).toEqual([]);
  });

  it('is that of the system on load, and still changes, when the storage is blocked', () => {
    localStorage.setItem('tema', 'escuro');
    for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException('blocked', 'SecurityError');
      });
    }

    reload();
    expect(onPage()).toBeNull();
    expect(errors).toEqual([]);

    chooseTheme('escuro');
    expect(onPage()).toBe('escuro');
    chooseTheme('sistema');
    expect(onPage()).toBeNull();
  });
});
