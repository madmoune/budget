import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { type BudgetAccount, accountTypes } from '../../data/budget';
import { formatFullDate, formatMoney } from '../../data/budget-format';
import { BudgetStore } from '../../data/budget-store';

@Component({
  selector: 'app-accounts',
  imports: [RouterLink],
  templateUrl: './accounts.html',
  styleUrl: './accounts.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Accounts {
  protected readonly budget = inject(BudgetStore).budget;
  protected readonly types = accountTypes;
  protected readonly date = formatFullDate;
  protected readonly money = formatMoney;

  protected balanceLabel(account: BudgetAccount): string {
    if (account.type !== 'credit') return 'Solde courant';
    return account.balanceMinor > 0 ? 'Solde créditeur' : 'Solde dû';
  }

  protected displayBalance(account: BudgetAccount): number {
    return account.type === 'credit' ? Math.abs(account.balanceMinor) : account.balanceMinor;
  }
}
