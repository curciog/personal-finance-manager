import { inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { SIGNED_OUT } from './return-url';

// What "Sair" does, wherever it is: signs out and shows the login, or says that it could not.
export function injectSignOut(): () => void {
  const auth = inject(AuthService);
  const router = inject(Router);
  const snackBar = inject(MatSnackBar);
  return () => {
    auth.logout().subscribe({
      next: () => router.navigate(['/login'], { info: SIGNED_OUT }),
      error: () =>
        snackBar.open('Você continua conectado: não deu para sair. Tente de novo.', 'Fechar', {
          duration: 5000,
        }),
    });
  };
}
