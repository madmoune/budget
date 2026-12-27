import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, changeCategory, review, setComment } from './categories.mjs';
import { snapshot, syncItem } from './plaid.mjs';

const initial = [
  {
    date: '2026-12-15',
    accounts: { a: { name: 'Test' } },
    transactions: { t: { accountId: 'a', category: 'groceries', pending: true } },
  },
];
test('Catégories par défaut, personnalisation et archivage', () => {
  assert.equal(Object.keys(defaults).length, 10);
  const catalog = changeCategory(defaults, initial, { op: 'create', label: '  Animaux ' });
  const id = Object.keys(catalog).at(-1);
  assert.throws(() => changeCategory(catalog, initial, { op: 'create', label: 'animaux' }));
  assert.throws(() => changeCategory(catalog, initial, { op: 'archive', id: 'transfer' }));
  assert.equal(snapshot(initial, catalog).budget.transactions.t.approved, false);
  const saved = review(initial, catalog, { id: 't', category: id });
  const renamed = changeCategory(catalog, saved, { op: 'rename', id, label: 'Vétérinaire' });
  assert.equal(renamed[id].label, 'Vétérinaire');
  const archived = changeCategory(renamed, saved, { op: 'archive', id });
  assert.equal(snapshot(saved, archived).budget.transactions.t.category, id);
  assert.throws(() => review(initial, archived, { id: 't', category: id }));
  const restored = changeCategory(archived, saved, { op: 'restore', id });
  assert.equal(restored[id].archived, false);
  assert.equal(restored[id].label, 'Vétérinaire');
  assert.equal(snapshot(saved, restored).budget.transactions.t.category, id);
  assert.doesNotThrow(() => review(initial, restored, { id: 't', category: id }));
  assert.throws(() => changeCategory(archived, saved, { op: 'delete', id }));
  const reset = review(saved, archived, { id: 't', category: null });
  assert.equal(snapshot(reset, archived).budget.transactions.t.category, 'groceries');
  assert.equal(changeCategory(archived, reset, { op: 'delete', id })[id], undefined);
});
test('Commentaire indépendant de la catégorie, modifiable et effaçable', () => {
  const items = setComment(initial, { id: 't', comment: '  Anniversaire  ' });
  assert.equal(snapshot(items).budget.transactions.t.approved, false);
  const approved = review(items, defaults, { id: 't', category: 'housing' });
  assert.equal(approved[0].transactions.t.comment, 'Anniversaire');
  const edited = setComment(approved, { id: 't', comment: 'Repas' });
  assert.equal(edited[0].transactions.t.comment, 'Repas');
  const cleared = setComment(edited, { id: 't', comment: '' });
  assert.equal(cleared[0].transactions.t.comment, '');
  assert.equal(cleared[0].transactions.t.approvedCategory, 'housing');
  assert.throws(() => setComment(items, { id: 't', comment: 'a'.repeat(501) }));
});
test('Approbation et commentaire préservés au remplacement puis à la modification', async () => {
  let [item] = review(setComment(initial, { id: 't', comment: 'Loyer' }), defaults, {
    id: 't',
    category: 'housing',
  });
  item.transactions.t.budgetMinor = 500;
  let page = 0;
  const tx = {
    account_id: 'a',
    transaction_id: 'posted',
    pending_transaction_id: 't',
    amount: 10,
    iso_currency_code: 'CAD',
    name: 'Test',
    date: '2026-12-15',
    pending: false,
  };
  const call = async (path) => {
    if (path === '/accounts/get')
      return {
        accounts: [
          {
            account_id: 'a',
            name: 'Test',
            type: 'depository',
            subtype: 'checking',
            balances: { current: 1, iso_currency_code: 'CAD' },
          },
        ],
      };
    page++;
    return {
      added: page === 2 ? [tx] : [],
      modified: page === 3 ? [{ ...tx, pending_transaction_id: null }] : [],
      removed: page === 1 ? [{ transaction_id: 't' }] : [],
      has_more: page === 1,
      next_cursor: String(page),
    };
  };
  item = await syncItem(item, call);
  item = await syncItem(item, call);
  const posted = snapshot([item], defaults).budget.transactions.posted;
  assert.equal(posted.budgetMinor, 500);
  assert.equal(posted.approved, true);
  assert.equal(posted.comment, 'Loyer');
  assert.equal(posted.category, 'housing');
  assert.equal(posted.suggestion, 'other');
});
