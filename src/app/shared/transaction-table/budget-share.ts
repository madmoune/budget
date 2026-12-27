import {
  ChangeDetectionStrategy,
  Component,
  ChangeDetectorRef,
  ElementRef,
  computed,
  inject,
  signal,
  output,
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
      [attr.aria-label]="title()"
      [class.wide]="rows().length"
      (cancel)="store.busy() && $event.preventDefault()"
    >
      <form (submit)="$event.preventDefault(); save()">
        <h2>{{ title() }}</h2>
        <p>{{ transaction()?.description }} · {{ money(total()) }}</p>
        <label
          >Montant à budgéter ($)
          <input
            #field
            class="field"
            inputmode="decimal"
            [attr.autofocus]="rows().length ? null : true"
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
        @if (rows().length) {
          <section>
            <header><strong>Catégorie</strong><strong>Montant ($)</strong></header>
            @for (row of rows(); track $index; let i = $index, last = $last) {
              <div class="line">
                <select
                  class="field"
                  #category
                  [attr.aria-label]="'Catégorie ' + (i + 1)"
                  [disabled]="store.busy()"
                  (change)="update(i, { category: category.value })"
                >
                  <option value="" [selected]="!row.category" disabled>Choisir…</option>
                  @for (option of options(); track option.id) {
                    <option
                      [value]="option.id"
                      [selected]="row.category === option.id"
                      [disabled]="row.category !== option.id && used().has(option.id)"
                    >
                      {{ option.label }}{{ option.archived ? ' (archivée)' : '' }}
                    </option>
                  }
                </select>
                @if (last) {
                  <output aria-live="polite">{{ money(remaining()) }}</output>
                } @else {
                  <input
                    class="field"
                    inputmode="decimal"
                    placeholder="0,00"
                    [attr.aria-label]="'Montant ' + (i + 1)"
                    [value]="row.value"
                    #part
                    [disabled]="store.busy()"
                    (input)="update(i, { value: part.value })"
                  />
                }
                @if (rows().length > 1) {
                  <button
                    type="button"
                    class="remove"
                    [attr.aria-label]="'Retirer la catégorie ' + (i + 1)"
                    [disabled]="store.busy()"
                    (click)="remove(i)"
                  >
                    <i class="ph ph-x"></i>
                  </button>
                }
              </div>
            }
            @if (remaining() < 0) {
              <span role="alert">Tu dépasses le budget de {{ money(-remaining()) }}.</span>
            } @else if (rows().length === 1) {
              <p>La totalité sera attribuée à cette catégorie.</p>
            } @else {
              <p>Le solde va à la dernière catégorie. Chaque part doit dépasser 0 $.</p>
            }
            @if (rows().length < options().length) {
              <button type="button" class="button" [disabled]="store.busy()" (click)="add()">
                + Ajouter une catégorie
              </button>
            }
          </section>
        }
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
            [disabled]="store.busy() || amount() === null || !valid()"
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
    dialog.wide {
      width: min(94vw, 31rem);
    }
    section {
      display: grid;
      gap: 10px;
      border-top: 1px solid var(--line);
      padding-top: 14px;
      min-width: 0;
    }
    header,
    .line {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(5rem, 28%) 32px;
      gap: 7px;
      align-items: center;
    }
    .line .field {
      margin: 0;
      min-width: 0;
      font-size: 0.9rem;
      padding-inline: 8px;
    }
    header strong:last-child,
    .line input,
    output {
      text-align: right;
    }
    output {
      font-weight: 700;
      color: var(--green);
      overflow-wrap: anywhere;
    }
    .line .remove {
      padding: 0;
      height: 36px;
      border: none;
      color: var(--muted);
      background: none;
    }
    section p,
    header {
      font-size: 0.8rem;
    }
    @media (max-width: 420px) {
      dialog.wide {
        padding: 14px;
      }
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

  readonly saved = output<string>();
  protected readonly rows = signal<{ category: string; value: string }[]>([]);
  protected readonly title = computed(() =>
    this.rows().length ? 'Répartir par catégorie' : 'Ajuster le budget',
  );
  protected readonly used = computed(() => new Set(this.rows().map((r) => r.category)));
  protected readonly options = computed(() =>
    this.store
      .categoryList()
      .filter(
        (c) =>
          c.id !== 'transfer' &&
          (!c.archived || this.transaction()?.splits?.some((s) => s.category === c.id)),
      ),
  );
  protected readonly amounts = computed(() =>
    this.rows()
      .slice(0, -1)
      .map((r) => parseBudgetShare(r.value, Number.MAX_SAFE_INTEGER) ?? 0),
  );
  protected readonly remaining = computed(
    () => (this.amount() ?? 0) - this.amounts().reduce((sum, n) => sum + n, 0),
  );
  protected readonly valid = computed(
    () =>
      !this.rows().length ||
      (!this.used().has('') &&
        this.used().size === this.rows().length &&
        (this.rows().length === 1 || (this.remaining() > 0 && this.amounts().every((n) => n > 0)))),
  );

  protected update(index: number, patch: { category?: string; value?: string }) {
    this.rows.update((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  protected remove(index: number) {
    this.rows.update((rows) => rows.filter((_, i) => i !== index));
  }

  protected add() {
    this.rows.update((rows) => [
      ...rows.slice(0, -1),
      { category: '', value: '' },
      ...rows.slice(-1),
    ]);
  }

  open(transaction: BudgetTransaction, category?: string) {
    this.transaction.set(transaction);
    this.error.set('');
    this.rows.set(
      transaction.splits?.map((s) => ({
        category: s.category,
        value: shareInput(s.amountMinor),
      })) ??
        (category
          ? [
              { category: this.store.catalog()[category].archived ? '' : category, value: '' },
              { category: '', value: '' },
            ]
          : []),
    );
    this.draft.set(shareInput(transaction.budgetMinor ?? this.total()));
    this.changeDetector.detectChanges();
    this.dialog().nativeElement.showModal();
    const target =
      this.dialog().nativeElement.querySelector<HTMLInputElement>('.line input') ??
      this.field().nativeElement;
    target.focus();
    target.select();
  }

  protected split(parts: number) {
    this.draft.set(shareInput(this.total(), parts));
  }

  protected save() {
    const budgetMinor = this.amount();
    const transaction = this.transaction();
    if (!transaction || budgetMinor === null || !this.valid()) return;
    const splits = this.rows().map(({ category }, i) => ({
      category,
      amountMinor: this.amounts()[i] ?? this.remaining(),
    }));
    const dialog = this.dialog().nativeElement;
    void this.store.run(async () => {
      try {
        if (splits.length) {
          await this.store.request('splits', { id: transaction.id, budgetMinor, splits });
          this.saved.emit(transaction.id);
        } else {
          await this.store.request('budget-share', { id: transaction.id, budgetMinor });
        }
        dialog.close();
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
