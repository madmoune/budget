const categories = {
  INCOME: 'income',
  TRANSFER_IN: 'transfer',
  TRANSFER_OUT: 'transfer',
  TRANSPORTATION: 'transport',
  GENERAL_MERCHANDISE: 'shopping',
  ENTERTAINMENT: 'entertainment',
  FOOD_AND_DRINK: 'dining',
  RENT_AND_UTILITIES: 'bills',
};
function category(transaction) {
  const { primary, detailed } = transaction.personal_finance_category ?? {};
  if (detailed === 'FOOD_AND_DRINK_GROCERIES') return 'groceries';
  if (detailed === 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT') return 'transfer';
  if (detailed === 'RENT_AND_UTILITIES_RENT') return 'housing';
  return categories[primary] ?? 'other';
}

export async function syncItem(item, call) {
  const auth = { access_token: item.token };
  const { accounts } = await call('/accounts/get', auth);
  const nextAccounts = {};
  for (const a of accounts) {
    const debt = a.type === 'credit' || a.type === 'loan';
    const type =
      a.type === 'depository' && ['checking', 'savings'].includes(a.subtype)
        ? a.subtype
        : a.type === 'credit' && a.subtype !== 'credit card'
          ? 'line'
          : ['credit', 'loan', 'investment', 'depository'].includes(a.type)
            ? a.type
            : 'other';
    const { current, iso_currency_code } = a.balances;
    nextAccounts[a.account_id] = {
      name: a.name,
      institution: item.name,
      type,
      limitMinor:
        type === 'credit' && Number.isFinite(a.balances.limit) && a.balances.limit >= 0
          ? Math.round(a.balances.limit * 100)
          : null,
      mask: /^\d{4}$/.test(a.mask) ? a.mask : null,
      currency: iso_currency_code || a.balances.unofficial_currency_code || null,
      balanceMinor: Number.isFinite(current) ? Math.round(current * 100) * (debt ? -1 : 1) : null,
    };
  }
  for (let attempt = 0; ; attempt++) {
    let cursor = item.cursor;
    const transactions = { ...item.transactions };
    // Plaid peut retirer l'opération en attente avant de transmettre sa remplaçante.
    try {
      while (true) {
        const page = await call('/transactions/sync', { ...auth, cursor, count: 500 });
        for (const t of [...page.added, ...page.modified]) {
          if (t.iso_currency_code !== 'CAD') {
            delete transactions[t.transaction_id];
            continue;
          }
          const previous =
            transactions[t.transaction_id] ??
            item.transactions[t.transaction_id] ??
            transactions[t.pending_transaction_id] ??
            item.transactions[t.pending_transaction_id];
          const amountMinor = -Math.round(t.amount * 100);
          const budgetMinor =
            previous?.budgetMinor != null && previous.budgetMinor < -amountMinor
              ? previous.budgetMinor
              : null;
          // Un changement de montant à répartir nécessite une nouvelle approbation.
          const needsReview =
            previous?.splits &&
            (previous.budgetMinor ?? -previous.amountMinor) !== (budgetMinor ?? -amountMinor);
          transactions[t.transaction_id] = {
            budgetMinor,
            splits: needsReview ? null : (previous?.splits ?? null),
            approvedCategory: needsReview ? null : (previous?.approvedCategory ?? null),
            comment: previous?.comment ?? '',
            accountId: t.account_id,
            description: t.merchant_name || t.name,
            category: category(t),
            date: t.date,
            amountMinor,
            pending: t.pending,
          };
        }
        for (const t of page.removed) delete transactions[t.transaction_id];
        cursor = page.next_cursor;
        if (!page.has_more)
          return {
            ...item,
            accounts: nextAccounts,
            transactions,
            cursor,
            date: new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Toronto' }),
          };
      }
    } catch (error) {
      if (attempt || error.code !== 'TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION') throw error;
    }
  }
}

export function renameAccount(items, id, name) {
  const owner = items.find((item) => Object.hasOwn(item.accounts, id));
  if (!owner || typeof id !== 'string') throw Error('Compte inconnu');
  const names = { ...owner.names };
  if (name === null) delete names[id];
  else {
    if (typeof name !== 'string' || !name.trim() || name.length > 60 || /[\r\n]/.test(name))
      throw Error('Nom invalide');
    names[id] = name.trim();
  }
  return items.map((item) => (item === owner ? { ...item, names } : item));
}

export function setHidden(items, id, hidden) {
  const owner = items.find((item) => Object.hasOwn(item.accounts, id));
  if (!owner || typeof id !== 'string' || typeof hidden !== 'boolean')
    throw Error('Choix invalide');
  const ids = new Set(owner.hidden);
  if (hidden) ids.add(id);
  else ids.delete(id);
  return items.map((item) => (item === owner ? { ...item, hidden: [...ids] } : item));
}

export function snapshot(items, catalog = {}) {
  const hiddenAccounts = [];
  const accounts = {},
    transactions = {};
  for (const item of items) {
    for (const [id, account] of Object.entries(item.accounts)) {
      const name = item.names?.[id];
      if (item.hidden?.includes(id)) {
        hiddenAccounts.push({
          id,
          name: name || account.name,
          institution: account.institution,
          mask: account.mask,
        });
        continue;
      }
      accounts[id] = name ? { ...account, originalName: account.name, name } : account;
    }
    for (const [id, t] of Object.entries(item.transactions)) {
      if (Object.hasOwn(accounts, t.accountId)) {
        const suggestion = catalog[t.category]?.archived ? 'other' : t.category;
        transactions[id] = {
          ...t,
          suggestion,
          category: t.approvedCategory ?? suggestion,
          approved: !!t.approvedCategory,
        };
      }
    }
  }
  const asOf = items
    .map((i) => i.date)
    .filter(Boolean)
    .sort()[0];
  return {
    budget: asOf ? { asOf, accounts, transactions } : null,
    hiddenAccounts,
    institutions: items.map(({ id, name, date }) => ({ id, name, date })),
  };
}
