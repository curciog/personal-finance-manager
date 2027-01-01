import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HideValuesButtonComponent } from './hide-values-button.component';
import { MoneyComponent } from './money.component';
import { fakeScreen } from './screen.fake';

@Component({
  imports: [HideValuesButtonComponent, MoneyComponent],
  template: '<app-hide-values-button /><p><app-money><b>R$ 12,50</b></app-money></p>',
})
class Host {}

describe('MoneyComponent, with its button', () => {
  let fixture: ComponentFixture<Host>;

  const find = (selector: string): HTMLElement | null =>
    fixture.nativeElement.querySelector(selector);
  const open = async (width: number): Promise<void> => {
    TestBed.configureTestingModule({ providers: [fakeScreen(width).provider] });
    fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
  };
  const press = async (): Promise<void> => {
    find('button')!.click();
    await fixture.whenStable();
  };

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('gives way to dots, read as a hidden value, and comes back', async () => {
    await open(1280);
    expect(find('p')!.textContent).toBe('R$ 12,50');
    expect(find('button')!.textContent!.trim()).toBe('Esconder valores');

    await press();

    expect(find('p b')).toBeNull();
    expect(find('p [aria-hidden=true]')!.textContent).toBe('R$\u00a0••••');
    expect(find('p .visually-hidden')!.textContent).toBe('valor escondido');
    expect(find('button')!.textContent!.trim()).toBe('Mostrar valores');

    await press();

    expect(find('p')!.textContent).toBe('R$ 12,50');
  });

  it('hides and shows with the storage of the device blocked', async () => {
    const blocked = (): never => {
      throw new DOMException('Blocked', 'SecurityError');
    };
    for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(blocked);
    }
    await open(1280);

    await press();
    expect(find('p b')).toBeNull();

    await press();
    expect(find('p')!.textContent).toBe('R$ 12,50');
  });

  it('has only the eye on a phone, named by what a press does', async () => {
    await open(375);
    const name = (): string | null => find('button')!.getAttribute('aria-label');

    expect(find('button')!.textContent!.trim()).toBe('');
    expect(find('button app-icon svg path')).not.toBeNull();
    expect(name()).toBe('Esconder valores');

    await press();

    expect(name()).toBe('Mostrar valores');
  });

  it('is hidden from the first draw when that was the choice', async () => {
    localStorage.setItem('esconder-valores', 'sim');

    await open(1280);

    expect(find('p b')).toBeNull();
    expect(find('button')!.textContent!.trim()).toBe('Mostrar valores');
  });
});
