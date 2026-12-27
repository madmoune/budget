import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { accountTypes, hasCategory } from '../../data/budget';
import { formatBalance, formatFullDate, formatMoney } from '../../data/budget-format';
import { BudgetStore } from '../../data/budget-store';
import { calculateCashFlow, monthlyOptions, offsetMonth } from '../../data/cash-flow';
import { TransactionTable } from '../../shared/transaction-table/transaction-table';

@Component({
  selector: 'app-overview',
  imports: [RouterLink, TransactionTable],
  templateUrl: './overview.html',
  styleUrls: ['./overview.css', './account-list.css', './month.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Overview {
  private readonly store = inject(BudgetStore);
  protected readonly budget = this.store.budget;
  protected readonly categories = this.store.catalog;
  protected readonly reviewCount = computed(
    () => this.flow().transactions.filter((t) => !t.approved).length,
  );
  protected readonly current = computed(() => this.store.currentMonth());
  private readonly selection = signal<string | null>(null);
  protected readonly month = computed(() => this.selection() ?? this.current());
  protected readonly months = computed(() =>
    monthlyOptions(this.current(), this.budget().transactions.at(-1)?.date.slice(0, 7)),
  );
  protected readonly filter = linkedSignal({
    source: () => ({
      month: this.month(),
      categories: this.flow().breakdown.map((row) => row.category),
    }),
    computation: (source, previous): string => {
      const key = previous?.value as string | undefined;
      if (!key || previous?.source.month !== source.month) return 'all';
      return ['in', 'out', ...source.categories].includes(key) ? key : 'all';
    },
  });
  protected readonly limit = linkedSignal({
    source: () => [this.month(), this.filter()],
    computation: () => 15,
  });
  protected readonly filtered = computed(() => {
    const { transactions, counted } = this.flow();
    const key = this.filter();
    if (key === 'all') return transactions;
    return counted.filter((t) =>
      key === 'in'
        ? t.amountMinor > 0
        : t.amountMinor < 0 && (key === 'out' || hasCategory(t, key)),
    );
  });
  protected readonly label = (month: string) =>
    new Date(month + '-01T00:00:00Z').toLocaleDateString('fr-CA', {
      year: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    });
  protected selectMonth(value: string) {
    this.selection.set(value === this.current() ? null : value);
  }
  protected move(step: number) {
    this.selectMonth(offsetMonth(this.month(), step));
  }
  protected selectCategory(category: string, table: HTMLElement) {
    this.filter.set(this.filter() === category ? 'all' : category);
    table.focus();
  }
  protected readonly balance = computed(() =>
    this.budget().accounts.reduce(
      (sum, account) => (account.currency === 'CAD' ? sum + (account.balanceMinor ?? 0) : sum),
      0,
    ),
  );
  protected readonly flow = computed(() => {
    const flow = calculateCashFlow(this.budget().transactions, this.month());
    flow.breakdown.sort((a, b) => this.store.compareCategories(a.category, b.category));
    return flow;
  });
  protected readonly expensesByAmount = computed(() =>
    [...this.flow().breakdown].sort((a, b) => b.amount - a.amount),
  );
  protected readonly cards = computed(() =>
    this.budget()
      .accounts.filter((account) => account.type === 'credit')
      .map((account) => {
        const { balanceMinor, limitMinor } = account;
        const due = balanceMinor === null ? null : Math.max(0, -balanceMinor);
        const usage =
          due !== null && limitMinor !== null && limitMinor > 0 ? (due * 100) / limitMinor : null;
        return {
          account,
          due: formatBalance({ ...account, balanceMinor: due }),
          limit: formatBalance({ ...account, balanceMinor: limitMinor }),
          credit: balanceMinor !== null && balanceMinor > 0 ? formatBalance(account) : null,
          usage,
          overLimit: due !== null && limitMinor !== null && due > limitMinor,
        };
      }),
  );

  protected readonly accountTypes = accountTypes;
  protected readonly money = formatMoney;
  protected readonly formatBalance = formatBalance;
  protected readonly fullDate = formatFullDate;
}
