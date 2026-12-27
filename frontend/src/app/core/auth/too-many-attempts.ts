import { HttpErrorResponse } from '@angular/common/http';

// For a 429, whose Retry-After header says how many seconds to wait.
export function tooManyAttemptsMessage(error: HttpErrorResponse): string {
  const seconds = Number(error.headers.get('Retry-After'));
  if (!(seconds > 0)) {
    return 'Muitas tentativas. Tente de novo mais tarde.';
  }
  // Rounded up: who waits as long as told must not be refused again.
  const minutes = Math.ceil(seconds / 60);
  return `Muitas tentativas. Tente de novo em ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}.`;
}
