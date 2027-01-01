import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { SETTINGS_PAGES } from './settings-pages';

// Goes from one page of Ajustes to another. Links, and not tabs of ARIA, as each has its address.
@Component({
  selector: 'app-settings-tabs',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav aria-label="Ajustes">
      @for (page of pages; track page.path) {
        <a [routerLink]="page.path" routerLinkActive ariaCurrentWhenActive="page">
          {{ page.label }}
        </a>
      }
    </nav>
  `,
  // The .parte of the first design kit.
  styles: `
    :host {
      display: block;
      margin-bottom: var(--app-section-gap);
    }

    nav {
      display: flex;
      gap: 24px;
      border-bottom: 1px solid var(--linha);
    }

    a {
      display: flex;
      align-items: center;
      min-height: 36px;
      // Over the line of the nav, so that the mark takes its place.
      margin-bottom: -1px;
      border-bottom: 2px solid transparent;
      color: var(--tinta-2);
      font-weight: 500;
      text-decoration: none;

      &:hover {
        color: var(--tinta);
      }

      &[aria-current] {
        border-bottom-color: var(--azul);
        color: var(--tinta);
        font-weight: 600;
      }

      &:focus-visible {
        outline: 2px solid var(--azul);
        outline-offset: -2px;
      }
    }

    // Room for a finger on a phone.
    @media (max-width: 768px) {
      a {
        min-height: 44px;
      }
    }
  `,
})
export class SettingsTabsComponent {
  readonly pages = SETTINGS_PAGES;
}
