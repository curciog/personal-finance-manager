import { Injectable } from '@angular/core';
import { MatPaginatorIntl } from '@angular/material/paginator';

// The texts of the paginator of the list, which Material writes in English by itself.
@Injectable()
export class TransactionsPaginatorIntl extends MatPaginatorIntl {
  override itemsPerPageLabel = 'Lançamentos por página';
  override nextPageLabel = 'Próxima página';
  override previousPageLabel = 'Página anterior';
  override firstPageLabel = 'Primeira página';
  override lastPageLabel = 'Última página';

  override getRangeLabel = (page: number, pageSize: number, length: number): string => {
    if (length === 0 || pageSize === 0) {
      return `0 de ${length}`;
    }
    const first = page * pageSize;
    // As Material counts it, a page past the last one is shown as a whole page.
    const last = first < length ? Math.min(first + pageSize, length) : first + pageSize;
    return `${first + 1} – ${last} de ${length}`;
  };
}
