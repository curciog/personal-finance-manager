import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CategoryType } from '../features/categories/category.service';
import { CategoryIconComponent } from './category-icon.component';

describe('CategoryIconComponent', () => {
  let fixture: ComponentFixture<CategoryIconComponent>;

  const host = (): HTMLElement => fixture.nativeElement;
  const drawing = (): string => host().querySelector('path')!.getAttribute('d')!;
  const color = (): string => host().style.getPropertyValue('--c');

  const show = async (icon: string, saved = '#123456', type: CategoryType = 'EXPENSE') => {
    fixture.componentRef.setInput('category', { type, icon, color: saved });
    await fixture.whenStable();
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(CategoryIconComponent);
  });

  it('is striped only when in pencil', async () => {
    await show('home');
    expect(host().classList).not.toContain('pencil');

    fixture.componentRef.setInput('pencil', true);
    await fixture.whenStable();

    expect(host().classList).toContain('pencil');
  });

  // How each drawing of the kit begins.
  it.each([
    ['restaurant', 'M7 4v5.5'],
    ['directions_bus', 'M4.5 16.5'],
    ['home', 'M4 11.5'],
    ['medical_services', 'M12 19.5'],
    ['school', 'M4 5.5'],
    ['sports_esports', 'M4 7.5'],
    ['shopping_bag', 'M6 8.5'],
    ['receipt_long', 'M13 3.5'],
    ['more_horiz', 'M6 12h.01'],
    ['category', 'M6 12h.01'],
    ['constructor', 'M6 12h.01'],
  ])('draws %s', async (icon, start) => {
    await show(icon);

    expect(drawing().startsWith(start)).toBe(true);
  });

  it('draws any income as Receita, whatever its icon', async () => {
    await show('home', '#123456', 'INCOME');

    expect(drawing().startsWith('M12 4.5v14')).toBe(true);
  });

  it.each([
    ['#EF6C00', '--alimentacao'],
    ['#1E88E5', '--transporte'],
    ['#6D4C41', '--moradia'],
    ['#E53935', '--saude'],
    ['#3949AB', '--educacao'],
    ['#8E24AA', '--lazer'],
    ['#D81B60', '--compras'],
    ['#F9A825', '--casa'],
    ['#757575', '--neutro'],
    ['#43A047', '--receita'],
    ['#00897B', '--receita'],
    ['#00ACC1', '--receita'],
    ['#546E7A', '--receita'],
    ['#24262D', '--neutro'],
    ['#ef6c00', '--alimentacao'],
  ])('paints the old color %s with %s', async (saved, variable) => {
    await show('home', saved);

    expect(color()).toBe(`var(${variable})`);
  });

  it('paints any other color as it was saved, whatever the drawing', async () => {
    await show('restaurant', '#123456');

    expect(color()).toBe('#123456');
  });

  it('says nothing to a screen reader', async () => {
    await show('home');

    expect(host().getAttribute('aria-hidden')).toBe('true');
  });
});
