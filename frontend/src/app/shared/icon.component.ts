import { Component, computed, input } from '@angular/core';

export type IconName =
  | 'summary'
  | 'transactions'
  | 'settings'
  | 'add'
  | 'pencil'
  | 'sun'
  | 'moon'
  | 'signOut'
  | 'drawer'
  | 'previous'
  | 'next';

// Those of the Lazuri kit, drawn on a grid of 24. The others still are of the first one, on 16.
const LAZURI: IconName[] = ['summary', 'transactions', 'settings', 'add', 'pencil', 'sun', 'moon'];

// The drawings of the menu and the arrows, from the Lazuri kit and from
// docs/design/lapis-kit/referencia/icones.html. They take the color of the text around them, and say nothing: what they stand for is
// written or named.
@Component({
  selector: 'app-icon',
  template: `
    <!-- A style, and not an attribute, for the size: Material sizes the drawings of its buttons. -->
    <svg
      [attr.viewBox]="viewBox()"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
      [attr.stroke-width]="strokeWidth()"
      [style.width.px]="size()"
      [style.height.px]="size()"
    >
      @switch (name()) {
        @case ('summary') {
          <svg:path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z" />
        }
        @case ('transactions') {
          <svg:path d="M5 6h14M5 12h14M5 18h8" />
        }
        @case ('settings') {
          <svg:path
            d="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM9 14.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z"
          />
        }
        @case ('add') {
          <svg:path d="M12 5v14M5 12h14" />
        }
        @case ('pencil') {
          <svg:path d="M4 20l1-4.5L16.5 4 20 7.5 8.5 19zM14 6.5l3.5 3.5" />
        }
        @case ('sun') {
          <svg:path
            d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4"
          />
        }
        @case ('moon') {
          <svg:path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" />
        }
        @case ('signOut') {
          <svg:path d="M6.5 2.5h-3a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3M10.5 5l3 3-3 3M13.5 8h-7" />
        }
        @case ('drawer') {
          <svg:rect x="2" y="3" width="12" height="10" rx="1.5" />
          <svg:path d="M6.5 3v10" />
        }
        <!-- Back, on a form, and the month before. -->
        @case ('previous') {
          <svg:path d="M10 3 5 8l5 5" />
        }
        @case ('next') {
          <svg:path d="m6 3 5 5-5 5" />
        }
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }
  `,
})
export class IconComponent {
  readonly name = input.required<IconName>();
  // 16 on a computer, 20 on a phone and on the menu, 27 on the button of the tabs.
  readonly size = input<16 | 20 | 27>(16);

  readonly viewBox = computed(() => (LAZURI.includes(this.name()) ? '0 0 24 24' : '0 0 16 16'));

  // The arrows have a width of their own, at either size, and those of Lazuri one for their grid.
  readonly strokeWidth = computed(() => {
    if (LAZURI.includes(this.name())) {
      return 1.7;
    }
    if (this.name() === 'previous' || this.name() === 'next') {
      return 1.5;
    }
    return this.size() === 20 ? 1.3 : 1.4;
  });
}
