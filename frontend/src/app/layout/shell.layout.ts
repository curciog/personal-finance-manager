import { Component, inject, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { injectSignOut } from '../core/auth/sign-out';
import { injectDrawerScreen, injectSmallScreen } from '../shared/small-screen';
import { SidebarComponent } from './sidebar.component';
import { TabsComponent } from './tabs.component';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-shell',
  imports: [
    RouterLink,
    RouterOutlet,
    MatButtonModule,
    IconComponent,
    MatSidenavModule,
    MatToolbarModule,
    SidebarComponent,
    TabsComponent,
  ],
  templateUrl: './shell.layout.html',
  styleUrl: './shell.layout.scss',
})
export class ShellLayout {
  readonly auth = inject(AuthService);
  private readonly drawer = viewChild(MatSidenav);

  readonly logout = injectSignOut();
  readonly isMobile = injectSmallScreen();
  // The menu lies over the page, on a phone too, instead of staying beside it.
  readonly isDrawer = injectDrawerScreen();

  openDrawer(): void {
    void this.drawer()?.open();
  }
}
