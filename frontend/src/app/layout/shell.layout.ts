import { Component, inject, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatToolbarModule } from '@angular/material/toolbar';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { SIGNED_OUT } from '../core/auth/return-url';
import { injectDrawerScreen, injectSmallScreen } from '../shared/small-screen';
import { SidebarComponent } from './sidebar.component';
import { TabsComponent } from './tabs.component';

@Component({
  selector: 'app-shell',
  imports: [
    RouterLink,
    RouterOutlet,
    MatButtonModule,
    MatIconModule,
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
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly drawer = viewChild(MatSidenav);

  readonly isMobile = injectSmallScreen();
  // The menu lies over the page, on a phone too, instead of staying beside it.
  readonly isDrawer = injectDrawerScreen();

  openDrawer(): void {
    void this.drawer()?.open();
  }

  logout(): void {
    this.auth.logout().subscribe({
      next: () => this.router.navigate(['/login'], { info: SIGNED_OUT }),
      error: () =>
        this.snackBar.open('Você continua conectado: não deu para sair. Tente de novo.', 'Fechar', {
          duration: 5000,
        }),
    });
  }
}
