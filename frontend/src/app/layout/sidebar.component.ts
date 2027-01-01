import { Component, computed, inject, Injector, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { chooseTheme } from '../core/theme';
import { openPhraseDialog } from '../features/transactions/phrase.dialog';
import { BrandComponent } from '../shared/brand.component';
import { IconComponent } from '../shared/icon.component';
import { InitialComponent } from '../shared/initial.component';
import { injectInSettings } from '../shared/settings-pages';
import { injectDarkTheme } from '../shared/theme-color';

// The menu of a computer, with "Anotar" always at hand.
@Component({
  selector: 'app-sidebar',
  imports: [
    MatButtonModule,
    RouterLink,
    RouterLinkActive,
    BrandComponent,
    IconComponent,
    InitialComponent,
  ],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss',
  host: {
    '(click)': 'onClick($event)',
  },
})
export class SidebarComponent {
  private readonly user = inject(AuthService).user;
  private readonly injector = inject(Injector);

  readonly inSettings = injectInSettings();
  readonly dark = injectDarkTheme();

  // A link was clicked, so a drawer can be put away.
  readonly itemChosen = output<void>();

  readonly name = computed(() => this.user()?.name.trim() ?? '');

  // The buttons are not links, and the menu stays: to show the new theme, or to get the focus back
  // from the window of "Anotar".
  onClick(event: Event): void {
    if ((event.target as Element).closest('a')) {
      this.itemChosen.emit();
    }
  }

  write(): void {
    openPhraseDialog(this.injector);
  }

  // Forces the other one, even if the one on the screen is that of the system.
  toggleTheme(): void {
    chooseTheme(this.dark() ? 'claro' : 'escuro');
  }
}
