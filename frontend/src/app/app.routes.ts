import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guard';
import { UnreachablePage } from './features/auth/unreachable.page';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Sign in',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'register',
    title: 'Create account',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/register.page').then((m) => m.RegisterPage),
  },
  {
    // Not loaded on demand: it is shown when requests are failing.
    path: 'unreachable',
    title: 'Service unavailable',
    component: UnreachablePage,
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell.layout').then((m) => m.ShellLayout),
    children: [
      {
        path: '',
        title: 'Dashboard',
        loadComponent: () =>
          import('./features/dashboard/dashboard.page').then((m) => m.DashboardPage),
      },
      {
        path: 'accounts',
        title: 'Accounts',
        loadComponent: () =>
          import('./features/accounts/accounts.page').then((m) => m.AccountsPage),
      },
      {
        path: 'accounts/new',
        title: 'New account',
        loadComponent: () =>
          import('./features/accounts/account-form.page').then((m) => m.AccountFormPage),
      },
      {
        path: 'accounts/:id/edit',
        title: 'Edit account',
        loadComponent: () =>
          import('./features/accounts/account-form.page').then((m) => m.AccountFormPage),
      },
      {
        path: 'categories',
        title: 'Categories',
        loadComponent: () =>
          import('./features/categories/categories.page').then((m) => m.CategoriesPage),
      },
      {
        path: 'categories/new',
        title: 'New category',
        loadComponent: () =>
          import('./features/categories/category-form.page').then((m) => m.CategoryFormPage),
      },
      {
        path: 'categories/:id/edit',
        title: 'Edit category',
        loadComponent: () =>
          import('./features/categories/category-form.page').then((m) => m.CategoryFormPage),
      },
      {
        path: 'transactions',
        title: 'Transactions',
        loadComponent: () =>
          import('./features/transactions/transactions.page').then((m) => m.TransactionsPage),
      },
      {
        path: 'transactions/new',
        title: 'New transaction',
        loadComponent: () =>
          import('./features/transactions/transaction-form.page').then(
            (m) => m.TransactionFormPage,
          ),
      },
      {
        path: 'transactions/:id/edit',
        title: 'Edit transaction',
        loadComponent: () =>
          import('./features/transactions/transaction-form.page').then(
            (m) => m.TransactionFormPage,
          ),
      },
      {
        path: 'settings',
        title: 'Settings',
        loadComponent: () =>
          import('./features/settings/settings.page').then((m) => m.SettingsPage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
