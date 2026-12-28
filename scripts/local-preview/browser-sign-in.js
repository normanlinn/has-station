// Replaces Firebase sign-in in the browser during the local preview.
(() => {
  const person = window.LOCAL_PREVIEW_PERSON, app = { name: '[DEFAULT]', options: {} };
  const token = person && 'local-preview.' + person.uid;
  const user = person && { ...person, emailVerified: true, isAnonymous: false, providerData: [{ providerId: 'password', email: person.email }], metadata: {}, getIdToken: async () => token, getIdTokenResult: async () => ({ token, claims: {} }), reload: async () => {} };
  const listen = callback => { let active = true; const send = typeof callback === 'function' ? callback : callback.next.bind(callback); setTimeout(() => { if (active) send(user); }); return () => { active = false; }; };
  const auth = { app, currentUser: user, onAuthStateChanged: listen, onIdTokenChanged: listen, setPersistence: async () => {}, authStateReady: async () => {}, signOut: async () => { location.href = '/has-login.html'; }, signInWithEmailAndPassword: async () => ({ user }), signInWithCustomToken: async () => ({ user }) };
  const authOf = () => auth; authOf.Auth = { Persistence: { LOCAL: 'local', SESSION: 'session', NONE: 'none' } };
  const messaging = () => { throw Error('Notifications are off in the local preview.'); }; messaging.isSupported = () => false;
  app.auth = authOf;
  // Some pages link to the live site by its full address. Keep those clicks in the preview.
  const keepLocal = event => {
    const link = event.target.closest?.('a[href]');
    if (link && /(^|\.)has-station\.com$/.test(link.hostname)) link.href = link.pathname + link.search + link.hash;
  };
  for (const type of ['click', 'auxclick']) window.addEventListener(type, keepLocal, true);
  window.firebase = { apps: [], initializeApp() { this.apps.push(app); return app; }, app: () => app, auth: authOf, messaging };
})();
