import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'Vue d’ensemble · Budget',
    pathMatch: 'full',
    loadComponent: () => import('./pages/overview/overview').then((page) => page.Overview),
  },
  {
    path: 'comptes',
    title: 'Comptes et cartes · Budget',
    loadComponent: () => import('./pages/accounts/accounts').then((page) => page.Accounts),
  },
  {
    path: 'transactions',
    title: 'Transactions · Budget',
    loadComponent: () =>
      import('./pages/transactions/transactions').then((page) => page.Transactions),
  },
  { path: '**', redirectTo: '' },
];
