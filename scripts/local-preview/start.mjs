// Runs the real server on this computer with sample data only: npm run preview:local (add -- --reset for fresh data).
// Sign-in is replaced by a page where you choose a sample person. Nothing can reach the internet from the server:
// no Firebase, Gmail, Discord or production data. Never use this on the live server.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { people, seed } from './sample-data.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
if (process.env.NODE_ENV === 'production' || root.startsWith('/var/www/')) throw new Error('The local preview must not run on the live server.');
const port = Number(process.env.PORT || 3000), data = path.join(root, 'data', 'local-preview');
if (process.argv.includes('--reset')) fs.rmSync(data, { recursive: true, force: true });
fs.mkdirSync(data, { recursive: true, mode: 0o700 });

// Outside connections fail at once.
const local = new Set(['localhost', '127.0.0.1', '::1']), connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const options = Array.isArray(args[0]) ? args[0][0] : typeof args[0] === 'object' ? args[0] : { port: args[0], host: typeof args[1] === 'string' ? args[1] : 'localhost' };
  if (options.path || local.has(options.host || 'localhost')) return connect.apply(this, args);
  process.nextTick(() => this.destroy(Object.assign(new Error('Local preview: outside connections are off.'), { code: 'ECONNREFUSED' })));
  return this;
};

// The Firebase admin package is replaced by a list of the sample people.
const stub = pathToFileURL(path.join(root, 'scripts/local-preview/firebase-admin.cjs')).href;
registerHooks({ resolve: (name, context, next) => name === 'firebase-admin/app' || name === 'firebase-admin/auth' ? { url: stub, format: 'commonjs', shortCircuit: true } : next(name, context) });

const file = (name, value) => { const target = path.join(data, name); fs.writeFileSync(target, JSON.stringify(value), { mode: 0o600 }); return target; };
for (const name of Object.keys(process.env)) if (/DISCORD|GMAIL|GOOGLE|FIREBASE|MUFC|APNS|VAPID|^PBB_|^HAS_/.test(name)) delete process.env[name];
Object.assign(process.env, {
  HOST: '127.0.0.1', PORT: String(port), PUBLIC_ORIGIN: 'http://localhost:' + port, HAS_DATA_DIR: data, HAS_EXTERNAL_NOTIFICATIONS: 'disabled',
  FIREBASE_WEB_CONFIG_PATH: file('firebase-web.json', { projectId: 'has-station', apiKey: 'local-preview', authDomain: 'localhost' }),
  GOOGLE_APPLICATION_CREDENTIALS: file('service-account.json', { client_email: 'preview@example.test', private_key: 'local-preview' }),
});
const { default: Database } = await import('better-sqlite3');
seed({ Database, data });

// Every request is signed in as the chosen person, with a passkey session that is always fresh.
const started = globalThis.localPreviewStarted = Math.floor(Date.now() / 1000), sessions = { db: null };
const cookieValue = (header, name) => new RegExp('(?:^|;\\s*)' + name + '=([^;]*)').exec(header || '')?.[1];
function keepSession(person) {
  sessions.db ||= new Database(path.join(data, 'passkeys.db'));
  const token = crypto.createHash('sha256').update('local-preview-' + person.id).digest('base64url'), now = Date.now(), id = crypto.createHash('sha256').update(token).digest('hex');
  sessions.db.prepare(`INSERT INTO passkey_sessions(id,uid,auth_time,kind,created,expires,last_activity,verified_at,factor) VALUES(?,?,?,'full',?,?,?,?,'passkey')
    ON CONFLICT(id) DO UPDATE SET auth_time=excluded.auth_time,expires=excluded.expires,last_activity=excluded.last_activity,verified_at=excluded.verified_at`).run(id, person.id, started, now, now + 3600000, now, now);
  return token;
}
let linked = false;
function linkPeople() {
  if (linked) return;
  const db = new Database(path.join(data, 'EP.DB'));
  for (const person of people) db.prepare('INSERT OR IGNORE INTO employee_accounts(uid,employee_id,provider,created_at) VALUES(?,?,?,?)').run(person.id, person.id, 'password', new Date().toISOString());
  db.close(); linked = true;
}
const browserSignIn = fs.readFileSync(path.join(root, 'scripts/local-preview/browser-sign-in.js'), 'utf8');
const chooser = () => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>HAS-Station local preview</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#eaf2fb;font:16px system-ui;color:#123}main{width:min(420px,90vw);background:#fff;border-radius:16px;padding:28px;box-shadow:0 12px 40px #1236}h1{font-size:22px;margin:0 0 6px}p{color:#456;margin:0 0 18px}a{display:block;padding:14px 16px;margin-top:10px;border:1px solid #c9d8ea;border-radius:10px;color:#0b5cad;text-decoration:none;font-weight:600}a small{display:block;color:#567;font-weight:400}a:hover,a:focus{background:#f1f7ff}</style>
<main><h1>HAS-Station local preview</h1><p>Sample data only. Choose who to view the site as.</p>${people.map(person => `<a href="/preview-as/${person.id}">${person.name}<small>${person.position} · ${person.station} / ${person.account}</small></a>`).join('')}</main></html>`;
const emit = http.Server.prototype.emit;
http.Server.prototype.emit = function (event, req, res) {
  if (event !== 'request') return emit.apply(this, arguments);
  const url = new URL(req.url, 'http://localhost'), chosen = people.find(person => person.id === url.pathname.replace('/preview-as/', ''));
  const page = (status, headers, body = '') => { res.writeHead(status, { 'Cache-Control': 'no-store', ...headers }); res.end(body); };
  if (url.pathname.startsWith('/preview-as/') && chosen) return page(302, { Location: '/home', 'Set-Cookie': 'local_preview=' + chosen.id + '; Path=/; SameSite=Lax; HttpOnly' });
  if (['/', '/login', '/login.html', '/has-login', '/has-login.html'].includes(url.pathname)) return page(200, { 'Content-Type': 'text/html; charset=utf-8' }, chooser());
  const person = people.find(item => item.id === cookieValue(req.headers.cookie, 'local_preview'));
  if (person) { linkPeople(); req.headers.cookie += '; __Host-has_passkey=' + keepSession(person); }
  if (url.pathname === '/__/firebase/init.js') {
    const end = res.end;
    res.end = function (body, ...rest) {
      const script = 'window.LOCAL_PREVIEW_PERSON=' + JSON.stringify(person ? { uid: person.id, email: person.loginId, displayName: person.name } : null) + ';\n' + browserSignIn + '\n' + (body || '');
      res.removeHeader('ETag'); res.setHeader('Content-Length', Buffer.byteLength(script));
      return end.call(this, script, ...rest);
    };
  }
  return emit.apply(this, arguments);
};
await import('../../server/station.js');
console.log('Local preview with sample data: http://localhost:' + port);
