import { Component, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { QueryParamsHandling, RouterLink, UrlTree } from '@angular/router';
import { IconComponent } from './icon.component';
import { SettingsTabsComponent } from './settings-tabs.component';
import { injectSmallScreen } from './small-screen';

// The name of a page and what goes with it, such as a button to add. On a phone it is the top
// of the first design kit, which stays while the page scrolls.
@Component({
  selector: 'app-page-header',
  imports: [IconComponent, MatButtonModule, RouterLink, SettingsTabsComponent],
  template: `
    <!-- On a phone the tabs come after the top, which opens the screen. -->
    @if (settingsTabs() && !smallScreen()) {
      <app-settings-tabs />
    }
    <header [class.page-header]="!smallScreen()" [class.top]="smallScreen()">
      <!-- A button, to be disabled while a form saves, as its "Cancelar" is. -->
      @if (smallScreen() && back(); as address) {
        <button
          mat-icon-button
          type="button"
          class="back"
          aria-label="Voltar"
          [routerLink]="address"
          [queryParamsHandling]="backParams()"
          [disabled]="backDisabled()"
        >
          <app-icon name="previous" [size]="20" />
        </button>
      }
      <div class="title">
        <h1>{{ heading() }}</h1>
        @if (subtitle()) {
          <p>{{ subtitle() }}</p>
        }
      </div>
      <!-- Right after the title, such as the arrows of a month and its totals. -->
      <ng-content select="[beside-title]" />
      <div class="actions">
        <ng-content />
      </div>
    </header>
    @if (settingsTabs() && smallScreen()) {
      <app-settings-tabs />
    }
  `,
  styles: `
    // No box of its own, or the top could not stay while the page scrolls.
    :host,
    .actions {
      display: contents;
    }

    // Close to the title, as a part of it.
    p {
      margin: 0;
      color: var(--tinta-2);
    }

    .top {
      position: sticky;
      top: 0;
      background: var(--fundo);
      border-bottom: 1px solid var(--linha);
      z-index: 2;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
      box-sizing: border-box;
      min-height: 68px;
      // From one side of the screen to the other: undoes the padding the shell gives the page.
      margin: 0 -16px 16px;
      padding: calc(12px + env(safe-area-inset-top)) 16px 12px;
      --mat-icon-button-icon-color: var(--tinta);

      .title {
        min-width: 0;
      }

      h1 {
        margin: 0;
        font-family: var(--titulo);
        font-size: 22px;
        font-weight: 700;
        line-height: 28px;
        letter-spacing: -0.01em;
      }

      // At the right, also when it does not fit beside the title and goes below it.
      .actions {
        display: flex;
        margin-left: auto;
      }
    }

    // The arrow, narrow in its drawing, comes to the line of the text of the page. Centered, as
    // Material places a drawing of its own size only.
    .back {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      margin-left: -16px;
    }
  `,
})
export class PageHeaderComponent {
  // Not "title", which the browser would show over the whole header.
  readonly heading = input.required<string>();
  // A line below the title.
  readonly subtitle = input('');
  // The list a form goes back to, and what it takes of the address along.
  readonly back = input<string | UrlTree>();
  readonly backParams = input<QueryParamsHandling>('');
  readonly backDisabled = input(false);
  // For the three pages of Ajustes.
  readonly settingsTabs = input(false);

  readonly smallScreen = injectSmallScreen();
}
