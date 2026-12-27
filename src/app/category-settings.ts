import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { BudgetStore } from './data/budget-store';
import { categories } from './data/budget';

@Component({
  selector: 'app-category-settings',
  imports: [FormsModule, RouterLink],
  template: `
    <header class="page-heading">
      <div>
        <h1>Catégories</h1>
        <p class="page-caption">Gère les catégories proposées pour tes transactions.</p>
      </div>
      <a class="button" routerLink="/transactions" [queryParams]="{ statut: 'review' }"
        >À approuver ({{ store.unreviewed() }}) <i class="ph ph-arrow-right"></i
      ></a>
    </header>
    <section class="panel editor">
      <form (ngSubmit)="save()">
        <label
          >{{ editing() ? 'Renommer la catégorie' : 'Ajouter une catégorie' }}
          <input
            #field
            class="field"
            name="label"
            maxlength="40"
            [(ngModel)]="label"
            placeholder="Ex. Animaux"
            autocomplete="off"
          />
        </label>
        <button class="button button-primary" [disabled]="store.busy()">
          {{ editing() ? 'Enregistrer' : 'Ajouter' }}
        </button>
        @if (editing()) {
          <button type="button" class="button" (click)="reset()">Annuler</button>
        }
      </form>
      @if (message()) {
        <p role="status">{{ message() }}</p>
      }
    </section>
    <section class="panel">
      <header class="panel-heading">
        <div>
          <h2>Mes catégories</h2>
          <p>
            Les catégories archivées conservent leur historique. Désarchive-les pour les proposer à
            nouveau.
          </p>
        </div>
        <div class="actions" role="group" aria-label="Filtrer les catégories">
          <button class="button" [attr.aria-pressed]="!archivedOnly()" (click)="filter(false)">
            Toutes ({{ store.categoryList().length }})
          </button>
          <button class="button" [attr.aria-pressed]="archivedOnly()" (click)="filter(true)">
            Archivées ({{ archived().length }})
          </button>
        </div>
      </header>
      @for (c of visible(); track c.id) {
        <article>
          <span class="tile-icon" [attr.data-tone]="c.tone"
            ><i class="ph" [class]="c.icon" aria-hidden="true"></i
          ></span>
          <div class="name">
            <a
              class="category-name"
              routerLink="/transactions"
              [queryParams]="{ categorie: c.id }"
              [attr.aria-label]="'Voir les transactions de la catégorie ' + c.label"
              ><strong>{{ c.label }}</strong> <i class="ph ph-arrow-right" aria-hidden="true"></i
            ></a>
            <small
              >{{ isDefault(c.id) ? 'Par défaut' : 'Personnalisée'
              }}{{ c.archived ? ' · Archivée' : '' }}
              @if (c.id === 'transfer') {
                · Hors bilan
              }
            </small>
          </div>
          <div class="actions">
            @if (deleting() === c.id) {
              <span>Supprimer cette catégorie ?</span>
              <button class="button" (click)="deleting.set('')">Annuler</button>
              <button
                class="button danger"
                [disabled]="store.busy()"
                (click)="change('delete', c.id)"
              >
                Confirmer
              </button>
            } @else {
              <button
                class="button"
                [disabled]="store.busy()"
                (click)="reset(); editing.set(c.id); label = c.label; field.focus(); field.select()"
              >
                Renommer
              </button>
              @if (c.id !== 'transfer' && c.id !== 'other') {
                <button
                  class="button"
                  [class.button-primary]="c.archived"
                  [disabled]="store.busy()"
                  (click)="change(c.archived ? 'restore' : 'archive', c.id)"
                >
                  {{ c.archived ? 'Désarchiver' : 'Archiver' }}
                </button>
              }
              @if (!isDefault(c.id)) {
                <button
                  class="button danger"
                  [disabled]="store.busy()"
                  (click)="deleting.set(c.id)"
                >
                  Supprimer
                </button>
              }
            }
          </div>
        </article>
      } @empty {
        <p class="empty-state">Aucune catégorie archivée.</p>
      }
    </section>
  `,
  styles: `
    .editor {
      margin-bottom: 18px;
      padding: 20px;
    }
    form,
    article,
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }
    form {
      align-items: end;
    }
    label {
      display: grid;
      gap: 8px;
      font-weight: 680;
      flex: 1 1 220px;
      max-width: 440px;
      min-width: 0;
    }
    input {
      width: 100%;
      min-width: 0;
      font-weight: 450;
    }
    article {
      border-top: 1px solid var(--divider);
      padding: 14px 22px;
    }
    .name {
      flex: 1 1 155px;
      overflow-wrap: anywhere;
    }
    .category-name i {
      font-size: 0.8rem;
      color: var(--green);
    }
    .category-name:hover {
      color: var(--green);
      text-decoration: underline;
    }
    small {
      display: block;
      color: var(--muted);
      margin-top: 3px;
    }
    .actions {
      gap: 6px;
    }
    .button[aria-pressed='true'] {
      background: var(--mint);
      color: var(--forest);
      border-color: var(--green);
    }
    .danger {
      color: #913827;
    }
    [role='status'] {
      margin-top: 12px;
      font-size: 0.88rem;
    }
    @media (max-width: 560px) {
      article,
      .editor {
        padding: 14px;
      }
      .actions .button {
        font-size: 0.76rem;
        padding: 7px;
      }
    }
  `,
})
export class CategorySettings {
  protected readonly store = inject(BudgetStore);
  protected readonly archivedOnly = signal(false);
  protected readonly archived = computed(() => this.store.categoryList().filter((c) => c.archived));
  protected readonly visible = computed(() =>
    this.archivedOnly() ? this.archived() : this.store.categoryList(),
  );
  protected filter(archived: boolean) {
    this.archivedOnly.set(archived);
    this.deleting.set('');
  }
  protected readonly editing = signal('');
  protected readonly deleting = signal('');
  protected readonly message = signal('');
  protected label = '';
  protected isDefault(id: string) {
    return Object.hasOwn(categories, id);
  }
  protected reset() {
    this.editing.set('');
    this.deleting.set('');
    this.message.set('');
    this.label = '';
  }
  protected save() {
    if (!this.label.trim()) return this.message.set('Saisis un nom de catégorie.');
    this.change(this.editing() ? 'rename' : 'create', this.editing());
  }
  protected change(op: string, id: string) {
    void this.store.run(async () => {
      try {
        await this.store.request('category', { id, op, label: this.label });
        this.reset();
        if (op === 'restore') {
          this.message.set(
            '« ' +
              this.store.catalog()[id].label +
              ' » est à nouveau disponible dans les transactions.',
          );
        } else {
          this.message.set('Catégories mises à jour.');
        }
      } catch (e) {
        this.message.set(e instanceof Error ? e.message : 'Modification impossible.');
        this.deleting.set('');
      }
    });
  }
}
