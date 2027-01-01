import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guard';
import { phraseGuard } from './features/transactions/phrase.guard';
import { UnreachablePage } from './features/auth/unreachable.page';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Entrar',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'register',
    title: 'Criar conta',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/register.page').then((m) => m.RegisterPage),
  },
  {
    // Not loaded on demand: it is shown when requests are failing.
    path: 'unreachable',
    title: 'Serviço fora do ar',
    component: UnreachablePage,
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell.layout').then((m) => m.ShellLayout),
    children: [
      {
        path: '',
        title: 'Resumo',
        loadComponent: () =>
          import('./features/dashboard/dashboard.page').then((m) => m.DashboardPage),
      },
      {
        path: 'accounts',
        title: 'Contas',
        loadComponent: () =>
          import('./features/accounts/accounts.page').then((m) => m.AccountsPage),
      },
      {
        path: 'accounts/new',
        title: 'Nova conta',
        loadComponent: () =>
          import('./features/accounts/account-form.page').then((m) => m.AccountFormPage),
      },
      {
        path: 'accounts/:id/edit',
        title: 'Editar conta',
        loadComponent: () =>
          import('./features/accounts/account-form.page').then((m) => m.AccountFormPage),
      },
      {
        path: 'categories',
        title: 'Categorias',
        loadComponent: () =>
          import('./features/categories/categories.page').then((m) => m.CategoriesPage),
      },
      {
        path: 'categories/new',
        title: 'Nova categoria',
        loadComponent: () =>
          import('./features/categories/category-form.page').then((m) => m.CategoryFormPage),
      },
      {
        path: 'categories/:id/edit',
        title: 'Editar categoria',
        loadComponent: () =>
          import('./features/categories/category-form.page').then((m) => m.CategoryFormPage),
      },
      {
        path: 'transactions',
        title: 'Lançamentos',
        loadComponent: () =>
          import('./features/transactions/transactions.page').then((m) => m.TransactionsPage),
      },
      {
        path: 'transactions/new',
        title: 'Novo lançamento',
        canActivate: [phraseGuard],
        loadComponent: () =>
          import('./features/transactions/transaction-form.page').then(
            (m) => m.TransactionFormPage,
          ),
      },
      {
        path: 'transactions/:id/edit',
        title: 'Editar lançamento',
        loadComponent: () =>
          import('./features/transactions/transaction-form.page').then(
            (m) => m.TransactionFormPage,
          ),
      },
      {
        path: 'settings',
        title: 'Ajustes',
        loadComponent: () =>
          import('./features/settings/settings.page').then((m) => m.SettingsPage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
