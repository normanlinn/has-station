// The App Store review login's own copy of HAS-STATION: the same code with made-up data in its own folder.
// It starts with none of the site's keys, so it can't send mail, push or Discord messages, or change a real login.
// The data is made again at every start. Run it with: pm2 start ecosystem.config.cjs --only has-review
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { readReviewAccount, REVIEW_PORT } from './review-proxy.js';
import { seedReviewData } from './review-data.js';

const account = readReviewAccount();
if (!account) throw new Error('No review account is set up');
const data = process.env.HAS_REVIEW_DATA_DIR || '/var/lib/has-station-review';
if (path.basename(data) !== 'has-station-review') throw new Error('The review data needs a folder of its own, named has-station-review');
const webConfig = process.env.FIREBASE_WEB_CONFIG_PATH || '/etc/has-station/firebase-web.json';
const none = path.join(data, 'none');

for (const name of Object.keys(process.env)) if (!['PATH', 'HOME', 'LANG', 'TZ', 'NODE_ENV', 'NODE_OPTIONS'].includes(name)) delete process.env[name];
// The folder itself stays: the service user may not make one in /var/lib.
fs.mkdirSync(data, { recursive: true, mode: 0o700 });
for (const name of fs.readdirSync(data)) fs.rmSync(path.join(data, name), { recursive: true, force: true });
// Google sign-in tokens are checked with Google's public keys. This key belongs to nobody and opens nothing.
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const credentials = path.join(data, 'no-access.json');
fs.writeFileSync(credentials, JSON.stringify({ type: 'service_account', project_id: 'has-station', client_email: 'review@invalid.invalid', private_key: privateKey }), { mode: 0o600 });
Object.assign(process.env, {
  HAS_REVIEW_SANDBOX: '1', HOST: '127.0.0.1', PORT: String(REVIEW_PORT), PUBLIC_ORIGIN: 'https://has-station.com',
  HAS_DATA_DIR: data, FIREBASE_WEB_CONFIG_PATH: webConfig, GOOGLE_APPLICATION_CREDENTIALS: credentials,
  HAS_PBB_GMAIL_CONFIG: none, HAS_APNS_KEY_DIR: none, SINGLE_LOGIN_PASSWORD_KEY_FILE: none, HAS_REVIEW_ACCOUNT_FILE: none,
});
seedReviewData({ data, account });
await import('./station.js');
