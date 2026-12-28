import { Component, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { QueryParamsHandling, RouterLink, UrlTree } from '@angular/router';
import { IconComponent } from './icon.component';
import { SettingsTabsComponent } from './settings-tabs.component';
import { injectSmallScreen } from './small-screen';

// The name of a page and what goes with it, such as a button to add. On a phone it is the pink top
// of the Lápis kit, which stays while the page scrolls.
@Component({
  selector: 'app-page-header',
  imports: [IconComponent, MatButtonModule, RouterLink, SettingsTabsComponent],
  template: `
    <!-- On a phone the tabs come after the top, which opens the screen. -->
    @if (settingsTabs() && !smallScreen()) {
      <app-settings-tabs />
    }
    <!-- On a wider screen the title of a form, which has where to go back to, keeps its margins. -->
    <header
      [class.page-header]="!smallScreen() && !back()"
      [class.top]="smallScreen()"
      [class.capa]="smallScreen()"
    >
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
          <app-icon name="back" [size]="20" />
        </button>
      }
      <h1>{{ heading() }}</h1>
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

    .top {
      position: sticky;
      top: 0;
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

      h1 {
        margin: 0;
        min-width: 0;
        font-family: var(--fonte-titulo);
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

    // The arrow, and not the room around it, is in line with the text of the page.
    .back {
      margin-left: -12px;
    }
  `,
})
export class PageHeaderComponent {
  // Not "title", which the browser would show over the whole header.
  readonly heading = input.required<string>();
  // The list a form goes back to, and what it takes of the address along.
  readonly back = input<string | UrlTree>();
  readonly backParams = input<QueryParamsHandling>('');
  readonly backDisabled = input(false);
  // For the three pages of Ajustes.
  readonly settingsTabs = input(false);

  readonly smallScreen = injectSmallScreen();
}
