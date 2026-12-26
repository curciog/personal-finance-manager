import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guard';
import { UnreachablePage } from './features/auth/unreachable.page';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/register.page').then((m) => m.RegisterPage),
  },
  {
    // Not loaded on demand: it is shown when requests are failing.
    path: 'unreachable',
    component: UnreachablePage,
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell.layout').then((m) => m.ShellLayout),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/dashboard/dashboard.page').then((m) => m.DashboardPage),
      },
      {
        path: 'accounts',
        loadComponent: () =>
          import('./features/accounts/accounts.page').then((m) => m.AccountsPage),
      },
      {
        path: 'accounts/new',
        loadComponent: () =>
          import('./features/accounts/account-form.page').then((m) => m.AccountFormPage),
      },
      {
        path: 'accounts/:id/edit',
        loadComponent: () =>
          import('./features/accounts/account-form.page').then((m) => m.AccountFormPage),
      },
      {
        path: 'categories',
        loadComponent: () =>
          import('./features/categories/categories.page').then((m) => m.CategoriesPage),
      },
      {
        path: 'categories/new',
        loadComponent: () =>
          import('./features/categories/category-form.page').then((m) => m.CategoryFormPage),
      },
      {
        path: 'categories/:id/edit',
        loadComponent: () =>
          import('./features/categories/category-form.page').then((m) => m.CategoryFormPage),
      },
      {
        path: 'transactions',
        loadComponent: () =>
          import('./features/transactions/transactions.page').then((m) => m.TransactionsPage),
      },
      {
        path: 'transactions/new',
        loadComponent: () =>
          import('./features/transactions/transaction-form.page').then(
            (m) => m.TransactionFormPage,
          ),
      },
      {
        path: 'transactions/:id/edit',
        loadComponent: () =>
          import('./features/transactions/transaction-form.page').then(
            (m) => m.TransactionFormPage,
          ),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
