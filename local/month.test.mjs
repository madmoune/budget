import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCashFlow, monthlyOptions, offsetMonth } from '../src/app/data/cash-flow.ts';

test('Mois civil, dépenses ventilées et exclusion des opérations en attente et virements', () => {
  const rows = [
    ['2024-03-01', 100, 'income'],
    ['2024-02-29', -300, 'groceries'],
    ['2024-02-28', -100, 'dining'],
    ['2024-02-20', -100, 'groceries'],
    ['2024-02-09', -700, 'transfer'],
    ['2024-02-02', -800, 'dining', true],
    ['2024-02-01', 2500, 'income'],
    ['2024-01-31', -200, 'housing'],
  ].map(([date, amountMinor, category, pending = false]) => ({
    date,
    amountMinor,
    category,
    pending,
  }));
  const flow = calculateCashFlow(rows, '2024-02');
  assert.equal(flow.transactions.length, 6);
  assert.equal(flow.counted.length, 4);
  assert.equal(flow.incoming, 2500);
  assert.equal(flow.outgoing, 500);
  assert.deepEqual(flow.breakdown, [
    { category: 'groceries', amount: 400, share: 80 },
    { category: 'dining', amount: 100, share: 20 },
  ]);
  assert.equal(flow.buckets.at(-1).outgoing, 300);
  assert.equal(flow.buckets.at(-1).end, '2024-02-29');
  assert.equal(calculateCashFlow(rows, '2024-03').incoming, 100);
  assert.equal(calculateCashFlow(rows, '2024-01').outgoing, 200);
});
test('Navigation annuelle, historique complet et mois vides', () => {
  assert.equal(offsetMonth('2026-01', -1), '2025-12');
  assert.equal(offsetMonth('2025-12', 1), '2026-01');
  assert.equal(monthlyOptions('2026-12', '2025-01').length, 24);
  assert.equal(monthlyOptions('2026-12').length, 12);
  const empty = calculateCashFlow([], '2026-02');
  assert.deepEqual(empty.breakdown, []);
  assert.equal(empty.peak, 0);
  assert.equal(empty.buckets.at(-1).end, '2026-02-28');
});
