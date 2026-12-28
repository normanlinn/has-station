import type { Metadata } from 'next';
import { CounterTerminal } from '@/components/counter-terminal';
import { MouseDepth } from '@/components/mouse-depth';
import { SignInCard } from '@/components/sign-in-card';
import { SignInScript } from '@/components/sign-in-script';
import { StationClock } from '@/components/station-clock';
import './sign-in.css';

export const metadata: Metadata = {
  title: 'HAS-Station Sign in',
  description: 'Employee sign in for Hallmark Aviation Services.',
};

export default function SignInPage() {
  return (
    <div className="sign-in">
      <div className="scene" aria-hidden="true">
        <Hills />
        <StationClock />
        <CounterTerminal />
      </div>
      <SignInCard />
      <footer>Hallmark Aviation Services</footer>
      <MouseDepth />
      <SignInScript />
    </div>
  );
}

function Hills() {
  return (
    <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice">
      <defs>
        <linearGradient id="hill-far" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#f4f8fd" />
          <stop offset="1" stopColor="#cfdef2" />
        </linearGradient>
        <linearGradient id="hill-mid" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#e9f0fa" />
          <stop offset="1" stopColor="#bfd2ec" />
        </linearGradient>
        <linearGradient id="hill-near" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#d3e0f3" />
          <stop offset="1" stopColor="#f1f6fc" />
        </linearGradient>
      </defs>
      <path className="hill" fill="url(#hill-far)" d="M-80 640C220 520 480 700 800 640S1290 500 1520 590V960H-80z" />
      <path className="hill" fill="url(#hill-mid)" d="M-80 700C180 760 420 640 760 730S1260 800 1520 670V960H-80z" />
      <path className="hill" fill="url(#hill-near)" d="M-80 830C240 740 520 850 820 820S1300 730 1520 800V960H-80z" />
    </svg>
  );
}
