import test from 'node:test';
import assert from 'node:assert/strict';
import { renameAccount, setHidden, snapshot, syncItem } from './plaid.mjs';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

test('Le nom personnalisé survit à la synchronisation et peut être retiré', async () => {
  const items = [{ accounts: { a: { name: 'Carte' } }, transactions: {} }];
  assert.throws(() => renameAccount(items, 'a', '   '));
  assert.throws(() => renameAccount(items, 'a', 'x'.repeat(61)));
  assert.throws(() => renameAccount(items, 'absent', 'Maison'));
  const [edited] = renameAccount(items, 'a', '  Épicerie  ');
  const synced = await syncItem(edited, async (path) =>
    path === '/accounts/get'
      ? {
          accounts: [
            {
              account_id: 'a',
              name: 'Carte Or',
              type: 'credit',
              subtype: 'credit card',
              balances: { iso_currency_code: 'CAD', current: 75 },
            },
          ],
        }
      : { added: [], modified: [], removed: [], has_more: false, next_cursor: 'end' },
  );
  const account = snapshot([synced]).budget.accounts.a;
  assert.equal(account.name, 'Épicerie');
  assert.equal(account.originalName, 'Carte Or');
  assert.equal(snapshot(renameAccount([synced], 'a', null)).budget.accounts.a.name, 'Carte Or');
});

