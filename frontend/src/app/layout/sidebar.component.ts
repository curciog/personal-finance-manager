import { Component, computed, inject, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { chooseTheme } from '../core/theme';
import { BrandComponent } from '../shared/brand.component';
import { IconComponent } from '../shared/icon.component';
import { injectInSettings } from '../shared/settings-pages';
import { injectDarkTheme } from '../shared/theme-color';

// The menu of a computer, with "Anotar" always at hand.
@Component({
  selector: 'app-sidebar',
  imports: [MatButtonModule, RouterLink, RouterLinkActive, BrandComponent, IconComponent],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss',
  host: {
    '(click)': 'onClick($event)',
  },
})
export class SidebarComponent {
  private readonly user = inject(AuthService).user;

  readonly inSettings = injectInSettings();
  readonly dark = injectDarkTheme();

  // A link was clicked, so a drawer can be put away.
  readonly itemChosen = output<void>();

  readonly name = computed(() => this.user()?.name.trim() ?? '');
  // By code point, so that a name that begins with an emoji does not show half of it.
  readonly initial = computed(() => [...this.name()][0]?.toUpperCase());

  // The button of the theme is not a link: the menu stays, to show what changed.
  onClick(event: Event): void {
    if ((event.target as Element).closest('a')) {
      this.itemChosen.emit();
    }
  }

  // Forces the other one, even if the one on the screen is that of the system.
  toggleTheme(): void {
    chooseTheme(this.dark() ? 'claro' : 'escuro');
  }
}
