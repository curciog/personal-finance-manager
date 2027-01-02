import { HttpErrorResponse } from '@angular/common/http';
import { saveFailure } from './save-failure';

describe('saveFailure', () => {
  const unreachable = 'Não foi possível falar com o serviço. Tente de novo daqui a pouco.';
  const refused = 'O lançamento não foi salvo. Confira os dados e tente de novo.';

  it.each([
    [409, 'Account is inactive', 'Essa conta foi arquivada. Escolha outra.'],
    [409, 'Category is inactive', 'Essa categoria foi arquivada. Escolha outra.'],
    [
      409,
      'The data was changed by another request',
      'O lançamento mudou ao mesmo tempo. Recarregue a página e tente de novo.',
    ],
    [409, 'The request conflicts with existing data', refused],
    [409, undefined, refused],
    [400, 'Bad request', refused],
    [404, 'Account not found', 'Essa conta não existe mais. Escolha outra.'],
    [404, 'Category not found', 'Essa categoria não existe mais. Escolha outra.'],
    [404, 'Transaction not found', 'Esse lançamento foi excluído. Volte para os lançamentos.'],
    [500, 'Server error', unreachable],
    [0, undefined, unreachable],
  ])('explains a %s "%s"', (status, detail, message) => {
    expect(saveFailure(new HttpErrorResponse({ status, error: { detail } }))).toBe(message);
  });
});
