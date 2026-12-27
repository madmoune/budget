import test from 'node:test';
import assert from 'node:assert/strict';
import { setSplits, defaults, changeCategory } from './categories.mjs';
import { calculateCashFlow } from '../src/app/data/cash-flow.ts';
import { syncItem } from './plaid.mjs';

const catalog = { ...defaults, maison: { label: 'Maison' } };
const t = { date: '2026-12-15', amountMinor: -20000, category: 'shopping' };
const items = [{ transactions: { t } }];
const parts = [
  { category: 'maison', amountMinor: 5000 },
  { category: 'groceries', amountMinor: 15000 },
];
const save = (splits, budgetMinor = 20000) =>
  setSplits(items, catalog, { id: 't', budgetMinor, splits });

test('Un seul achat, deux catégories et un seul débit', () => {
  const result = save(parts);
  const row = result[0].transactions.t;
  const flow = calculateCashFlow([row], '2026-12');
  assert.equal(flow.outgoing, 20000);
  assert.equal(flow.buckets[2].outgoing, 20000);
  assert.deepEqual(flow.breakdown, [
    { category: 'maison', amount: 5000, share: 25 },
    { category: 'groceries', amount: 15000, share: 75 },
  ]);
  assert.throws(() => changeCategory(catalog, result, { op: 'delete', id: 'maison' }));
});

test('Répartition exacte de la part personnelle seulement', () => {
  const row = save([parts[0], { category: 'groceries', amountMinor: 3000 }], 8000)[0].transactions
    .t;
  assert.equal(row.amountMinor, -20000);
  assert.equal(calculateCashFlow([row], '2026-12').outgoing, 8000);
  assert.throws(() => save(parts, 8000));
  assert.throws(() => save([parts[0], parts[0]], 10000));
  for (const category of ['transfer', 'absent'])
    assert.throws(() => save([parts[0], { ...parts[1], category }]));
  assert.throws(() =>
    save([
      { ...parts[0], amountMinor: -1 },
      { ...parts[1], amountMinor: 20001 },
    ]),
  );
});

test('La synchronisation conserve la répartition et signale une correction bancaire à approuver', async () => {
  const sync = (item, amount) =>
    syncItem(item, async (path) =>
      path === '/accounts/get'
        ? { accounts: [] }
        : {
            added: [],
            removed: [],
            modified: [{ transaction_id: 't', iso_currency_code: 'CAD', amount }],
          },
    );
  const same = await sync(save(parts)[0], 200);
  assert.deepEqual(same.transactions.t.splits, parts);
  const changed = await sync(same, 190);
  assert.equal(changed.transactions.t.approvedCategory, null);
  assert.equal(changed.transactions.t.splits, null);
});
