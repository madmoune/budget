export interface BalanceAlert {
  id: string;
  accountId: string;
  day: number;
  minimum: number;
  date?: string;
  hidden: boolean;
}

export function torontoDate(now = new Date()) {
  return now.toLocaleDateString('sv-SE', { timeZone: 'America/Toronto' });
}

export function checkAlert(rule: BalanceAlert, balance: number | null, today: string) {
  const [year, month, day] = today.split('-').map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (rule.hidden || day !== Math.min(rule.day, last)) return null;
  if (rule.date !== today || balance === null) return 'unknown';
  return balance < rule.minimum ? 'low' : null;
}

export function parseMinimum(input: string) {
  const normalized = input
    .trim()
    .replace(/[ \u00a0\u202f]/g, '')
    .replace(',', '.');
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(normalized)) return null;
  const cents = Math.round(Number(normalized) * 100);
  return cents > 0 ? cents : null;
}
