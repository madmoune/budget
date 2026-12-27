import { Routes } from '@angular/router';
import { inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { filter, map, take } from 'rxjs';
import { BudgetStore } from './data/budget-store';

const localOnly = () =>
  toObservable(inject(BudgetStore).state).pipe(
    filter((state) => state.kind !== 'loading'),
    take(1),
    map((state) => state.kind === 'ready' && state.mode === 'local'),
  );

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
  {
    path: 'categories',
    title: 'Catégories · Budget',
    canMatch: [localOnly],
    loadComponent: () => import('./category-settings').then((page) => page.CategorySettings),
  },
  {
    path: 'alertes',
    title: 'Alertes de solde · Budget',
    canMatch: [localOnly],
    loadComponent: () => import('./alert-settings').then((page) => page.AlertSettings),
  },
  {
    path: 'institutions',
    title: 'Institutions financières · Budget',
    canMatch: [localOnly],
    loadComponent: () => import('./institutions').then((page) => page.Institutions),
  },
  { path: '**', redirectTo: '' },
];
