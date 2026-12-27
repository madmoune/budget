import type { BudgetTransaction } from './budget';

type Category = BudgetTransaction['category'];
const axisDivisions = 3;

export function offsetMonth(month: string, offset: number) {
  const date = new Date(month + '-01T00:00:00Z');
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

export function monthlyOptions(current: string, oldest?: string) {
  const end = offsetMonth(current, -11);
  const first = oldest && oldest < end ? oldest : end;
  const months: string[] = [];
  for (let month = current; month >= first; month = offsetMonth(month, -1)) months.push(month);
  return months;
}

function axisStep(peak: number): number {
  const target = Math.max(100, peak / axisDivisions);
  const magnitude = 10 ** Math.floor(Math.log10(target));
  return [1, 2, 2.5, 5, 10].map((step) => step * magnitude).find((step) => step >= target)!;
}

export function calculateCashFlow(all: readonly BudgetTransaction[], month: string) {
  const transactions = all.filter((t) => t.date.slice(0, 7) === month);
  const days = new Date(Date.parse(offsetMonth(month, 1) + '-01T00:00:00Z') - 1).getUTCDate();
  const date = (day: number) => month + '-' + String(day).padStart(2, '0');
  const buckets = Array.from({ length: Math.ceil(days / 7) }, (_, i) => ({
    start: date(1 + i * 7),
    end: date(Math.min(days, 7 + i * 7)),
    incoming: 0,
    outgoing: 0,
  }));
  const expenses = new Map<Category, number>();
  const counted = transactions.filter(
    (t) => !t.pending && t.category !== 'transfer' && t.budgetMinor !== 0,
  );
  let incoming = 0,
    outgoing = 0;
  for (const { amountMinor, budgetMinor, category, splits, date } of counted) {
    const bucket = buckets[Math.floor((Number(date.slice(-2)) - 1) / 7)];
    if (amountMinor > 0) {
      incoming += amountMinor;
      bucket.incoming += amountMinor;
    } else if (amountMinor < 0) {
      const expense = budgetMinor ?? -amountMinor;
      outgoing += expense;
      bucket.outgoing += expense;
      for (const part of splits ?? [{ category, amountMinor: expense }]) {
        expenses.set(part.category, (expenses.get(part.category) ?? 0) + part.amountMinor);
      }
    }
  }
  const breakdown = Array.from(expenses, ([category, amount]) => ({
    category,
    amount,
    share: (100 * amount) / outgoing,
  }));
  const peak = Math.max(0, ...buckets.map((bucket) => Math.max(bucket.incoming, bucket.outgoing)));
  const step = axisStep(peak);

  return {
    transactions,
    counted,
    breakdown,
    incoming,
    outgoing,
    buckets,
    peak,
    scale: step * axisDivisions,
    ticks: Array.from({ length: axisDivisions + 1 }, (_, index) => (axisDivisions - index) * step),
  };
}
