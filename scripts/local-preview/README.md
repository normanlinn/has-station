# Local preview

Runs the real site on your own computer with made-up people, flights and checklists.

```bash
npm ci
npm run preview:local
```

Open http://localhost:3000 and choose a sample person. To start again with fresh data, run `npm run preview:local -- --reset`.

- Sign-in is replaced by the list of sample people.
- The server cannot connect to anything outside this computer: no Firebase, Gmail, Discord or production data. Emails and notifications are not sent.
- Data is kept in `data/local-preview`, which Git ignores.
- It refuses to start under `/var/www` or with `NODE_ENV=production`. Never run it on the live server.
