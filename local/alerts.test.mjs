import test from 'node:test';
import assert from 'node:assert/strict';
import { changeAlert, listAlerts } from './alerts.mjs';
import { checkAlert, parseMinimum, torontoDate } from '../src/app/data/alerts.ts';

const base = [{ accounts: { a: { currency: 'CAD' }, b: { currency: 'USD' } }, date: '2027-01-01' }];
const body = { accountId: 'a', minimum: 208000, day: 1 };
test('Alerte mensuelle à Toronto, seuil strict et solde inconnu', () => {
  const [rule] = listAlerts(changeAlert(base, body));
  assert.equal(checkAlert(rule, 207999, '2027-01-01'), 'low');
  assert.equal(checkAlert(rule, 208000, '2027-01-01'), null);
  assert.equal(checkAlert(rule, 208001, '2027-01-01'), null);
  assert.equal(checkAlert(rule, null, '2027-01-01'), 'unknown');
  assert.equal(checkAlert(rule, 10, '2027-01-02'), null);
  assert.equal(checkAlert(rule, 10, '2027-02-01'), 'unknown');
  assert.equal(checkAlert({ ...rule, hidden: true }, 0, '2027-01-01'), null);
  assert.equal(torontoDate(new Date('2027-01-01T04:59:00Z')), '2026-12-31');
  assert.equal(torontoDate(new Date('2027-01-01T05:00:00Z')), '2027-01-01');
  for (const date of ['2028-02-29', '2027-02-28', '2027-04-30'])
    assert.equal(checkAlert({ ...rule, day: 31, date }, 1, date), 'low');
});
test('Création, modification et suppression sans doublon', () => {
  assert.equal(parseMinimum('2 080,50'), 208050);
  assert.equal(parseMinimum('2080.00'), 208000);
  for (const invalid of ['0', '-1', '2.003', '']) assert.equal(parseMinimum(invalid), null);
  const items = changeAlert(base, body);
  const [{ id }] = listAlerts(items);
  for (const patch of [
    {},
    { day: 32 },
    { day: 0 },
    { day: 1.2 },
    { accountId: 'b' },
    { minimum: -1 },
    { accountId: 'absent' },
  ])
    assert.throws(() => changeAlert(items, { ...body, ...patch }));
  const edited = changeAlert(items, { ...body, id, day: 3 });
  assert.equal(listAlerts(edited)[0].day, 3);
  assert.equal(listAlerts(changeAlert(edited, { id, remove: true })).length, 0);
});
