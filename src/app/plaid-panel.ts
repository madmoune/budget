import { Component, inject } from '@angular/core';
import { BudgetStore } from './data/budget-store';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { formatMoney } from './data/budget-format';

@Component({
  selector: 'app-plaid',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <a
      class="sidebar-tool"
      routerLink="/categories"
      routerLinkActive="active"
      ariaCurrentWhenActive="page"
    >
      <i class="ph ph-tag" aria-hidden="true"></i> Catégories
    </a>
    <a
      class="sidebar-tool"
      routerLink="/institutions"
      routerLinkActive="active"
      ariaCurrentWhenActive="page"
    >
      <i class="ph ph-bank" aria-hidden="true"></i> Institutions
      <span class="tool-count">{{ store.institutions().length }}</span>
    </a>
    <a
      class="sidebar-tool"
      routerLink="/alertes"
      routerLinkActive="active"
      ariaCurrentWhenActive="page"
    >
      <i class="ph ph-bell" aria-hidden="true"></i> Alertes
      <span class="tool-count" [class.attention]="store.warnings().length > 0">{{
        store.alerts().length
      }}</span>
    </a>
    @if (store.institutions().length) {
      <button
        class="sidebar-tool sync"
        type="button"
        aria-label="Synchroniser"
        title="Synchroniser"
        [disabled]="store.busy()"
        (click)="sync()"
      >
        <i class="ph ph-arrows-clockwise" aria-hidden="true"></i><span>Synchroniser</span>
      </button>
    }
    @for (warning of store.warnings(); track warning.rule.id) {
      <div class="warning" role="alert">
        <i class="ph ph-warning" aria-hidden="true"></i>
        <strong>{{ warning.account?.name ?? 'Compte indisponible' }}</strong> ·
        @if (warning.status === 'low' && warning.balance !== null) {
          Il manque {{ money(warning.rule.minimum - warning.balance) }} pour atteindre
          {{ money(warning.rule.minimum) }}. Solde actuel de {{ money(warning.balance) }}.
        } @else {
          Solde à vérifier aujourd’hui. Minimum de {{ money(warning.rule.minimum) }}.
          @if (!store.busy()) {
            Synchronise tes comptes pour vérifier le solde.
          }
        }
      </div>
    }

    <div role="status">{{ store.busy() ? 'Connexion à Plaid…' : store.notice() }}</div>
  `,
  styles: `
    .sidebar-tool.active {
      background: #e8f2ea;
      color: #174e3c;
      font-weight: 740;
    }
    :host {
      display: flex;
      flex-direction: column;
      gap: 5px;
      min-width: 0;
      border-top: 1px solid var(--divider);
      margin-top: 12px;
      padding-top: 16px;
    }
    .warning,
    [role='status']:not(:empty) {
      font-size: 0.8rem;
      line-height: 1.5;
      overflow-wrap: anywhere;
      flex-basis: auto;
    }
    .warning {
      border-radius: 10px;
      padding: 12px;
      background: #fff3d6;
      color: #754000;
    }
    [role='status'] {
      color: var(--muted);
      padding: 6px 11px;
    }
    [role='status']:empty {
      display: none;
    }
    @media (max-width: 900px) {
      :host {
        flex-direction: row;
        flex-wrap: wrap;
        align-items: center;
        flex-basis: 100%;
        margin-top: 3px;
        padding-top: 5px;
      }
      .warning,
      [role='status']:not(:empty) {
        flex-basis: 100%;
      }
    }
    @media (max-width: 520px) {
      :host {
        gap: 2px;
      }
      .sync span {
        display: none;
      }
    }
  `,
})
export class PlaidPanel {
  protected readonly money = formatMoney;
  protected readonly store = inject(BudgetStore);
  protected sync() {
    return this.store.run(() => this.store.request('sync'));
  }
}
