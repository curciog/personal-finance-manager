import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-home-page',
  imports: [MatButtonModule],
  template: `
    <main style="padding: 24px">
      <h1>Hello, {{ auth.user()?.name }}</h1>
      <button mat-stroked-button type="button" (click)="logout()">Sign out</button>
    </main>
  `,
})
export class HomePage {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  logout(): void {
    this.auth.logout().subscribe(() => this.router.navigate(['/login']));
  }
}