test('Synchronisation paginée, correction, suppression et reprise', async () => {
  const item = {
    token: 'private',
    id: '1',
    name: 'Banque',
    cursor: 'start',
    transactions: { old: { accountId: 'a' } },
  };
  const account = {
    account_id: 'a',
    name: 'Carte',
    type: 'credit',
    subtype: 'credit card',
    balances: { iso_currency_code: 'CAD', current: 12.34, limit: 5000 },
  };
  const t = {
    account_id: 'a',
    transaction_id: 't',
    name: 'Marché',
    date: '2026-12-10',
    amount: 15,
    pending: false,
    iso_currency_code: 'CAD',
  };
  const cursors = [];
  const result = await syncItem(item, async (path, { cursor }) => {
    if (path === '/accounts/get')
      return {
        accounts: [
          account,
          { ...account, account_id: 'b', balances: { current: 20, iso_currency_code: 'USD' } },
          {
            ...account,
            account_id: 'c',
            type: 'loan',
            balances: { current: 400, iso_currency_code: 'CAD' },
          },
          {
            ...account,
            account_id: 'd',
            type: 'investment',
            balances: { current: null, iso_currency_code: 'CAD' },
          },
        ],
      };
    cursors.push(cursor);
    if (cursors.length === 2)
      throw Object.assign(Error(), { code: 'TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION' });
    if (cursor === 'start')
      return { added: [t], modified: [], removed: [], has_more: true, next_cursor: 'more' };
    return {
      added: [
        {
          ...t,
          transaction_id: 'p',
          amount: -20,
          personal_finance_category: { detailed: 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT' },
        },
      ],
      modified: [{ ...t, amount: 12.34 }],
      removed: [{ transaction_id: 'old' }],
      has_more: false,
      next_cursor: 'end',
    };
  });
  assert.deepEqual(cursors, ['start', 'more', 'start', 'more']);
  assert.equal(result.cursor, 'end');
  assert.equal(item.cursor, 'start');
  const view = snapshot([result]);
  assert.equal(view.budget.accounts.a.balanceMinor, -1234);
  assert.equal(view.budget.accounts.a.limitMinor, 500000);
  assert.equal(view.budget.accounts.b.limitMinor, null);
  assert.equal(view.budget.accounts.b.currency, 'USD');
  assert.equal(view.budget.accounts.c.balanceMinor, -40000);
  assert.equal(view.budget.accounts.d.balanceMinor, null);
  const hidden = setHidden([result], 'a', true);
  const again = await syncItem(hidden[0], async (path) =>
    path === '/accounts/get'
      ? { accounts: [account] }
      : { added: [], modified: [], removed: [], has_more: false, next_cursor: 'next' },
  );
  const masked = snapshot([again]);
  assert.equal(masked.hiddenAccounts[0].id, 'a');
  assert.deepEqual(masked.budget.accounts, {});
  assert.deepEqual(masked.budget.transactions, {});
  const restored = snapshot(setHidden([again], 'a', false));
  assert.equal(restored.budget.transactions.t.amountMinor, -1234);
  assert.equal(restored.budget.accounts.a.balanceMinor, -1234);
  assert.equal(view.budget.transactions.t.amountMinor, -1234);
  assert.equal(view.budget.transactions.old, undefined);
  assert.equal(view.budget.transactions.p.category, 'transfer');
  assert.equal(view.budget.transactions.p.amountMinor, 2000);
  assert.ok(!JSON.stringify(view).includes('private'));
});

test(
  'Coffre Windows et session HTTP locale',
  { skip: process.platform !== 'win32', timeout: 20000 },
  async (ctx) => {
    const root = mkdtempSync(join(tmpdir(), 'budget-test-'));
    const folder = join(root, 'BudgetPlaid');
    mkdirSync(folder);
    const original = process.env.LOCALAPPDATA;
    process.env.LOCALAPPDATA = root;
    ctx.after(() => {
      process.env.LOCALAPPDATA = original;
      rmSync(root, { recursive: true, force: true });
    });
    const vault = await import('./vault.mjs');
    vault.save('config.bin', { mode: 'sandbox', secret: 'secret-de-test', client_id: 'test' });
    assert.ok(!readFileSync(join(folder, 'config.bin')).includes('secret-de-test'));
    vault.save('sandbox.bin', {
      user: 'test',
      items: [
        {
          id: 'i',
          date: '2026-12-15',
          accounts: { a: { name: 'Carte' } },
          transactions: { t: { accountId: 'a', category: 'other', amountMinor: -16000 } },
        },
      ],
    });
    const server = spawn(process.execPath, ['local/server.mjs'], {
      windowsHide: true,
      env: { ...process.env, BUDGET_TEST_PORT: '14287' },
    });
    ctx.after(() => server.kill());
    let output = '';
    for await (const chunk of server.stdout) {
      output += chunk;
      if (/session=[a-f0-9-]{36}/.test(output)) break;
    }
    const origin = 'http://127.0.0.1:14287';
    const key = output.match(/session=([a-f0-9-]{36})/)?.[1];
    assert.ok(key);
    const request = (originHeader, token) =>
      fetch(origin + '/api/status', {
        method: 'POST',
        headers: { origin: originHeader, authorization: 'Bearer ' + token },
        body: '{}',
      });
    assert.equal((await request(origin, 'wrong')).status, 403);
    assert.equal((await request('https://example.org', key)).status, 403);
    const data = await (await request(origin, key)).json();
    assert.equal(data.mode, 'sandbox');
    assert.equal(data.budget.accounts.a.name, 'Carte');
    const response = await fetch(origin + '/api/rename', {
      method: 'POST',
      headers: { origin, authorization: 'Bearer ' + key },
      body: JSON.stringify({ id: 'a', name: 'Essence' }),
    });
    assert.equal((await response.json()).budget.accounts.a.name, 'Essence');
    assert.equal(vault.load('sandbox.bin').items[0].names.a, 'Essence');
    assert.ok(!JSON.stringify(data).includes('secret-de-test'));
    assert.deepEqual(await (await fetch(origin + '/budget-config.json')).json(), {
      local: true,
      comments: true,
      budgetShare: true,
      splits: true,
    });
    const share = await fetch(origin + '/api/budget-share', {
      method: 'POST',
      headers: { origin, authorization: 'Bearer ' + key },
      body: JSON.stringify({ id: 't', budgetMinor: 8000 }),
    });
    assert.equal((await share.json()).budget.transactions.t.budgetMinor, 8000);
    assert.equal(vault.load('sandbox.bin').items[0].transactions.t.budgetMinor, 8000);
    const comment = await fetch(origin + '/api/comment', {
      method: 'POST',
      headers: { origin, authorization: 'Bearer ' + key },
      body: JSON.stringify({ id: 't', comment: 'Test de sauvegarde' }),
    });
    assert.equal(comment.status, 200);
    assert.equal((await comment.json()).budget.transactions.t.comment, 'Test de sauvegarde');
    assert.equal(vault.load('sandbox.bin').items[0].transactions.t.comment, 'Test de sauvegarde');
    assert.equal((await fetch(origin + '/config.bin')).status, 404);
    const session = vault.load('session-14287.bin');
    assert.equal(session.instance, await (await fetch(origin + '/instance')).text());
    assert.equal(session.session, key);
    const exited = once(server, 'exit');
    const quit = await fetch(origin + '/api/quit', {
      method: 'POST',
      headers: { origin, authorization: 'Bearer ' + key },
      body: '{}',
    });
    assert.equal(quit.status, 204);
    await exited;
  },
);
