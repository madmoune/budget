import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { categories } from '../../data/budget';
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
  private readonly budget = inject(BudgetStore).budget;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly accountParam = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('compte') ?? '')),
    {
      initialValue: this.route.snapshot.queryParamMap.get('compte') ?? '',
    },
  );

  protected readonly search = signal('');
  protected readonly accounts = computed(() => this.budget().accounts);
  private readonly accountById = computed(
    () => new Map(this.accounts().map((account) => [account.id, account])),
  );
  protected readonly accountId = computed(() =>
    this.accountById().has(this.accountParam()) ? this.accountParam() : '',
  );
  protected readonly isFiltered = computed(() => Boolean(this.accountId() || this.search().trim()));

  protected readonly matchingTransactions = computed(() => {
    const query = searchable(this.search().trim());
    const accountId = this.accountId();

    return this.budget().transactions.filter((transaction) => {
      if (accountId && transaction.accountId !== accountId) return false;
      if (!query) return true;

      const account = this.accountById().get(transaction.accountId);
      const details = [
        transaction.description,
        categories[transaction.category].label,
        account?.name,
        account?.institution,
        account?.mask,
      ];
      return searchable(details.join(' ')).includes(query);
    });
  });

  protected selectAccount(id: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { compte: id || null },
      replaceUrl: true,
    });
  }

  protected resetFilters(): void {
    this.search.set('');
    this.selectAccount('');
  }
}
