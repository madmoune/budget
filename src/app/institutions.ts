import { Component, inject, signal } from '@angular/core';
import { BudgetStore } from './data/budget-store';
import { formatFullDate } from './data/budget-format';

interface LinkApi {
  create(options: {
    token: string;
    onSuccess: (token: string, metadata: { institution?: { name: string } }) => void;
    onExit: (error: unknown) => void;
  }): { open(): void; destroy(): void };
}

async function loadLink(): Promise<LinkApi> {
  const browser = window as Window & { Plaid?: LinkApi };
  if (!browser.Plaid) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.plaid.com/link/v2/stable/link-initialize.js';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Impossible de charger Plaid Link.'));
      document.head.append(script);
    });
  }
  if (!browser.Plaid) throw Error('Plaid Link est indisponible.');
  return browser.Plaid;
}

@Component({
  selector: 'app-institutions',
  templateUrl: './institutions.html',
  styleUrl: './institutions.css',
})
export class Institutions {
  protected readonly store = inject(BudgetStore);
  protected readonly date = formatFullDate;
  protected readonly removing = signal('');
  protected sync() {
    this.removing.set('');
    return this.store.run(() => this.store.request('sync'));
  }
  protected remove(id: string) {
    if (this.removing() !== id) return;
    void this.store.run(async () => {
      await this.store.request('remove', { id });
      this.removing.set('');
      this.store.notice.set('Institution retirée.');
    });
  }
  protected link(id?: string) {
    this.removing.set('');
    void this.store.run(async () => {
      const api = await loadLink();
      const token = await this.store.request('link', { id });
      const result = await new Promise<{ token: string; name?: string } | null>(
        (resolve, reject) => {
          const handler = api.create({
            token,
            onSuccess: (token, metadata) => {
              resolve({ token, name: metadata.institution?.name });
              handler.destroy();
            },
            onExit: (error) => {
              if (error) reject(Error('Connexion interrompue par Plaid. Réessayez.'));
              else resolve(null);
              handler.destroy();
            },
          });
          handler.open();
        },
      );
      if (!result) return;
      if (!id) await this.store.request('exchange', result);
      await this.store.request('sync');
    });
  }
}
