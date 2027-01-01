import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSidenav } from '@angular/material/sidenav';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { fakeScreen } from '../shared/screen.fake';
import { ShellLayout } from './shell.layout';

@Component({ template: '' })
class BlankPage {}

describe('ShellLayout', () => {
  let fixture: ComponentFixture<ShellLayout>;
  let api: HttpTestingController;
  let screen: ReturnType<typeof fakeScreen>;

  const open = async (url = '/', width = 1280): Promise<void> => {
    screen = fakeScreen(width);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', component: BlankPage }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        screen.provider,
      ],
    });
    api = TestBed.inject(HttpTestingController);
    await TestBed.inject(Router).navigateByUrl(url);
    fixture = TestBed.createComponent(ShellLayout);
    await fixture.whenStable();
  };
  afterEach(() => {
    // A failed check must not leave the test module behind for the next test.
    try {
      api.verify();
    } finally {
      TestBed.resetTestingModule();
      localStorage.clear();
      document.documentElement.removeAttribute('data-tema');
    }
  });

  const signIn = async (name: string): Promise<void> => {
    TestBed.inject(AuthService).restoreSession().subscribe();
    api.expectOne('/api/v1/auth/refresh').flush({ accessToken: 'token' });
    api.expectOne('/api/v1/users/me').flush({ id: '1', name, email: 'ana@example.com' });
    await fixture.whenStable();
  };

  const find = (selector: string): HTMLElement | null =>
    fixture.nativeElement.querySelector(selector);
  const all = (selector: string): HTMLElement[] => [
    ...fixture.nativeElement.querySelectorAll(selector),
  ];
  // Joins only the spaces and line breaks of the template. The one after R$ does not break the line,
  // and stays as it is.
  const written = (element: Element): string => element.textContent!.replace(/[ \n]+/g, ' ').trim();
  const current = (): string[] => all('app-sidebar [aria-current]').map(written);

  const drawer = (): MatSidenav =>
    fixture.debugElement.query(By.directive(MatSidenav)).componentInstance;
  const menuButton = (): HTMLElement | null => find('button[aria-label="Menu"]');
  const pressEsc = async (): Promise<void> => {
    find('app-sidebar a')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
    );
    await fixture.whenStable();
  };
  const resize = async (width: number): Promise<void> => {
    screen.resize(width);
    await fixture.whenStable();
  };

  describe.each([769, 1180])('at %s px, where the sidebar is a drawer', (width) => {
    const openDrawer = async (url = '/'): Promise<void> => {
      await open(url, width);
      menuButton()!.click();
      await fixture.whenStable();
      expect(drawer().opened).toBe(true);
    };

    it('keeps it closed until the button at the top of the page is used', async () => {
      await open('/', width);

      expect(drawer().opened).toBe(false);
      expect(drawer().mode).toBe('over');
      expect(find('mat-sidenav-content > :first-child')).toBe(menuButton());
      // The menu is the sidebar.
      expect(find('mat-sidenav app-sidebar')).not.toBeNull();

      menuButton()!.click();
      await fixture.whenStable();

      expect(drawer().opened).toBe(true);
    });

    it('closes on Esc', async () => {
      await openDrawer();

      await pressEsc();

      expect(drawer().opened).toBe(false);
    });

    it('closes on a click outside', async () => {
      await openDrawer();

      find('.mat-drawer-backdrop')!.click();
      await fixture.whenStable();

      expect(drawer().opened).toBe(false);
    });

    it.each(['/', '/transactions', '/accounts'])('closes when "%s" is chosen', async (address) => {
      await openDrawer();

      find(`app-sidebar a[href="${address}"]`)!.click();
      await fixture.whenStable();

      expect(drawer().opened).toBe(false);
      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe(address));
    });

    it('closes when the screen already shown is chosen', async () => {
      await openDrawer('/accounts');

      find('app-sidebar a[href="/accounts"]')!.click();
      await fixture.whenStable();

      expect(drawer().opened).toBe(false);
    });

    it('stays open while the theme is changed, to show it', async () => {
      await openDrawer();

      find('app-sidebar .foot button')!.click();
      await fixture.whenStable();

      expect(drawer().opened).toBe(true);
    });
  });

  describe('when the width of the window changes', () => {
    it('keeps the sidebar beside the page on a wide screen, whatever is pressed', async () => {
      await open('/', 1181);

      expect(drawer().mode).toBe('side');
      expect(drawer().opened).toBe(true);
      expect(menuButton()).toBeNull();

      await pressEsc();
      find('app-sidebar a[href="/transactions"]')!.click();
      await fixture.whenStable();

      expect(drawer().opened).toBe(true);
    });

    it('puts the sidebar away when narrowed, and brings it back when widened', async () => {
      await open('/', 1280);

      await resize(1000);
      expect(drawer().opened).toBe(false);
      expect(menuButton()).not.toBeNull();

      menuButton()!.click();
      await fixture.whenStable();
      await resize(1280);

      expect(drawer().opened).toBe(true);
      expect(drawer().mode).toBe('side');
      expect(menuButton()).toBeNull();
    });
  });

  // The drawing of an item: which one, its size and the width of its line. Null without one.
  const drawing = (item: Element): [string, string, string] | null => {
    const icon = item.querySelector('app-icon');
    if (!icon) {
      return null;
    }
    const svg = icon.querySelector('svg')!;
    // A shape that is not of SVG is not drawn, and Material's own icons are not used on the menu.
    expect(svg.firstElementChild!.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    // Round ends and corners, as on the kit.
    expect([svg.getAttribute('stroke-linecap'), svg.getAttribute('stroke-linejoin')]).toEqual([
      'round',
      'round',
    ]);
    return [icon.getAttribute('name')!, svg.style.width, svg.getAttribute('stroke-width')!];
  };
  const drawings = (selector: string): [string, ReturnType<typeof drawing>][] =>
    all(selector).map((item) => [written(item), drawing(item)]);

  it('draws on the sidebar the icons of the Lazuri kit', async () => {
    await open('/');

    expect(drawings('app-sidebar a, app-sidebar button')).toEqual([
      ['Anotar', ['add', '20px', '1.7']],
      ['Resumo', ['summary', '20px', '1.7']],
      ['Lançamentos', ['transactions', '20px', '1.7']],
      ['Ajustes', ['settings', '20px', '1.7']],
      ['', ['moon', '20px', '1.7']],
    ]);
    expect(all('mat-icon')).toEqual([]);
  });

  it('draws on the button of the drawer the drawer, and names it', async () => {
    await open('/', 900);

    const button = find('button[aria-label="Menu"]')!;
    expect(drawing(button)).toEqual(['drawer', '16px', '1.7']);
    expect(all('mat-icon')).toEqual([]);
  });

  it('draws on a phone larger icons, and only the pencil on "Anotar"', async () => {
    await open('/', 375);

    expect(drawings('app-tabs a, app-tabs button')).toEqual([
      ['Resumo', ['summary', '20px', '1.7']],
      ['', ['pencil', '27px', '1.7']],
      ['Extrato', ['transactions', '20px', '1.7']],
    ]);
    expect(all('mat-icon')).toEqual([]);
  });

  describe('on a computer', () => {
    const links = (): [string, string | null][] =>
      all('app-sidebar a').map((link) => [written(link), link.getAttribute('href')]);
    const themeButton = (): HTMLElement => find('app-sidebar .foot button')!;
    const themeShown = (): [string | null, string | null] => [
      themeButton().getAttribute('aria-label'),
      themeButton().querySelector('app-icon')!.getAttribute('name'),
    ];
    const press = async (): Promise<void> => {
      themeButton().click();
      await fixture.whenStable();
    };

    it('has, from top to bottom, the brand, "Anotar", the three places and the foot', async () => {
      await open();

      expect([...find('app-sidebar')!.children].map((child) => child.tagName)).toEqual([
        'APP-BRAND',
        'BUTTON',
        'NAV',
        'DIV',
      ]);
      expect(links()).toEqual([
        ['Resumo', '/'],
        ['Lançamentos', '/transactions'],
        ['Ajustes', '/accounts'],
      ]);
      // afterEach fails if the menu asked for anything.
    });

    it('draws the brand in the page, in the menu, instead of a bar at the top', async () => {
      await open();

      // The drawing comes before the menu, and takes its color from the style.
      const brand = find('app-sidebar > app-brand:first-child svg')!;
      expect(brand.getAttribute('aria-label')).toBe('Lazuri');
      expect(brand.getAttribute('fill')).toBe('currentColor');
      expect(brand.querySelectorAll('path').length).toBe(9);
      expect(find('mat-nav-list')).toBeNull();
    });

    it.each([
      ['ana paula de souza', 'A'],
      ['  Élida ', 'É'],
      ['😀 Bia', '😀'],
    ])('has at the foot the initial and the name of "%s"', async (name, initial) => {
      await open();
      await signIn(name);

      expect(written(find('app-sidebar app-initial')!)).toBe(initial);
      expect(find('app-sidebar app-initial')!.getAttribute('aria-hidden')).toBe('true');
      expect(written(find('app-sidebar .name')!)).toBe(name.trim());
      // The whole name, which the style may cut short.
      expect(find('app-sidebar .name')!.title).toBe(name.trim());
    });

    it('goes to the dark theme and back with the button at the foot, and keeps it', async () => {
      await open();
      expect(themeShown()).toEqual(['Usar tema escuro', 'moon']);

      await press();
      expect(document.documentElement.getAttribute('data-tema')).toBe('escuro');
      expect(localStorage.getItem('tema')).toBe('escuro');
      expect(themeShown()).toEqual(['Usar tema claro', 'sun']);

      await press();
      expect(localStorage.getItem('tema')).toBe('claro');
      expect(themeShown()).toEqual(['Usar tema escuro', 'moon']);
    });

    it('follows the theme of the system until one is chosen', async () => {
      await open();

      screen.darken();
      await fixture.whenStable();
      expect(themeShown()).toEqual(['Usar tema claro', 'sun']);

      // From the dark of the system to light, which then stays.
      await press();
      expect(document.documentElement.getAttribute('data-tema')).toBe('claro');
      expect(themeShown()).toEqual(['Usar tema escuro', 'moon']);
    });

    it.each([
      ['/', 'Resumo'],
      ['/transactions?month=2026-11&type=EXPENSE', 'Lançamentos'],
      ['/transactions?q=food', 'Lançamentos'],
      ['/transactions/new', 'Lançamentos'],
      // The three pages of Ajustes, and their forms.
      ['/accounts', 'Ajustes'],
      ['/accounts?from=bookmark', 'Ajustes'],
      ['/accounts/new', 'Ajustes'],
      ['/accounts/a1/edit', 'Ajustes'],
      ['/categories', 'Ajustes'],
      ['/categories/new', 'Ajustes'],
      ['/categories/c1/edit', 'Ajustes'],
      ['/settings', 'Ajustes'],
    ])('marks on %s only "%s" as the current screen', async (url, label) => {
      await open(url);

      await vi.waitFor(() => expect(current()).toEqual([label]));
    });

    it.each([1280, 900])(
      'opens "Anote numa frase" with "Anotar" over the page, and gives the focus back, at %s px',
      async (width) => {
        await open('/accounts', width);
        menuButton()?.click();
        await fixture.whenStable();
        const button = find('app-sidebar .add')!;
        const dialog = (): HTMLElement | null => document.querySelector('mat-dialog-container');

        // Not focused first, as Safari leaves what is clicked.
        button.click();

        await vi.waitFor(() =>
          expect(document.activeElement).toBe(dialog()?.querySelector('input')),
        );
        expect(dialog()!.textContent).toContain('Anote numa frase');
        expect(TestBed.inject(Router).url).toBe('/accounts');

        document.activeElement!.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
        );

        await vi.waitFor(() => expect(dialog()).toBeNull());
        await vi.waitFor(() => expect(document.activeElement).toBe(button));
        // What the window asked for, cancelled with it.
        api.match(() => true);
      },
    );
  });

  // jsdom lays nothing out, so what can be checked is the rule that keeps the page in its place.
  it.each([375, 1280])(
    'does not let the padding push the end of a page away, at %s px',
    async (width) => {
      await open('/', width);

      expect(getComputedStyle(find('mat-sidenav-content')!).boxSizing).toBe('border-box');
    },
  );

  describe('on a phone', () => {
    // What the tab is called: the one with only a drawing is named.
    const label = (tab: Element): string => tab.getAttribute('aria-label') ?? written(tab);
    const currentTabs = (): string[] => all('app-tabs [aria-current]').map(label);

    it.each([375, 768])(
      'has the tabs at the bottom instead of the sidebar, at %s px',
      async (width) => {
        await open('/', width);

        expect(
          all('app-tabs a, app-tabs button').map((tab) => [label(tab), tab.getAttribute('href')]),
        ).toEqual([
          ['Resumo', '/'],
          ['Anotar', null],
          ['Extrato', '/transactions'],
        ]);
        expect(fixture.nativeElement.lastElementChild.tagName).toBe('APP-TABS');
        expect(find('mat-sidenav')).toBeNull();
        expect(find('app-sidebar')).toBeNull();
        expect(menuButton()).toBeNull();
      },
    );

    it('has no bar at the top, as each page has its own', async () => {
      await open('/', 375);

      expect(find('mat-toolbar')).toBeNull();
      // The way out is on the page of the profile: the only button is that of the tabs.
      expect(all('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Anotar']);
    });

    it.each([
      ['/', 'Resumo'],
      ['/transactions', 'Extrato'],
      ['/transactions?month=2026-11&q=food', 'Extrato'],
      ['/transactions/t1/edit', 'Extrato'],
    ])('marks on %s only the tab "%s"', async (url, tab) => {
      await open(url, 375);

      await vi.waitFor(() => expect(currentTabs()).toEqual([tab]));
    });

    // Ajustes is reached from Resumo, not from the tabs.
    it.each(['/accounts', '/accounts/new', '/categories/c1/edit', '/settings'])(
      'marks no tab on %s',
      async (url) => {
        await open(url, 375);

        await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe(url));
        expect(currentTabs()).toEqual([]);
      },
    );

    it('opens the sheet with the pencil over the page, and gives the focus back', async () => {
      await open('/accounts', 375);
      const pencil = find('app-tabs .add')!;
      const sheet = (): Element | null => document.querySelector('app-entry-sheet');

      pencil.click();
      await vi.waitFor(() => expect(document.activeElement?.closest('.entry-sheet')).toBeTruthy());
      expect(TestBed.inject(Router).url).toBe('/accounts');

      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
      );

      await vi.waitFor(() => expect(sheet()).toBeNull());
      await vi.waitFor(() => expect(document.activeElement).toBe(pencil));
      // What the sheet asked for, cancelled with it.
      api.match(() => true);
    });

    it('takes an open drawer away with the window narrowed to a phone', async () => {
      await open('/', 900);
      menuButton()!.click();
      await fixture.whenStable();

      await resize(375);

      expect(find('mat-sidenav')).toBeNull();
      expect(find('.mat-drawer-backdrop.mat-drawer-shown')).toBeNull();
      expect(find('app-tabs')).not.toBeNull();

      await resize(1280);

      expect(find('app-tabs')).toBeNull();
      expect(drawer().opened).toBe(true);
    });
  });
});
