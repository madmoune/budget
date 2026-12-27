import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, signal } from '@angular/core';
import type { FirebaseOptions } from 'firebase/app';
import { type BudgetSnapshot, emptyBudget, isRecord, readBudget } from './budget';
import demoBudget from './demo-budget.json';
import { categories, type CategoryCatalog } from './budget';
import { type BalanceAlert, checkAlert, torontoDate } from './alerts';
import { suggestFromHistory } from './category-suggestions';

export type BudgetState =
  | { kind: 'closed' }
  | { kind: 'loading' }
  | { kind: 'signed-out' }
  | { kind: 'error'; message: string; canSignOut?: boolean }
  | { kind: 'ready'; mode: 'demo' | 'firebase' | 'local'; budget: BudgetSnapshot };

interface Institution {
  id: string;
  name: string;
  date?: string;
}

export interface BudgetSession {
  signIn(email: string, password: string): Promise<unknown>;
  signOut(): Promise<void>;
}

function readConfig(config: unknown): FirebaseOptions | null {
  if (!isRecord(config)) throw new Error('Configuration invalide.');
  const firebase = config['firebase'];
  if (firebase === null) return null;
  if (!isRecord(firebase)) throw new Error('Configuration Firebase invalide.');

  const { apiKey, authDomain, projectId, databaseURL, appId } = firebase;
  if (
    typeof apiKey !== 'string' ||
    !apiKey ||
    typeof authDomain !== 'string' ||
    !authDomain ||
    typeof projectId !== 'string' ||
    !projectId ||
    typeof databaseURL !== 'string' ||
    !databaseURL ||
    typeof appId !== 'string' ||
    !appId
  ) {
    throw new Error('Configuration Firebase incomplète.');
  }

  return { apiKey, authDomain, projectId, databaseURL, appId };
}

@Injectable({ providedIn: 'root' })
export class BudgetStore {
  private readonly document = inject(DOCUMENT);
  private readonly currentState = signal<BudgetState>({ kind: 'loading' });
  private session: BudgetSession | undefined;

  readonly state = this.currentState.asReadonly();
  readonly local = computed(() => {
    const state = this.state();
    return state.kind === 'ready' && state.mode === 'local';
  });
  readonly catalog = signal<CategoryCatalog>(categories);
  private readonly categoryOrder = new Intl.Collator('fr-CA', {
    sensitivity: 'base',
    numeric: true,
  });
  readonly compareCategories = (a: string, b: string) =>
    this.categoryOrder.compare(this.catalog()[a].label, this.catalog()[b].label);
  readonly categoryList = computed(() =>
    Object.keys(this.catalog())
      .sort(this.compareCategories)
      .map((id) => ({ id, ...this.catalog()[id] })),
  );
  readonly unreviewed = computed(
    () => this.budget().transactions.filter((t) => !t.approved).length,
  );
  readonly institutions = signal<Institution[]>([]);
  readonly hiddenAccounts = signal<
    { id: string; name: string; institution: string; mask: string | null }[]
  >([]);
  readonly environment = signal('');
  readonly alerts = signal<BalanceAlert[]>([]);
  private readonly today = signal(torontoDate());
  readonly currentMonth = computed(() => this.today().slice(0, 7));
  readonly warnings = computed(() =>
    this.alerts().flatMap((rule) => {
      const account = this.budget().accounts.find((a) => a.id === rule.accountId);
      const balance = account?.currency === 'CAD' ? account.balanceMinor : null;
      const status = checkAlert(rule, balance, this.today());
      return status ? [{ rule, account, balance, status }] : [];
    }),
  );
  readonly flagged = computed(() => new Set(this.warnings().map((w) => w.rule.accountId)));
  readonly notice = signal('');
  readonly busy = signal(false);

