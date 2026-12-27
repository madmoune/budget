import type { BudgetSnapshot, BudgetTransaction, CategoryCatalog } from './budget';

function historyKey(transaction: BudgetTransaction) {
  const name = transaction.description
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('fr-CA')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  if (!name) return null;
  // Les virements ont souvent des libellés génériques propres à un compte.
  const group = transaction.suggestion === 'transfer' ? transaction.accountId : '';
  return JSON.stringify([name, Math.sign(transaction.amountMinor), group]);
}

export function suggestFromHistory(
  budget: BudgetSnapshot,
  catalog: CategoryCatalog,
): BudgetSnapshot {
  const history = new Map<string, { total: number; counts: Map<string, number> }>();
  for (const transaction of budget.transactions) {
    const { approved, category } = transaction;
    if (transaction.splits || !approved || !catalog[category] || catalog[category].archived)
      continue;
    const key = historyKey(transaction);
    if (!key) continue;
    const group = history.get(key) ?? { total: 0, counts: new Map<string, number>() };
    group.total++;
    group.counts.set(category, (group.counts.get(category) ?? 0) + 1);
    history.set(key, group);
  }

  const transactions = budget.transactions.map((transaction) => {
    if (transaction.approved) return transaction;
    const key = historyKey(transaction);
    const group = key && history.get(key);
    if (group) {
      for (const [category, count] of group.counts) {
        if (count > group.total / 2) {
          return { ...transaction, category, suggestion: category, fromHistory: true };
        }
      }
    }
    if (transaction.amountMinor > 0 && catalog['income'] && !catalog['income'].archived) {
      return { ...transaction, category: 'income', suggestion: 'income' };
    }
    return transaction;
  });
  return { ...budget, transactions };
}
