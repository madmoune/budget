import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BudgetStore } from './data/budget-store';
import { type BalanceAlert, parseMinimum } from './data/alerts';
import { formatMoney } from './data/budget-format';

@Component({
  selector: 'app-alert-settings',
  imports: [FormsModule],
  templateUrl: './alert-settings.html',
  styleUrl: './alert-settings.css',
})
export class AlertSettings {
  protected readonly store = inject(BudgetStore);
  protected readonly accounts = computed(() =>
    this.store.budget().accounts.filter((a) => a.currency === 'CAD'),
  );
  protected readonly money = formatMoney;
  protected readonly error = signal('');
  protected id?: string;
  protected accountId = this.accounts()[0]?.id ?? '';
  protected readonly deleting = signal('');
  protected readonly message = signal('');
  protected amount = '';
  protected day = 1;
  protected name(id: string) {
    return (
      this.store.budget().accounts.find((a) => a.id === id)?.name ??
      this.store.hiddenAccounts().find((a) => a.id === id)?.name ??
      'Compte indisponible'
    );
  }
  protected edit(rule?: BalanceAlert) {
    this.error.set('');
    this.message.set('');
    this.deleting.set('');
    this.id = rule?.id;
    this.accountId = rule?.accountId ?? this.accounts()[0]?.id ?? '';
    this.amount = rule ? (rule.minimum / 100).toFixed(2).replace('.', ',') : '';
    this.day = rule?.day ?? 1;
  }
  protected save() {
    const minimum = parseMinimum(this.amount);
    if (!minimum) return this.error.set('Entre un montant positif avec au plus deux décimales.');
    if (!Number.isInteger(this.day) || this.day < 1 || this.day > 31)
      return this.error.set('Choisis un jour de 1 à 31.');
    if (!this.accounts().some((a) => a.id === this.accountId))
      return this.error.set('Choisis un compte visible en CAD.');
    if (
      this.store
        .alerts()
        .some((r) => r.id !== this.id && r.accountId === this.accountId && r.day === this.day)
    )
      return this.error.set('Une alerte existe déjà pour ce compte ce jour-là. Utilise Modifier.');
    this.update({ id: this.id, accountId: this.accountId, day: this.day, minimum });
  }
  protected remove(rule: BalanceAlert) {
    this.update({ id: rule.id, remove: true });
  }
  private update(body: object) {
    this.error.set('');
    void this.store.run(async () => {
      await this.store.request('alert', body);
      this.edit();
      this.message.set('remove' in body ? 'Alerte supprimée.' : 'Alerte enregistrée.');
    });
  }
}
