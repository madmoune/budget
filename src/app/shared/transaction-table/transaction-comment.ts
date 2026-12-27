import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewChild,
  inject,
  input,
  signal,
} from '@angular/core';
import type { BudgetTransaction } from '../../data/budget';
import { BudgetStore } from '../../data/budget-store';

@Component({
  selector: 'app-transaction-comment',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let t = transaction();
    @if (editing()) {
      <textarea
        #field
        rows="3"
        maxlength="500"
        [value]="t.comment"
        [attr.aria-label]="'Commentaire pour ' + t.description"
        placeholder="À quoi correspond cette dépense ?"
        (keydown.escape)="cancel()"
        (keydown.control.enter)="save(field.value)"
        [disabled]="saving()"
      ></textarea>
      <div class="actions">
        <button class="save" type="button" [disabled]="store.busy()" (click)="save(field.value)">
          Enregistrer
        </button>
        <button type="button" [disabled]="saving()" (click)="cancel()">Annuler</button>
        @if (t.comment) {
          <button type="button" class="remove" [disabled]="store.busy()" (click)="save('')">
            Supprimer
          </button>
        }
      </div>
      @if (error()) {
        <small role="alert">{{ error() }}</small>
      }
    } @else {
      @if (t.comment) {
        <p>{{ t.comment }}</p>
      }
      <button
        type="button"
        class="edit"
        (click)="editing.set(true)"
        [attr.aria-label]="
          (t.comment ? 'Modifier le commentaire de ' : 'Ajouter un commentaire à ') + t.description
        "
      >
        <i
          class="ph"
          [class]="t.comment ? 'ph-pencil-simple' : 'ph-chat-circle-plus'"
          aria-hidden="true"
        ></i>
        {{ t.comment ? 'Modifier le commentaire' : 'Ajouter un commentaire' }}
      </button>
    }
  `,
  styles: `
    :host {
      display: block;
      margin: 4px 0 0 43px;
      max-width: 32rem;
      overflow-wrap: anywhere;
    }
    p {
      white-space: pre-wrap;
      font-size: 0.82rem;
      line-height: 1.45;
    }
    textarea {
      display: block;
      width: 100%;
      min-width: 0;
      resize: vertical;
      padding: 8px;
      border: 1px solid var(--line);
      border-radius: 8px;
      font: inherit;
      color: inherit;
    }
    button {
      background: none;
      border: 0;
      color: var(--green);
      font-size: 0.76rem;
      padding: 5px;
      font-weight: 650;
      border-radius: 6px;
    }
    .edit {
      padding: 3px 0;
      text-align: left;
      color: var(--muted);
    }
    button:hover {
      text-decoration: underline;
    }
    .actions {
      display: flex;
      gap: 4px;
      flex-wrap: wrap;
      margin-top: 5px;
    }
    .save {
      background: var(--forest);
      padding: 7px;
      color: white;
    }
    .remove,
    small {
      color: #96342b;
    }
    @container (max-width:840px) {
      :host {
        margin-left: 0;
      }
    }
  `,
})
export class TransactionComment {
  readonly transaction = input.required<BudgetTransaction>();
  protected readonly store = inject(BudgetStore);
  protected readonly editing = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  @ViewChild('field') set field(value: ElementRef<HTMLTextAreaElement> | undefined) {
    value?.nativeElement.focus();
  }
  protected cancel() {
    this.error.set('');
    this.editing.set(false);
  }
  protected save(comment: string) {
    const id = this.transaction().id;
    void this.store.run(async () => {
      this.saving.set(true);
      try {
        await this.store.request('comment', { id, comment });
        this.cancel();
      } catch (error) {
        this.error.set(
          error instanceof Error && !(error instanceof TypeError)
            ? error.message
            : 'Serveur inaccessible. Garde cet onglet ouvert et relance « Ouvrir Budget ».',
        );
      } finally {
        this.saving.set(false);
      }
    });
  }
}
