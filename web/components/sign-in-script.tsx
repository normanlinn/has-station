'use client';

import { useEffect } from 'react';

const source = '/station-assets/login.js?v=20261130-verification-code';
const checking = 'Checking sign-in…';

/**
 * Starts the current, tested sign-in script once React has finished with the page, and shows its progress
 * on the button. How people sign in is not changed here.
 */
export function SignInScript() {
  useEffect(() => {
    if (!document.querySelector('script[data-sign-in]')) {
      const script = document.createElement('script');
      script.type = 'module';
      script.src = source;
      script.dataset.signIn = '';
      script.addEventListener('error', () => {
        const status = document.getElementById('has-login-status');
        if (status) {
          status.textContent = 'Unable to connect. Please reload and try again.';
          status.classList.add('has-login-error');
        }
      });
      document.head.append(script);
    }

    const button = document.getElementById('has-signin');
    const status = document.getElementById('has-login-status');
    if (!button || !status) return;

    let closing = 0;
    const show = (busy: boolean) => {
      document.documentElement.classList.toggle('is-signing', busy);
      if (busy) {
        window.clearTimeout(closing);
        button.classList.remove('is-stopped');
        button.classList.add('is-working');
        button.setAttribute('aria-busy', 'true');
        return;
      }
      button.removeAttribute('aria-busy');
      if (!button.classList.contains('is-working') || button.classList.contains('is-stopped')) return;
      // It fades from where it was: only the page opening means that signing in worked.
      button.style.setProperty('--reached', getComputedStyle(button, '::after').clipPath);
      button.classList.add('is-stopped');
      closing = window.setTimeout(() => button.classList.remove('is-working', 'is-stopped'), 320);
    };
    const update = () => show(status.textContent?.trim() === checking);
    const returned = (event: PageTransitionEvent) => {
      if (event.persisted) show(false);
    };

    const observer = new MutationObserver(update);
    observer.observe(status, { childList: true, characterData: true, subtree: true });
    window.addEventListener('pageshow', returned);
    update();
    return () => {
      observer.disconnect();
      window.clearTimeout(closing);
      window.removeEventListener('pageshow', returned);
    };
  }, []);

  return null;
}
