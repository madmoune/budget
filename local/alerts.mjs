import { randomUUID } from 'node:crypto';

export function changeAlert(items, { id, accountId, day, minimum, remove }) {
  const previous = id && items.find((item) => item.alerts?.some((rule) => rule.id === id));
  if (id && !previous) throw Error('Alerte introuvable');
  const next = previous
    ? items.map((item) =>
        item === previous
          ? { ...item, alerts: item.alerts.filter((rule) => rule.id !== id) }
          : item,
      )
    : items;
  if (remove && previous) return next;
  const owner = next.find((item) => Object.hasOwn(item.accounts, accountId));
  if (
    !owner ||
    typeof accountId !== 'string' ||
    owner.accounts[accountId].currency !== 'CAD' ||
    !Number.isInteger(day) ||
    day < 1 ||
    day > 31 ||
    !Number.isSafeInteger(minimum) ||
    minimum < 1 ||
    owner.alerts?.some((rule) => rule.accountId === accountId && rule.day === day)
  )
    throw Error('Alerte invalide');
  const rule = { id: id || randomUUID(), accountId, day, minimum };
  return next.map((item) =>
    item === owner ? { ...item, alerts: [...(item.alerts ?? []), rule] } : item,
  );
}

export function listAlerts(items) {
  return items.flatMap((item) =>
    (item.alerts ?? []).map((rule) => ({
      ...rule,
      date: item.date,
      hidden: item.hidden?.includes(rule.accountId) ?? false,
    })),
  );
}
