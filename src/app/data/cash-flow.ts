import type { BudgetSnapshot } from './budget';

export type Period = 30 | 90;

const millisecondsPerDay = 24 * 60 * 60 * 1000;
const axisDivisions = 3;

function dateAtOffset(end: number, days: number): string {
  return new Date(end + days * millisecondsPerDay).toISOString().slice(0, 10);
}

function axisStep(peak: number): number {
  const target = Math.max(100, peak / axisDivisions);
  const magnitude = 10 ** Math.floor(Math.log10(target));
  return [1, 2, 2.5, 5, 10].map((step) => step * magnitude).find((step) => step >= target)!;
}

export function calculateCashFlow(budget: BudgetSnapshot, period: Period) {
  const end = budget.asOf ? Date.parse(`${budget.asOf}T00:00:00Z`) : null;
  const bucketCount = period === 30 ? 5 : 6;
  const bucketDays = period / bucketCount;
  const start = end === null ? null : end - (period - 1) * millisecondsPerDay;
  const buckets =
    start === null
      ? []
      : Array.from({ length: bucketCount }, (_, index) => ({
          start: dateAtOffset(start, index * bucketDays),
          end: dateAtOffset(start, (index + 1) * bucketDays - 1),
          incoming: 0,
          outgoing: 0,
        }));

  let incoming = 0;
  let outgoing = 0;

  if (start !== null && end !== null) {
    for (const transaction of budget.transactions) {
      if (transaction.pending || transaction.category === 'transfer') continue;

      const date = Date.parse(`${transaction.date}T00:00:00Z`);
      if (date < start || date > end) continue;

      const bucket = buckets[Math.floor((date - start) / (bucketDays * millisecondsPerDay))];
      if (transaction.amountMinor > 0) {
        bucket.incoming += transaction.amountMinor;
        incoming += transaction.amountMinor;
      } else {
        bucket.outgoing -= transaction.amountMinor;
        outgoing -= transaction.amountMinor;
      }
    }
  }

  const peak = Math.max(0, ...buckets.map((bucket) => Math.max(bucket.incoming, bucket.outgoing)));
  const step = axisStep(peak);

  return {
    incoming,
    outgoing,
    buckets,
    peak,
    scale: step * axisDivisions,
    ticks: Array.from({ length: axisDivisions + 1 }, (_, index) => (axisDivisions - index) * step),
  };
}
