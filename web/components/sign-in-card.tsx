import Image from 'next/image';
import logo from '@/app/sign-in/hallmark-logo.png';

/**
 * The form itself. The current sign-in script finds these fields by id and adds the passkey button and
 * its follow-up steps, so the ids must stay, and this must stay a server component: React never redraws it.
 */
export function SignInCard() {
  return (
    <div className="shell">
      <header>
        <Image src={logo} alt="Hallmark Aviation Services" preload unoptimized />
      </header>
      <main>
        <section className="card" aria-labelledby="signin-title">
          <span className="eyebrow">EMPLOYEE PORTAL</span>
          <h1 id="signin-title">Sign in</h1>
          <form id="has-login-form">
            <div className="credentials">
              <label htmlFor="has-login-email">Email address</label>
              <input id="has-login-email" type="email" autoComplete="username" placeholder="Enter your email address" required maxLength={254} />
              <label htmlFor="has-login-password">Password</label>
              <div className="password">
                <input id="has-login-password" type="password" autoComplete="current-password" placeholder="Enter your password" required />
                <button type="button" id="toggle-password" aria-label="Show password" aria-pressed="false">
                  Show
                </button>
              </div>
            </div>
            <button type="submit" id="has-signin" disabled>
              Sign in
            </button>
            <p id="has-login-status" role="status" aria-live="polite">
              Connecting…
            </p>
          </form>
          <a id="cant-login-link" className="help" href="/cant-login">
            <span aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M4 13v-2a8 8 0 0 1 16 0v2M4 12H2v7h4v-7Zm16 0h2v7h-4v-7Zm0 7c0 3-3 3-6 3" />
              </svg>
            </span>
            <strong>Can&apos;t Login?</strong>
          </a>
          <p className="note">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="5" y="10" width="14" height="11" rx="2" />
              <path d="M8 10V7a4 4 0 0 1 8 0v3" />
            </svg>
            Company employee access
            <a href="/privacy">Privacy Notice</a>
          </p>
        </section>
      </main>
    </div>
  );
}
