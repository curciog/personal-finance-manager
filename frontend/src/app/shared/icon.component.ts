import { Component, input } from '@angular/core';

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
  | 'next'
  | 'search'
  | 'close'
  | 'eye'
  | 'trash'
  | 'note';

// The drawings of the menu and the arrows, those of the prototype of the Lazuri kit. It has none for
// the drawer and the way out: theirs are of the first kit, brought to the same grid of 24. They take
// the color of the text around them, and say nothing: what they stand for is written or named.
@Component({
  selector: 'app-icon',
  template: `
    <!-- A style, and not an attribute, for the size: Material sizes the drawings of its buttons. -->
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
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
          <svg:path
            d="M9.75 3.75h-4.5a1.5 1.5 0 0 0-1.5 1.5v13.5a1.5 1.5 0 0 0 1.5 1.5h4.5M15.75 7.5l4.5 4.5-4.5 4.5M20.25 12H9.75"
          />
        }
        @case ('close') {
          <svg:path d="M6 6l12 12M18 6 6 18" />
        }
        @case ('drawer') {
          <svg:rect x="3" y="4.5" width="18" height="15" rx="2.25" />
          <svg:path d="M9.75 4.5v15" />
        }
        <!-- Back, on a form, and the month before. -->
        @case ('previous') {
          <svg:path d="M14.5 5.5 8 12l6.5 6.5" />
        }
        @case ('next') {
          <svg:path d="M9.5 5.5 16 12l-6.5 6.5" />
        }
        @case ('search') {
          <svg:path d="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20 20" />
        }
        @case ('trash') {
          <svg:path d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7" />
        }
        @case ('note') {
          <svg:path d="M6 3.5h8.5L19 8v12.5H6zM14.5 3.5V8H19M9 12.5h7M9 16h5" />
        }
        @case ('eye') {
          <svg:path
            d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z"
          />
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
  // 16 on a computer, 18 on the trash can of a row, 20 on a phone and on the menu, 27 on the button
  // of the tabs.
  readonly size = input<16 | 18 | 20 | 27>(16);
}
