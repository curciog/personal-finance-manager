import { Component, computed, input } from '@angular/core';

export type IconName =
  'summary' | 'transactions' | 'accounts' | 'settings' | 'signOut' | 'drawer' | 'previous' | 'next';

// The drawings of the menu and the arrows, from docs/design/lapis-kit/referencia/icones.html, on a
// grid of 16. They take the color of the text around them, and say nothing: what they stand for is
// written or named.
@Component({
  selector: 'app-icon',
  template: `
    <!-- A style, and not an attribute, for the size: Material sizes the drawings of its buttons. -->
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
      [attr.stroke-width]="strokeWidth()"
      [style.width.px]="size()"
      [style.height.px]="size()"
    >
      @switch (name()) {
        @case ('summary') {
          <svg:path d="M2 13.5h12M4.5 11V8M8 11V3M11.5 11V6" />
        }
        @case ('transactions') {
          <svg:path d="M2 4h12M2 8h12M2 12h7" />
        }
        @case ('accounts') {
          <svg:rect x="2" y="3.5" width="12" height="9" rx="1.6" />
          <svg:path d="M2 6.5h12" />
        }
        @case ('settings') {
          <svg:circle cx="8" cy="8" r="2.2" />
          <svg:path
            d="M8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6 5 5M11 11l1.4 1.4M12.4 3.6 11 5M5 11l-1.4 1.4"
          />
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
  // 16 on a computer, 20 on a phone.
  readonly size = input<16 | 20>(16);

  // The arrows have a width of their own, at either size.
  readonly strokeWidth = computed(() => {
    if (this.name() === 'previous' || this.name() === 'next') {
      return 1.5;
    }
    return this.size() === 20 ? 1.3 : 1.4;
  });
}
