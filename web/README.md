# HAS-Station in Next.js (trial)

The sign-in page, rebuilt with Next.js and TypeScript. Nothing in the current app is changed or replaced.

## Try it

1. Start the current app on port 3000. The easiest way is the sample-data preview from pull request #59: in a checkout of that branch, `npm ci`, then `npm run preview:local`
2. In this folder: `npm ci`, `npm run build`, `npm start`
3. Open http://localhost:3200

## How it works

- `/`, `/login`, `/login.html`, `/has-login` and `/has-login.html` open the new page.
- Every other address is passed on to the current server, so pages can move over one at a time.
- `HAS_STATION_ORIGIN` is the address of the current server. It is read when the app is built, so rebuild after changing it.
- Signing in still runs the current script, `/station-assets/login.js`, which finds the form by its ids. Passwords, passkeys and sessions work as before.

## Before using it on the live site

- Try password and passkey sign-in on a test server with a real test account.
- Decide where this app runs, and point the web server at it.
- Keep it behind the web server, which must send `X-Forwarded-For` and `X-Forwarded-Proto`. The current server's sign-in limits rely on them, and this app only answers on the same machine.
