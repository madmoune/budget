import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { type BudgetAccount, accountTypes } from '../../data/budget';
import { formatFullDate, formatBalance } from '../../data/budget-format';
import { BudgetStore } from '../../data/budget-store';

@Component({
  selector: 'app-accounts',
  imports: [RouterLink],
  templateUrl: './accounts.html',
  styleUrl: './accounts.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Accounts {
  protected readonly store = inject(BudgetStore);
  protected readonly budget = this.store.budget;
  protected readonly local = computed(() => {
    const state = this.store.state();
    return state.kind === 'ready' && state.mode === 'local';
  });

  protected rename(id: string, name: string | null, dialog: HTMLDialogElement): void {
    void this.store.run(async () => {
      await this.store.request('rename', { id, name });
      dialog.close();
    });
  }
  protected readonly types = accountTypes;
  protected readonly date = formatFullDate;
  protected visibility(id: string, hidden: boolean): void {
    void this.store.run(() => this.store.request('visibility', { id, hidden }));
  }

  protected balanceLabel(account: BudgetAccount): string {
    if (!['credit', 'line', 'loan'].includes(account.type) || account.balanceMinor === null)
      return 'Solde courant';
    return account.balanceMinor > 0 ? 'Solde créditeur' : 'Solde dû';
  }

  protected displayBalance(account: BudgetAccount): string {
    return formatBalance(account, ['credit', 'line', 'loan'].includes(account.type));
  }
  protected displayLimit(account: BudgetAccount): string {
    return formatBalance({ ...account, balanceMinor: account.limitMinor });
  }
}
