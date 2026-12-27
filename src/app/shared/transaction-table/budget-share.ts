import {
  ChangeDetectionStrategy,
  Component,
  ChangeDetectorRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import type { BudgetTransaction } from '../../data/budget';
import { formatMoney, parseBudgetShare, shareInput } from '../../data/budget-format';
import { BudgetStore } from '../../data/budget-store';

@Component({
  selector: 'app-budget-share',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dialog
      aria-label="Ajuster le budget"
      (cancel)="store.busy() && $event.preventDefault()"
    >
      <form (submit)="$event.preventDefault(); save()">
        <h2>Ajuster le budget</h2>
        <p>{{ transaction()?.description }} · {{ money(total()) }}</p>
        <label
          >Montant à budgéter ($)
          <input
            #field
            class="field"
            inputmode="decimal"
            autofocus
            [value]="draft()"
            (input)="draft.set(field.value)"
            [attr.aria-invalid]="amount() === null"
            [disabled]="store.busy()"
          />
        </label>
        <div>
          @for (parts of [2, 3, 1]; track parts) {
            <button class="button" type="button" [disabled]="store.busy()" (click)="split(parts)">
              {{ parts === 1 ? 'Total' : 'Diviser par ' + parts }}
            </button>
          }
        </div>
        <p aria-live="polite">
          @if (amount(); as share) {
            Hors budget · {{ money(total() - share) }}
          } @else if (amount() === 0) {
            Toute la dépense sera exclue du budget.
          } @else {
            <span>Entre un montant de 0 à {{ money(total()) }} avec au plus deux décimales.</span>
          }
        </p>
        @if (error()) {
          <span role="alert">{{ error() }}</span>
        }
        <footer>
          <button type="button" class="button" [disabled]="store.busy()" (click)="dialog.close()">
            Annuler
          </button>
          <button
            type="submit"
            class="button button-primary"
            [disabled]="store.busy() || amount() === null"
          >
            Enregistrer
          </button>
        </footer>
      </form>
    </dialog>
  `,
  styles: `
    dialog {
      width: min(92vw, 25rem);
      border: 0;
      border-radius: var(--radius);
      color: var(--ink);
      padding: 22px;
    }
    dialog::backdrop {
      background: rgb(16 39 30 / 40%);
    }
    form {
      display: grid;
      gap: 12px;
      font-size: 0.9rem;
      overflow-wrap: anywhere;
    }
    h2 {
      font-size: 1.25rem;
    }
    p {
      color: var(--muted);
    }
    label {
      font-weight: 650;
      margin-top: 6px;
    }
    input {
      width: 100%;
      display: block;
      margin-top: 6px;
      font-size: 1.1rem;
    }
    div,
    footer {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    div button {
      flex: auto;
      background: var(--mint);
      color: var(--green);
      padding-inline: 8px;
    }
    span {
      color: #96342b;
    }
    footer {
      justify-content: flex-end;
      margin-top: 8px;
    }
  `,
})
export class BudgetShare {
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  protected readonly store = inject(BudgetStore);
  protected readonly transaction = signal<BudgetTransaction | null>(null);
  protected readonly draft = signal('');
  protected readonly total = computed(() => -(this.transaction()?.amountMinor ?? 0));
  protected readonly amount = computed(() => parseBudgetShare(this.draft(), this.total()));
  protected readonly error = signal('');
  protected readonly money = formatMoney;

  open(transaction: BudgetTransaction) {
    this.transaction.set(transaction);
    this.error.set('');
    this.draft.set(shareInput(transaction.budgetMinor ?? this.total()));
    this.changeDetector.detectChanges();
    this.dialog().nativeElement.showModal();
    this.field().nativeElement.select();
  }

  protected split(parts: number) {
    this.draft.set(shareInput(this.total(), parts));
  }

  protected save() {
    const budgetMinor = this.amount();
    const transaction = this.transaction();
    if (!transaction || budgetMinor === null) return;
    void this.store.run(async () => {
      try {
        await this.store.request('budget-share', { id: transaction.id, budgetMinor });
        this.dialog().nativeElement.close();
      } catch (error) {
        this.error.set(
          error instanceof Error && !(error instanceof TypeError)
            ? error.message
            : 'Serveur inaccessible. Relance « Ouvrir Budget ».',
        );
      }
    });
  }
}
