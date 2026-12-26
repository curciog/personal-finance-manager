import { formatDate } from '@angular/common';

// The local day, like 2026-12-24. toISOString() gives the UTC one, which at night in Brazil is
// already tomorrow.
export function today(): string {
  return formatDate(new Date(), 'yyyy-MM-dd', 'en-US');
}
