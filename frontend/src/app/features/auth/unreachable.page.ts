import { Component, inject, signal } from '@angular/core';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, Router } from '@angular/router';
import { appUrl } from '../../core/auth/return-url';
import { LoadFailureComponent } from '../../shared/load-failure.component';

// Shown by the guard when the session cannot be checked because the service is failing.
@Component({
  selector: 'app-unreachable-page',
  imports: [MatProgressSpinnerModule, LoadFailureComponent],
  templateUrl: './unreachable.page.html',
  styleUrl: './unreachable.page.scss',
})
export class UnreachablePage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly retrying = signal(false);

  async retry(): Promise<void> {
    this.retrying.set(true);
    // Read now, because the router reuses the page when only the address to return to changes.
    const returnUrl = appUrl(this.route.snapshot.queryParamMap.get('returnUrl'));
    // If it fails again the guard comes back here, and the button has to work once more.
    await this.router.navigateByUrl(returnUrl).catch(() => false);
    this.retrying.set(false);
  }
}
