import { Component, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
import { RouterOutlet } from '@angular/router';
import { injectSignOut } from '../core/auth/sign-out';
import { injectDrawerScreen, injectSmallScreen } from '../shared/small-screen';
import { SidebarComponent } from './sidebar.component';
import { TabsComponent } from './tabs.component';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    MatButtonModule,
    IconComponent,
    MatSidenavModule,
    SidebarComponent,
    TabsComponent,
  ],
  // Every field of the pages inside with an outline; the rest of its look is in styles.scss. Here,
  // and not in app.config.ts, which would have the fields loaded before the sign-in screen.
  providers: [{ provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline' } }],
  templateUrl: './shell.layout.html',
  styleUrl: './shell.layout.scss',
})
export class ShellLayout {
  private readonly drawer = viewChild(MatSidenav);

  readonly logout = injectSignOut();
  readonly isMobile = injectSmallScreen();
  // The menu lies over the page, on a phone too, instead of staying beside it.
  readonly isDrawer = injectDrawerScreen();

  openDrawer(): void {
    void this.drawer()?.open();
  }
}
