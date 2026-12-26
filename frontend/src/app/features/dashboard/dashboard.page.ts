import { CurrencyPipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Subscription } from 'rxjs';
import { Dashboard, DashboardService } from './dashboard.service';

@Component({
  selector: 'app-dashboard-page',
  imports: [CurrencyPipe, MatButtonModule, MatCardModule, MatProgressSpinnerModule],
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
})
export class DashboardPage {
  private readonly dashboardService = inject(DashboardService);
  private request?: Subscription;

  readonly status = signal<'loading' | 'error' | 'ready'>('loading');
  readonly dashboard = signal<Dashboard | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
    this.load();
  }

  load(): void {
    this.status.set('loading');
    this.request = this.dashboardService.get().subscribe({
      next: (dashboard) => {
        this.dashboard.set(dashboard);
        this.status.set('ready');
      },
      error: () => this.status.set('error'),
    });
  }
}
