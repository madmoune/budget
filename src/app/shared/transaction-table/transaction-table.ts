import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { type BudgetAccount, type BudgetTransaction } from '../../data/budget';
import { BudgetStore } from '../../data/budget-store';
import { TransactionComment } from './transaction-comment';
import { BudgetShare } from './budget-share';
import { formatMoney, formatMovement, formatTableDate } from '../../data/budget-format';

@Component({
  selector: 'app-transaction-table',
  imports: [TransactionComment, BudgetShare],
  templateUrl: './transaction-table.html',
  styleUrl: './transaction-table.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TransactionTable {
  readonly accounts = input.required<readonly BudgetAccount[]>();
  readonly transactions = input.required<readonly BudgetTransaction[]>();
  readonly emptyMessage = input('Aucune transaction pour le moment.');

  protected readonly store = inject(BudgetStore);
  protected readonly draft = signal<Record<string, string | undefined>>({});
  protected choose(id: string, category: string | undefined) {
    this.draft.update((values) => ({ ...values, [id]: category }));
  }
  protected review(id: string, category: string) {
    void this.store.run(async () => {
      await this.store.request('review', { id, category });
      this.draft.update((values) => {
        const next = { ...values };
        delete next[id];
        return next;
      });
    });
  }
  protected readonly money = formatMoney;
  protected readonly formatMovement = formatMovement;
  protected readonly formatDate = formatTableDate;
  protected readonly names = computed(
    () => new Map(this.accounts().map(({ id, name }) => [id, name])),
  );
}
