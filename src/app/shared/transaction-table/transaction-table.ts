import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { type BudgetAccount, type BudgetTransaction, categories } from '../../data/budget';
import { formatMovement, formatTableDate } from '../../data/budget-format';

@Component({
  selector: 'app-transaction-table',
  templateUrl: './transaction-table.html',
  styleUrl: './transaction-table.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TransactionTable {
  readonly accounts = input.required<readonly BudgetAccount[]>();
  readonly transactions = input.required<readonly BudgetTransaction[]>();
  readonly emptyMessage = input('Aucune transaction pour le moment.');

  protected readonly categories = categories;
  protected readonly formatMovement = formatMovement;
  protected readonly formatDate = formatTableDate;
  protected readonly names = computed(
    () => new Map(this.accounts().map(({ id, name }) => [id, name])),
  );
}
