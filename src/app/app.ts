import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { BudgetStore } from './data/budget-store';
import { PlaidPanel } from './plaid-panel';
import { SignIn } from './shared/sign-in/sign-in';

@Component({
  imports: [RouterLink, RouterLinkActive, RouterOutlet, SignIn, PlaidPanel],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly store = inject(BudgetStore);
  protected readonly signingOut = signal(false);
  protected readonly signOutFailed = signal(false);

  protected skipNavigation(event: MouseEvent, content: HTMLElement): void {
    event.preventDefault();
    content.focus();
  }

  protected reload(): void {
    window.location.reload();
  }

  protected quit(): void {
    void this.store.run(() => this.store.request('quit'));
  }

  protected async signOut(): Promise<void> {
    this.signingOut.set(true);
    this.signOutFailed.set(false);
    try {
      await this.store.signOut();
    } catch {
      this.signOutFailed.set(true);
    } finally {
      this.signingOut.set(false);
    }
  }
}
