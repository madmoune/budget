import test from 'node:test';
import assert from 'node:assert/strict';
import { setBudgetShare } from './categories.mjs';
import { parseBudgetShare, shareInput } from '../src/app/data/budget-format.ts';
import { calculateCashFlow } from '../src/app/data/cash-flow.ts';

test('Saisie manuelle et partage au cent près', () => {
  assert.equal(shareInput(16000, 2), '80,00');
  assert.equal(shareInput(16000, 3), '53,33');
  assert.equal(shareInput(10001, 3), '33,34');
  for (const value of ['80', '80.00', '80,0']) assert.equal(parseBudgetShare(value, 16000), 8000);
  for (const value of ['', '-1', '160,01', '1.234'])
    assert.equal(parseBudgetShare(value, 16000), null);
});

test('Seule la part personnelle est comptée, avec exclusion et rétablissement possibles', () => {
  const t = { amountMinor: -16000, date: '2026-12-05', category: 'dining' };
  let items = [{ transactions: { t } }];
  function adjust(budgetMinor) {
    items = setBudgetShare(items, { id: 't', budgetMinor });
    return calculateCashFlow([items[0].transactions.t], '2026-12');
  }
  const flow = adjust(8000);
  assert.equal(flow.transactions[0].amountMinor, -16000);
  assert.equal(flow.outgoing, 8000);
  assert.equal(flow.buckets[0].outgoing, 8000);
  assert.equal(flow.breakdown[0].amount, 8000);
  assert.equal(adjust(0).breakdown.length, 0);
  assert.equal(adjust(16000).outgoing, 16000);
  assert.equal(items[0].transactions.t.budgetMinor, null);
  for (const invalid of [-1, 0.5, 16001, null, '80']) assert.throws(() => adjust(invalid));
  assert.throws(() =>
    setBudgetShare([{ transactions: { t: { amountMinor: 10 } } }], { id: 't', budgetMinor: 0 }),
  );
});
