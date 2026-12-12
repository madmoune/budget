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
