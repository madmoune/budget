import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BudgetStore } from '../../data/budget-store';

@Component({
  selector: 'app-sign-in',
  imports: [FormsModule],
  templateUrl: './sign-in.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignIn {
  private readonly store = inject(BudgetStore);
  protected email = '';
  protected password = '';
  protected readonly busy = signal(false);
  protected readonly failed = signal(false);

  protected async signIn(): Promise<void> {
    if (this.busy()) return;

    this.busy.set(true);
    this.failed.set(false);
    try {
      await this.store.signIn(this.email.trim(), this.password);
    } catch {
      this.failed.set(true);
    } finally {
      this.busy.set(false);
    }
  }
}
