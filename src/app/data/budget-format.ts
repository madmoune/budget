import type { BudgetAccount } from './budget';

export function formatBalance(account: BudgetAccount, absolute = false): string {
  if (account.balanceMinor === null) return 'Indisponible';
  const amount = absolute ? Math.abs(account.balanceMinor) : account.balanceMinor;
  if (account.currency === 'CAD') return formatMoney(amount);
  return (
    (amount / 100).toLocaleString('fr-CA', { minimumFractionDigits: 2 }) +
    ' ' +
    (account.currency || '(devise inconnue)')
  );
}

const money = new Intl.NumberFormat('fr-CA', { style: 'currency', currency: 'CAD' });
const movement = new Intl.NumberFormat('fr-CA', {
  style: 'currency',
  currency: 'CAD',
  signDisplay: 'exceptZero',
});
const axisMoney = new Intl.NumberFormat('fr-CA', {
  style: 'currency',
  currency: 'CAD',
  maximumFractionDigits: 0,
});
const fullDate = new Intl.DateTimeFormat('fr-CA', { dateStyle: 'long', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat('fr-CA', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const tableDate = new Intl.DateTimeFormat('fr-CA', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function parseBudgetShare(value: string, total: number) {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(cents) && cents <= total ? cents : null;
}

export function shareInput(total: number, parts = 1) {
  return (Math.round(total / parts) / 100).toFixed(2).replace('.', ',');
}

export function formatMoney(amountMinor: number): string {
  return money.format(amountMinor / 100);
}

export function formatMovement(amountMinor: number): string {
  return movement.format(amountMinor / 100);
}

export function formatAxisMoney(amountMinor: number): string {
  return axisMoney.format(amountMinor / 100);
}

export function formatFullDate(date: string): string {
  return fullDate.format(new Date(`${date}T00:00:00Z`));
}

export function formatShortDate(date: string): string {
  return shortDate.format(new Date(`${date}T00:00:00Z`));
}

export function formatTableDate(date: string): string {
  return tableDate.format(new Date(`${date}T00:00:00Z`));
}
