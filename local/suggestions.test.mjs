import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestFromHistory } from '../src/app/data/category-suggestions.ts';
import { defaults } from './categories.mjs';

const target = {
  description: 'Café du Coin',
  amountMinor: -600,
  approved: false,
  category: 'other',
  suggestion: 'other',
  accountId: 'a',
};
const approved = { ...target, description: 'CAFE  DU-COIN', approved: true, category: 'dining' };
test('Revenus par défaut pour les entrées positives, sans approbation automatique', () => {
  for (const category of ['other', 'transfer', 'shopping']) {
    const credit = { ...target, amountMinor: 600, category, suggestion: category };
    const result = suggestion([], credit);
    assert.equal(result.category, 'income');
    assert.equal(result.suggestion, 'income');
    assert.equal(result.approved, false);
    assert.ok(!result.fromHistory);
  }
  assert.equal(suggestion([], { ...target, amountMinor: 0 }).category, 'other');
  assert.equal(suggestion([]), target);
});
test('Les choix personnels et l’archivage priment sur Revenus', () => {
  const credit = { ...target, amountMinor: 600 };
  const saved = { ...credit, approved: true, category: 'transfer' };
  assert.equal(suggestion([], saved), saved);
  assert.equal(suggestion([saved], credit).category, 'transfer');
  assert.equal(suggestion([saved, { ...saved, category: 'other' }], credit).category, 'income');
  assert.equal(suggestion([], credit, { ...defaults, income: { archived: true } }), credit);
});
function suggestion(history, transaction = target, catalog = defaults) {
  return suggestFromHistory({ transactions: [...history, transaction] }, catalog).transactions.at(
    -1,
  );
}
test('Une approbation suffit sans approbation automatique ni modification de l’historique', () => {
  const result = suggestion([approved]);
  assert.equal(result.suggestion, 'dining');
  assert.equal(result.category, 'dining');
  assert.equal(result.fromHistory, true);
  assert.equal(result.approved, false);
  assert.equal(suggestion([result]), target);
  assert.equal(suggestion([approved], { ...target, approved: true }).category, 'other');
  assert.equal(
    suggestion([{ ...approved, category: 'custom' }], target, {
      ...defaults,
      custom: { label: 'Café' },
    }).category,
    'custom',
  );
});
test('Une majorité stricte est requise, les catégories archivées sont ignorées', () => {
  const alternative = { ...approved, category: 'bills' };
  assert.equal(suggestion([approved, alternative]), target);
  assert.equal(suggestion([approved, alternative, approved]).category, 'dining');
  assert.equal(suggestion([approved], target, { ...defaults, dining: { archived: true } }), target);
});
test('Les autres libellés, remboursements et virements distincts ne se mélangent pas', () => {
  assert.equal(suggestion([{ ...approved, amountMinor: 600 }]), target);
  assert.equal(suggestion([{ ...approved, description: 'Café du Coin 2' }]), target);
  assert.equal(suggestion([{ ...approved, suggestion: 'transfer' }]), target);
  const transfer = { ...target, suggestion: 'transfer', category: 'transfer' };
  assert.equal(
    suggestion([{ ...approved, suggestion: 'transfer', accountId: 'b' }], transfer),
    transfer,
  );
});
