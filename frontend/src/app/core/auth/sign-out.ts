import { inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { TransactionService } from '../../features/transactions/transaction.service';
import { AuthService } from './auth.service';
import { SIGNED_OUT } from './return-url';

// What "Sair" does, wherever it is: signs out and shows the login, or says that it could not.
export function injectSignOut(): () => void {
  const auth = inject(AuthService);
  const router = inject(Router);
  const snackBar = inject(MatSnackBar);
  const transactions = inject(TransactionService);
  return () => {
    auth.logout().subscribe({
      next: () => {
        transactions.draft.set(null);
        transactions.corrections.set(new Map());
        void router.navigate(['/login'], { info: SIGNED_OUT });
      },
      error: () =>
        snackBar.open('Você continua conectado: não deu para sair. Tente de novo.', 'Fechar', {
          duration: 5000,
        }),
    });
  };
}