  async request(action: string, body: object = {}): Promise<string> {
    const response = await fetch('/api/' + action, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + sessionStorage.getItem('budgetSession') },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const code = await response.text();
      if (code === 'SPLIT_INVALID')
        throw Error('Répartition invalide. Vérifie les montants ou actualise la page.');
      if (action === 'splits' && code === 'LOCAL_ERROR')
        throw Error('Relance « Ouvrir Budget » pour activer la répartition.');
      if (action === 'budget-share' || action === 'splits') {
        if (code === 'TRANSACTION_UNKNOWN' || code === 'BUDGET_INVALID')
          throw Error('Vérifie le montant de la dépense après avoir actualisé la page.');
        if (code === 'LOCAL_ERROR')
          throw Error('Relance « Ouvrir Budget » pour activer les ajustements.');
      }
      if (code === 'TRANSACTION_UNKNOWN')
        throw Error('Cette transaction a changé. Copie ton commentaire puis actualise la page.');
      if (code === 'COMMENT_INVALID') throw Error('Le commentaire est limité à 500 caractères.');
      if (action === 'comment' && code === 'LOCAL_ERROR')
        throw Error(
          'Le serveur ne peut pas enregistrer le commentaire. Relance « Ouvrir Budget » sans fermer cet onglet.',
        );
      if (code === 'CATEGORY_DUPLICATE')
        throw Error('Ce nom existe déjà, y compris dans les catégories archivées.');
      if (code === 'CATEGORY_USED')
        throw Error('Cette catégorie est utilisée. Archive-la pour conserver ton historique.');
      if (code === 'CATEGORY_NAME') throw Error('Choisis un nom de 1 à 40 caractères.');
      if (code === 'CATEGORY_UNKNOWN')
        throw Error('Cette catégorie est indisponible. Actualise la page.');
      throw new Error(
        response.status === 403
          ? 'Ouvrez le raccourci « Ouvrir Budget » sur le Bureau.'
          : response.status === 409
            ? 'Une opération est déjà en cours. Réessayez dans un instant.'
            : 'Échec de la demande. ' + (/^[A-Z_]+$/.test(code) ? code : 'Réessayez.'),
      );
    }
    if (action === 'quit') {
      sessionStorage.removeItem('budgetSession');
      this.currentState.set({ kind: 'closed' });
      return '';
    }
    const data = await response.json();
    if (action === 'link') return data.token;
    this.environment.set(data.mode);
    this.alerts.set(data.alerts ?? []);
    this.institutions.set(data.institutions);
    this.hiddenAccounts.set(data.hiddenAccounts ?? []);
    const catalog = data.catalog ?? categories;
    const budget = suggestFromHistory(readBudget(data.budget, catalog), catalog);
    this.catalog.set(catalog);
    this.currentState.set({ kind: 'ready', mode: 'local', budget });
    this.notice.set(
      data.errors.join(' ') ||
        (action === 'sync'
          ? budget.transactions.length
            ? 'Synchronisation terminée.'
            : 'Aucune opération reçue. Le premier import peut prendre quelques minutes. Réessayez ensuite.'
          : ''),
    );
    return '';
  }

  async run(work: () => Promise<unknown>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.notice.set('');
    try {
      await work();
    } catch (error) {
      this.notice.set(error instanceof Error ? error.message : 'Connexion impossible.');
    } finally {
      this.busy.set(false);
    }
  }
  readonly budget = computed(() => {
    const state = this.state();
    return state.kind === 'ready' ? state.budget : emptyBudget;
  });

  constructor() {
    void this.start();
    const rollover = () => {
      const date = torontoDate();
      if (this.busy() || date === this.today()) return;
      this.today.set(date);
      const state = this.state();
      if (state.kind === 'ready' && state.mode === 'local' && this.alerts().length)
        void this.run(() => this.request('sync'));
    };
    setInterval(rollover, 60_000);
    this.document.addEventListener('visibilitychange', rollover);
  }

  async signIn(email: string, password: string): Promise<void> {
    if (!this.session) throw new Error('Connexion indisponible.');
    await this.session.signIn(email, password);
  }

  async signOut(): Promise<void> {
    if (!this.session) throw new Error('Session indisponible.');
    await this.session.signOut();
  }

  private async start(): Promise<void> {
    try {
      const response = await fetch(new URL('budget-config.json', this.document.baseURI), {
        cache: 'no-cache',
      });
      if (!response.ok) throw new Error('Configuration introuvable.');

      const raw = await response.json();
      if (raw?.local && location.origin === 'http://127.0.0.1:4287') {
        try {
          await this.request('status');
          if (this.institutions().length) void this.run(() => this.request('sync'));
        } catch {
          this.currentState.set({
            kind: 'error',
            message:
              'Pour ouvrir une nouvelle session, double-cliquez sur « Ouvrir Budget » sur le Bureau.',
          });
        }
        return;
      }
      const config = readConfig(raw);
      if (config === null) {
        this.currentState.set({ kind: 'ready', mode: 'demo', budget: readBudget(demoBudget) });
        return;
      }

      const { connectFirebaseBudget } = await import('./firebase-budget');
      this.session = connectFirebaseBudget(config, (state) => this.currentState.set(state));
    } catch {
      this.currentState.set({
        kind: 'error',
        message: 'Impossible de charger l’application. Vérifiez le fichier budget-config.json.',
      });
    }
  }
}
