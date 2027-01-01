import { Component, computed, input } from '@angular/core';
import { Category, CategoryType } from '../features/categories/category.service';

// The drawings of the prototype of the Lazuri kit, by the icon the API keeps.
const OTHERS = 'M6 12h.01M12 12h.01M18 12h.01';
const INCOME = 'M12 4.5v14M6 12.8l6 5.9 6-5.9';
const DRAWINGS = new Map([
  // Alimentação
  ['restaurant', 'M7 4v5.5a2.2 2.2 0 0 0 4.4 0V4M9.2 12v8M17 4c-1.8 1-2.6 3.6-2.6 7H17m0-7v16'],
  // Transporte
  ['directions_bus', 'M4.5 16.5v-4.3l1.8-5.2h11.4l1.8 5.2v4.3zM4.5 12.2h15M7.5 16.5v2M16.5 16.5v2'],
  // Moradia
  ['home', 'M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z'],
  // Saúde
  [
    'medical_services',
    'M12 19.5S4.5 15 4.5 9.6A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7.5 1.6c0 5.4-7.5 9.9-7.5 9.9z',
  ],
  // Educação
  [
    'school',
    'M4 5.5h5.5A2.5 2.5 0 0 1 12 8v11.5a2 2 0 0 0-2-2H4zM20 5.5h-5.5A2.5 2.5 0 0 0 12 8v11.5a2 2 0 0 1 2-2h6z',
  ],
  // Lazer
  ['sports_esports', 'M4 7.5h16v2.8a1.8 1.8 0 0 0 0 3.4v2.8H4v-2.8a1.8 1.8 0 0 0 0-3.4zM14 7.5v9'],
  // Compras
  ['shopping_bag', 'M6 8.5h12l1 11H5zM9 8.5V7a3 3 0 0 1 6 0v1.5'],
  // Contas da casa
  ['receipt_long', 'M13 3.5 5.5 13.5H11l-.8 7 8-10.5h-5.6z'],
]);

// The colors the app gave by itself before Lazuri, by the variable that takes the place of each.
// Any other saved color is shown as it is.
const OLD_COLORS = new Map([
  // Those of CategoryService.java, in its order.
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
  // The one of the category form, too dark to be seen in the dark theme.
  ['#24262D', '--neutro'],
]);

// The color a category is painted with, from the one saved for it.
export function categoryColor(saved: string): string {
  // The API takes the letters in either case.
  const variable = OLD_COLORS.get(saved.toUpperCase());
  return variable ? `var(${variable})` : saved;
}

// What the tile of a transaction takes. Without its category, the drawing of Outros, or of Receita,
// in the gray of Outros.
export function categoryLook(
  type: CategoryType,
  category?: Category,
): Pick<Category, 'type' | 'icon' | 'color'> {
  return { type, icon: category?.icon ?? '', color: category?.color ?? '#757575' };
}

// The drawing of a category on a tile of its color. It says nothing by itself: who uses it writes
// the name.
@Component({
  selector: 'app-category-icon',
  template: `
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path [attr.d]="drawing()" />
    </svg>
  `,
  host: { 'aria-hidden': 'true', '[style.--c]': 'color()', '[class.pencil]': 'pencil()' },
  // The .tile of the kit.
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: 36px;
      height: 36px;
      border-radius: 11px;
      background: color-mix(in srgb, var(--c) var(--tile-tint), var(--folha));
      color: var(--c);
    }

    // Striped, as drawn in pencil: what is still to come. The .lapis-tile of the kit, whose stripes
    // are masked by a vector: as a gradient, Firefox can break so thin a line into dots.
    :host(.pencil) {
      position: relative;
      background: none;
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 34%, transparent);
    }

    :host(.pencil)::before {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: inherit;
      background: var(--c);
      opacity: var(--tile-lapis);
      mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='36' height='36'%3E%3Cpattern id='p' width='5' height='5' patternUnits='userSpaceOnUse' patternTransform='rotate(38)'%3E%3Cpath d='M0 0V5' stroke='black' stroke-width='3'/%3E%3C/pattern%3E%3Crect width='36' height='36' fill='url(%23p)'/%3E%3C/svg%3E");
    }

    svg {
      // Above the stripes.
      position: relative;
      width: 19px;
      height: 19px;
    }
  `,
})
export class CategoryIconComponent {
  readonly category = input.required<Pick<Category, 'type' | 'icon' | 'color'>>();
  readonly pencil = input(false);

  readonly drawing = computed(() => {
    const { type, icon } = this.category();
    return type === 'INCOME' ? INCOME : (DRAWINGS.get(icon) ?? OTHERS);
  });

  readonly color = computed(() => categoryColor(this.category().color));
}
