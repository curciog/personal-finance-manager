import { Component, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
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
