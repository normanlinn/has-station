import fs from 'node:fs';
import http from 'node:http';

export const REVIEW_CONFIG = '/etc/has-station/review-account.json';
export const REVIEW_PORT = 3001;

/** {email, uid} of the App Store review login. Without the file the review login is off. */
export function readReviewAccount(file = process.env.HAS_REVIEW_ACCOUNT_FILE || REVIEW_CONFIG) {
  let account;
  try { account = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  if (!/^[^\s@]+@[^\s@]+$/.test(account.email || '') || !account.uid) throw new Error('Invalid review account file');
  return { email: account.email.toLowerCase(), uid: account.uid };
}

// Not a check of who is calling: it only picks the server that then checks the token. A made-up token
// with this address reaches the sample data server, which refuses it, and never this server's data.
export function tokenEmail(authorization) {
  const payload = /^Bearer [^\s.]+\.([^\s.]+)\.[^\s.]*$/.exec(authorization || '')?.[1];
  try { return String(JSON.parse(Buffer.from(payload, 'base64url').toString()).email || '').toLowerCase(); }
  catch { return ''; }
}

/** Sends every request of the App Store review login to the sample data server (review-sandbox.js). */
export function createReviewProxy({ account = readReviewAccount(), port = REVIEW_PORT } = {}) {
  return (req, res, next) => {
    if (!account || tokenEmail(req.get('Authorization')) !== account.email) return next();
    // Signing in with Face ID starts without a token, so it would reach this server, where the review login doesn't exist.
    if (/^\/auth-api\/(?:device\/)?register\//.test(req.path)) return res.status(403).json({ error: 'Face ID can\'t be added to the review account. Sign in with the password.' });
    const target = http.request({ host: '127.0.0.1', port, method: req.method, path: req.originalUrl, headers: req.headers }, reply => {
      res.writeHead(reply.statusCode, reply.headers);
      reply.pipe(res);
    });
    target.on('error', () => { if (res.headersSent) res.destroy(); else res.status(503).json({ error: 'The review service is starting. Please try again in a minute.' }); });
    res.on('close', () => target.destroy());
    req.pipe(target);
  };
}
