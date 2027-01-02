import { Component, computed, inject } from '@angular/core';
import { AuthService } from '../core/auth/auth.service';
import { EntryService } from '../features/transactions/entry.service';
import { TransactionService } from '../features/transactions/transaction.service';

// What "Desfazer" could not write again, which exists only here. A strip of its own, and not a
// notice at the foot: any other notice would take the place of that one, and the data with it.
@Component({
  selector: 'app-unrestored',
  template: `
    @for (entry of failed(); track entry.data) {
      <p role="alert">
        Não deu para desfazer “{{ entry.data.description }}”. {{ entry.reason }}
        <button type="button" [attr.aria-disabled]="entry.sending" (click)="retry(entry.data)">
          Tentar de novo
        </button>
      </p>
    }
  `,
  styles: `
    // Many of them scroll, not to push the page off the screen.
    :host {
      display: block;
      max-height: 30dvh;
      overflow-y: auto;
    }

    p {
      margin: 0;
      padding: 8px 16px;
      border-bottom: 1px solid var(--linha-2);
      background: var(--folha);
      color: var(--erro);
      font-weight: 500;
    }

    button {
      min-height: 44px;
      padding: 0 8px;
      border: 0;
      background: none;
      color: var(--azul);
      font: inherit;
      font-weight: 600;
      cursor: pointer;

      &[aria-disabled='true'] {
        opacity: 0.5;
      }
    }
  `,
})
export class UnrestoredComponent {
  private readonly transactions = inject(TransactionService);
  private readonly entries = inject(EntryService);
  private readonly auth = inject(AuthService);

  readonly failed = computed(() =>
    this.transactions
      .unrestored()
      .filter((entry) => entry.reason && entry.userId === this.auth.user()?.id),
  );

  retry(data: Parameters<EntryService['restore']>[0]): void {
    this.entries.restore(data);
  }
}
