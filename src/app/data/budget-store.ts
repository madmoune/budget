import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, signal } from '@angular/core';
import type { FirebaseOptions } from 'firebase/app';
import { type BudgetSnapshot, emptyBudget, isRecord, readBudget } from './budget';
import demoBudget from './demo-budget.json';

export type BudgetState =
  | { kind: 'loading' }
  | { kind: 'signed-out' }
  | { kind: 'error'; message: string; canSignOut?: boolean }
  | { kind: 'ready'; mode: 'demo' | 'firebase'; budget: BudgetSnapshot };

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
  readonly budget = computed(() => {
    const state = this.state();
    return state.kind === 'ready' ? state.budget : emptyBudget;
  });

  constructor() {
    void this.start();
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

      const config = readConfig(await response.json());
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
