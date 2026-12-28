import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import express from 'express';
import Database from 'better-sqlite3';
import { createReviewProxy, readReviewAccount, tokenEmail } from '../server/review-proxy.js';

const token = email => 'Bearer h.' + Buffer.from(JSON.stringify({ email })).toString('base64url') + '.s';
const listen = async (t, app) => { const server = http.createServer(app).listen(0, '127.0.0.1'); await new Promise(done => server.once('listening', done)); t.after(() => { server.closeAllConnections(); server.close(); }); return server.address().port; };

async function setup(t, account = { email: 'review@example.com', uid: 'r' }) {
  const sample = express();
  sample.use(express.json({ limit: '12mb' }));
  sample.get('/stream-api', (req, res) => { res.set('Content-Type', 'text/event-stream'); res.write('data: first\n\n'); });
  sample.use((req, res) => res.status(201).cookie('a', '1').cookie('b', '2').json({ from: 'sample', url: req.originalUrl, size: JSON.stringify(req.body || {}).length }));
  const app = express();
  app.use(createReviewProxy({ account, port: await listen(t, sample) }));
  app.use(express.json({ limit: '12mb' }));
  app.use((req, res) => res.json({ from: 'live' }));
  return 'http://127.0.0.1:' + await listen(t, app);
}

test('only the review login goes to the sample data', async t => {
  const base = await setup(t), get = async headers => (await (await fetch(base + '/x-api?a=1', { headers })).json()).from;
  assert.equal(await get({ Authorization: token('Review@example.com') }), 'sample');
  assert.equal(await get({ Authorization: token('someone@example.com') }), 'live');
  assert.equal(await get({}), 'live');
  assert.equal(await get({ Authorization: 'Bearer broken' }), 'live');
  assert.equal((await fetch(base + '/auth-api/register/options', { method: 'POST', headers: { Authorization: token('review@example.com') } })).status, 403);
});

test('bodies, cookies, status and streams pass through', async t => {
  const base = await setup(t), headers = { Authorization: token('review@example.com'), 'Content-Type': 'application/json' };
  const reply = await fetch(base + '/photo-api?x=1', { method: 'POST', headers, body: JSON.stringify({ photo: 'p'.repeat(1500000) }) });
  assert.equal(reply.status, 201);
  assert.equal(reply.headers.getSetCookie().length, 2);
  assert.deepEqual(await reply.json(), { from: 'sample', url: '/photo-api?x=1', size: 1500012 });
  const stream = await fetch(base + '/stream-api', { headers }), { value } = await stream.body.getReader().read();
  assert.equal(new TextDecoder().decode(value), 'data: first\n\n');
});

test('without a review account file nothing is sent on, and a stopped sample server says so', async t => {
  assert.equal(readReviewAccount('/nonexistent/review-account.json'), null);
  const headers = { Authorization: token('review@example.com') };
  assert.equal((await (await fetch(await setup(t, null) + '/x-api', { headers })).json()).from, 'live');
  const app = express(); app.use(createReviewProxy({ account: { email: 'review@example.com', uid: 'r' }, port: 1 }));
  assert.equal((await fetch('http://127.0.0.1:' + await listen(t, app) + '/x-api', { headers })).status, 503);
  assert.equal(tokenEmail(undefined), '');
});

test('the sample data holds only made-up people, one made-up account and no real contact', t => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'has-review-')); t.after(() => fs.rmSync(data, { recursive: true, force: true }));
  // In a process of its own: it changes a module that other tests share.
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', `import {seedReviewData} from './server/review-data.js';import {createRequire} from 'node:module';
    seedReviewData({data:${JSON.stringify(data)},account:{email:'review@example.com',uid:'r'},now:new Date('2026-12-27T20:00:00Z')});
    const model=createRequire(process.cwd()+'/')('./migration-runtime/has/public/emergency-notification-model');console.log(JSON.stringify([model.calls,model.normalize({})]));`], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.doesNotMatch(run.stdout, /\d{3}-\d{3}-\d{4}/);
  const ep = new Database(path.join(data, 'EP.DB'), { readonly: true }), pbb = new Database(path.join(data, 'pbb.db'), { readonly: true }); t.after(() => { ep.close(); pbb.close(); });
  const people = JSON.parse(ep.prepare('SELECT data FROM pbb_employees').get().data).employees;
  assert.equal(people.length, 8);
  assert.ok(people.every(row => row.station === 'LAX' && row.account === 'XX' && !row.phone && !row.email));
  assert.deepEqual(people.map(row => row.loginId).filter(Boolean), ['review@example.com']);
  assert.deepEqual(ep.prepare('SELECT station,account FROM employee_account_groups').all(), [{ station: 'LAX', account: 'XX' }]);
  assert.equal(pbb.prepare('SELECT COUNT(*) n FROM has_pbb_records').get().n, 27);
  assert.equal(pbb.prepare("SELECT COUNT(*) n FROM has_pbb_records WHERE account<>'XX'").get().n, 0);
});
