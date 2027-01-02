import { HttpErrorResponse } from '@angular/common/http';

// What the API can say when it refuses to save, in the words of the app. The API keeps its texts in
// English, which is how they are told apart here.
const API_MESSAGES: Record<string, string> = {
  'Account not found': 'Essa conta não existe mais. Escolha outra.',
  'Category not found': 'Essa categoria não existe mais. Escolha outra.',
  'Transaction not found': 'Esse lançamento foi excluído. Volte para os lançamentos.',
  'Account is inactive': 'Essa conta foi arquivada. Escolha outra.',
  'Category is inactive': 'Essa categoria foi arquivada. Escolha outra.',
  'The data was changed by another request':
    'O lançamento mudou ao mesmo tempo. Recarregue a página e tente de novo.',
};

// What is refused for its account or category, which no second try would change.
export const UNUSABLE: Record<string, 'accountId' | 'categoryId'> = {
  'Account not found': 'accountId',
  'Account is inactive': 'accountId',
  'Category not found': 'categoryId',
  'Category is inactive': 'categoryId',
};

export function saveFailure({ status, error }: HttpErrorResponse): string {
  if (status === 0 || status >= 500) {
    return 'Não foi possível falar com o serviço. Tente de novo daqui a pouco.';
  }
  return (
    API_MESSAGES[error?.detail] ?? 'O lançamento não foi salvo. Confira os dados e tente de novo.'
  );
}
