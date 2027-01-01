import { TestBed } from '@angular/core/testing';
import { fakeScreen } from './screen.fake';
import { injectDarkTheme } from './theme-color';

describe('injectDarkTheme', () => {
  it('stops watching the theme once what asked for it is destroyed', () => {
    const screen = fakeScreen();
    TestBed.configureTestingModule({ providers: [screen.provider] });
    const observe = vi.spyOn(MutationObserver.prototype, 'observe');
    TestBed.runInInjectionContext(() => injectDarkTheme());
    const disconnect = vi.spyOn(observe.mock.contexts[0] as MutationObserver, 'disconnect');
    observe.mockRestore();
    expect(screen.watchesTheme()).toBe(true);

    TestBed.resetTestingModule();

    expect(screen.watchesTheme()).toBe(false);
    expect(disconnect).toHaveBeenCalled();
  });
});
