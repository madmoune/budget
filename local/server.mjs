import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { load, save } from './vault.mjs';
import { changeAlert, listAlerts } from './alerts.mjs';
import {
  defaults,
  changeCategory,
  review,
  setComment,
  setBudgetShare,
  setSplits,
} from './categories.mjs';
import { renameAccount, setHidden, snapshot, syncItem } from './plaid.mjs';

const config = load('config.bin');
if (!config) {
  console.error('Lancez d’abord npm run plaid:config dans votre terminal Windows.');
  process.exit(1);
}
const { mode, client_id, secret } = config;
if (!['production', 'sandbox'].includes(mode)) throw Error('Environnement invalide.');
const file = mode + '.bin';
const db = load(file, { user: randomUUID(), items: [] });
db.catalog ??= defaults;
const port = Number(process.env.BUDGET_TEST_PORT || 4287);
const host = '127.0.0.1:' + port;
// Only a live upgrade initiated by the launcher keeps existing browser tabs signed in.
// A normal launch (including after Quitter) always creates a fresh session.
const resume = process.argv.find((arg) => arg.startsWith('--resume='))?.slice(9);
const previous =
  resume && process.argv.includes('--desktop') ? load('session-' + port + '.bin') : null;
const session = previous && previous.instance === resume ? previous.session : randomUUID();
const instance = randomUUID();
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
};

async function call(path, params) {
  const response = await fetch('https://' + mode + '.plaid.com' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Plaid-Version': '2020-09-14' },
    body: JSON.stringify({ client_id, secret, ...params }),
    signal: AbortSignal.timeout(60000),
    redirect: 'error',
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(Error(), { code: data.error_code });
  return data;
}
function commit(items, catalog = db.catalog) {
  save(file, { user: db.user, items, catalog });
  db.catalog = catalog;
  db.items = items;
}
async function action(path, body) {
  const item = db.items.find((i) => i.id === body.id);
  const errors = [];
  switch (path) {
    case '/api/status':
      break;
    case '/api/category':
      commit(db.items, changeCategory(db.catalog, db.items, body));
      break;
    case '/api/splits':
      commit(setSplits(db.items, db.catalog, body));
      break;
    case '/api/budget-share':
      commit(setBudgetShare(db.items, body));
      break;
    case '/api/comment':
      commit(setComment(db.items, body));
      break;
    case '/api/review':
      commit(review(db.items, db.catalog, body));
      break;
    case '/api/alert':
      commit(changeAlert(db.items, body));
      break;
    case '/api/visibility':
      commit(setHidden(db.items, body.id, body.hidden));
      break;
    case '/api/rename':
      commit(renameAccount(db.items, body.id, body.name));
      break;
    case '/api/link': {
      if (body.id && !item) throw Error();
      const result = await call('/link/token/create', {
        client_name: 'Budget',
        language: 'fr',
        country_codes: ['CA'],
        user: { client_user_id: db.user },
        ...(item ? { access_token: item.token } : { products: ['transactions'] }),
      });
      return { token: result.link_token };
    }
    case '/api/exchange': {
      const { access_token } = await call('/item/public_token/exchange', {
        public_token: body.token,
      });
      commit([
        ...db.items,
        {
          id: randomUUID(),
          token: access_token,
          name: String(body.name || 'Institution').slice(0, 120),
          accounts: {},
          transactions: {},
        },
      ]);
      break;
    }
    case '/api/remove':
      if (!item) throw Error();
      await call('/item/remove', { access_token: item.token });
      commit(db.items.filter((i) => i !== item));
      break;
    case '/api/sync': {
      const updated = [];
      for (const i of db.items) {
        try {
          updated.push(await syncItem(i, call));
        } catch (error) {
          updated.push(i);
          errors.push(
            i.name +
              ' • ' +
              (error.code === 'ITEM_LOGIN_REQUIRED'
                ? 'Reconnectez l’institution.'
                : 'Synchronisation impossible. Réessayez plus tard.'),
          );
        }
      }
      if (updated.length) commit(updated);
      break;
    }
    default:
      throw Error();
  }
  return {
    mode,
    catalog: db.catalog,
    ...snapshot(db.items, db.catalog),
    alerts: listAlerts(db.items),
    errors,
  };
}
let busy = false;
const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const path = req.url;
  if (req.headers.host !== host) return res.writeHead(403).end();
  if (req.method === 'GET') {
    if (path === '/instance')
      return res.writeHead(200, { 'Content-Type': 'text/plain' }).end(instance);
    if (path === '/budget-config.json')
      return res
        .writeHead(200, { 'Content-Type': 'application/json' })
        .end('{"local":true,"comments":true,"budgetShare":true,"splits":true}');
    const asset = path === '/' ? '/index.html' : path;
    const type = types[extname(asset)];
    if (type && /^\/(media\/)?[\w.-]+$/.test(asset)) {
      try {
        const content = await readFile('dist/budget/browser' + asset);
        return res.writeHead(200, { 'Content-Type': type }).end(content);
      } catch {}
    }
    return res.writeHead(404).end();
  }
  if (
    req.method !== 'POST' ||
    req.headers.origin !== 'http://' + host ||
    req.headers.authorization !== 'Bearer ' + session
  )
    return res.writeHead(403).end();
  // Opening a second tab can read the last committed snapshot during a sync.
  if (path === '/api/status')
    return res
      .writeHead(200, { 'Content-Type': 'application/json' })
      .end(JSON.stringify(await action(path, {})));
  if (busy) return res.writeHead(409).end();
  if (path === '/api/quit') {
    res.writeHead(204, { Connection: 'close' }).end();
    server.close();
    return;
  }
  busy = true;
  try {
    let raw = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > (path === '/api/splits' ? 65536 : 4096)) throw Error();
    }
    const result = await action(path, JSON.parse(raw));
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result));
  } catch (error) {
    const code = /^[A-Z_]+$/.test(error.code || '') ? error.code : 'LOCAL_ERROR';
    res.writeHead(502).end(code);
  } finally {
    busy = false;
  }
}).listen(port, '127.0.0.1', () => {
  save('session-' + port + '.bin', { instance, session });
  if (process.argv.includes('--desktop')) return;
  console.log('Budget • ' + mode + ' • Ouvrez ce lien privé dans votre navigateur :');
  console.log('http://' + host + '/#session=' + session);
  console.log('Ctrl+C pour arrêter le serveur.');
});
