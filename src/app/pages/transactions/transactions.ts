import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { hasCategory } from '../../data/budget';
import { BudgetStore } from '../../data/budget-store';
import { TransactionTable } from '../../shared/transaction-table/transaction-table';

function searchable(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('fr-CA');
}

@Component({
  selector: 'app-transactions',
  imports: [FormsModule, TransactionTable],
  templateUrl: './transactions.html',
  styleUrl: './transactions.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Transactions {
  protected readonly store = inject(BudgetStore);
  private readonly budget = this.store.budget;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly params = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  protected readonly reviewFilter = computed(() => {
    const value = this.params().get('statut');
    return this.store.local() && (value === 'review' || value === 'approved') ? value : '';
  });
  protected readonly categoryId = computed(() => {
    const id = this.params().get('categorie') ?? '';
    return Object.hasOwn(this.store.catalog(), id) ? id : '';
  });
  protected readonly accountParam = computed(() => this.params().get('compte') ?? '');
  protected readonly search = signal('');
  protected readonly accounts = computed(() => this.budget().accounts);
  private readonly accountById = computed(
    () => new Map(this.accounts().map((account) => [account.id, account])),
  );
  protected readonly accountId = computed(() =>
    this.accountById().has(this.accountParam()) ? this.accountParam() : '',
  );
  protected readonly isFiltered = computed(() =>
    Boolean(this.categoryId() || this.reviewFilter() || this.accountId() || this.search().trim()),
  );

  protected readonly matchingTransactions = computed(() => {
    const query = searchable(this.search().trim());
    const accountId = this.accountId();
    const categoryId = this.categoryId();

    return this.budget().transactions.filter((transaction) => {
      if (this.reviewFilter() && transaction.approved !== (this.reviewFilter() === 'approved'))
        return false;
      if (accountId && transaction.accountId !== accountId) return false;
      if (categoryId && !hasCategory(transaction, categoryId)) return false;
      if (!query) return true;

      const account = this.accountById().get(transaction.accountId);
      const details = [
        transaction.description,
        transaction.comment,
        ...(transaction.splits ?? [transaction]).map((s) => this.store.catalog()[s.category].label),
        account?.name,
        account?.originalName,
        account?.institution,
        account?.mask,
      ];
      return searchable(details.join(' ')).includes(query);
    });
  });

  protected filter(key: 'compte' | 'statut' | 'categorie', value: string) {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParamsHandling: 'merge',
      queryParams: { [key]: value || null },
      replaceUrl: true,
    });
  }
  protected resetFilters() {
    this.search.set('');
    void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
  }
}
