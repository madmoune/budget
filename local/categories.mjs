import { randomUUID } from 'node:crypto';
import defaults from '../src/app/data/categories.json' with { type: 'json' };
export { defaults };

function fail(code) {
  throw Object.assign(Error(code), { code });
}

export function changeCategory(catalog, items, { op, id, label }) {
  const next = { ...catalog };
  if (op !== 'create' && (typeof id !== 'string' || !Object.hasOwn(next, id)))
    fail('CATEGORY_UNKNOWN');
  if (op === 'create' || op === 'rename') {
    if (typeof label !== 'string') fail('CATEGORY_NAME');
    const name = label.trim().replace(/\s+/g, ' ').normalize();
    if (!name || name.length > 40) fail('CATEGORY_NAME');
    if (
      Object.entries(next).some(
        ([key, c]) =>
          (op === 'create' || key !== id) &&
          c.label.localeCompare(name, 'fr-CA', { sensitivity: 'base' }) === 0,
      )
    )
      fail('CATEGORY_DUPLICATE');
    if (op === 'create') next[randomUUID()] = { label: name, icon: 'ph-tag', tone: 'blue' };
    else next[id] = { ...next[id], label: name };
  } else if (op === 'archive' || op === 'restore') {
    if (id === 'other' || id === 'transfer') fail('CATEGORY_RESERVED');
    next[id] = { ...next[id], archived: op === 'archive' };
  } else if (op === 'delete') {
    if (Object.hasOwn(defaults, id)) fail('CATEGORY_RESERVED');
    if (
      items.some((i) =>
        Object.values(i.transactions).some(
          (t) => t.approvedCategory === id || t.splits?.some((s) => s.category === id),
        ),
      )
    )
      fail('CATEGORY_USED');
    delete next[id];
  } else fail('CATEGORY_UNKNOWN');
  return next;
}

function patchTransaction(items, id, patch) {
  if (typeof id !== 'string') fail('TRANSACTION_UNKNOWN');
  const item = items.find((i) => Object.hasOwn(i.transactions, id));
  if (!item) fail('TRANSACTION_UNKNOWN');
  const transaction = { ...item.transactions[id], ...patch(item.transactions[id]) };
  return items.map((i) =>
    i === item ? { ...i, transactions: { ...i.transactions, [id]: transaction } } : i,
  );
}

export function setComment(items, { id, comment }) {
  if (typeof comment !== 'string' || comment.length > 500) fail('COMMENT_INVALID');
  return patchTransaction(items, id, () => ({ comment: comment.trim() }));
}

export function setBudgetShare(items, { id, budgetMinor }) {
  return patchTransaction(items, id, ({ amountMinor, splits }) => {
    if (splits) fail('SPLIT_INVALID');
    if (
      !Number.isSafeInteger(amountMinor) ||
      amountMinor >= 0 ||
      !Number.isSafeInteger(budgetMinor) ||
      budgetMinor < 0 ||
      budgetMinor > -amountMinor
    )
      fail('BUDGET_INVALID');
    return { budgetMinor: budgetMinor === -amountMinor ? null : budgetMinor };
  });
}

export function review(items, catalog, { id, category }) {
  if (
    category !== null &&
    (typeof category !== 'string' ||
      !Object.hasOwn(catalog, category) ||
      catalog[category].archived)
  )
    fail('CATEGORY_UNKNOWN');
  return patchTransaction(items, id, (t) => {
    if (t.splits) fail('SPLIT_INVALID');
    return { approvedCategory: category };
  });
}

export function setSplits(items, catalog, { id, budgetMinor, splits }) {
  return patchTransaction(items, id, (t) => {
    if (
      !Number.isSafeInteger(t.amountMinor) ||
      !Number.isSafeInteger(budgetMinor) ||
      budgetMinor < 0 ||
      budgetMinor > -t.amountMinor ||
      t.amountMinor >= 0 ||
      !Array.isArray(splits) ||
      !splits.length
    )
      fail('SPLIT_INVALID');
    const seen = new Set();
    let remaining = budgetMinor;
    const parts = splits.map((part) => {
      const { category, amountMinor } = part ?? {};
      if (
        typeof category !== 'string' ||
        category === 'transfer' ||
        !Object.hasOwn(catalog, category) ||
        seen.has(category) ||
        (catalog[category].archived && !t.splits?.some((s) => s.category === category))
      )
        fail('CATEGORY_UNKNOWN');
      if (!Number.isSafeInteger(amountMinor) || amountMinor < (splits.length === 1 ? 0 : 1))
        fail('SPLIT_INVALID');
      remaining -= amountMinor;
      seen.add(category);
      return { category, amountMinor };
    });
    if (remaining !== 0) fail('SPLIT_INVALID');
    return {
      approvedCategory: parts[0].category,
      splits: parts.length > 1 ? parts : null,
      budgetMinor: budgetMinor === -t.amountMinor ? null : budgetMinor,
    };
  });
}
