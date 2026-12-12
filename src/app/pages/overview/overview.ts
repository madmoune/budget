import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { accountTypes } from '../../data/budget';
import {
  formatAxisMoney,
  formatFullDate,
  formatMoney,
  formatShortDate,
} from '../../data/budget-format';
import { BudgetStore } from '../../data/budget-store';
import { calculateCashFlow, type Period } from '../../data/cash-flow';
import { TransactionTable } from '../../shared/transaction-table/transaction-table';

@Component({
  selector: 'app-overview',
  imports: [RouterLink, TransactionTable],
  templateUrl: './overview.html',
  styleUrl: './overview.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Overview {
  protected readonly budget = inject(BudgetStore).budget;
  protected readonly period = signal<Period>(30);
  protected readonly balance = computed(() =>
    this.budget().accounts.reduce((sum, account) => sum + account.balanceMinor, 0),
  );
  protected readonly flow = computed(() => calculateCashFlow(this.budget(), this.period()));
  protected readonly flowDescription = computed(() =>
    this.flow()
      .buckets.map((bucket) => this.describeBucket(bucket))
      .join('. '),
  );
  protected readonly recentTransactions = computed(() => this.budget().transactions.slice(0, 5));

  protected readonly accountTypes = accountTypes;
  protected readonly money = formatMoney;
  protected readonly axisMoney = formatAxisMoney;
  protected readonly shortDate = formatShortDate;
  protected readonly fullDate = formatFullDate;

  protected setPeriod(value: string): void {
    this.period.set(value === '90' ? 90 : 30);
  }

  protected describeBucket(bucket: {
    start: string;
    end: string;
    incoming: number;
    outgoing: number;
  }): string {
    return `Du ${formatShortDate(bucket.start)} au ${formatShortDate(bucket.end)}, ${formatMoney(bucket.incoming)} en entrées et ${formatMoney(bucket.outgoing)} en sorties`;
  }
}
