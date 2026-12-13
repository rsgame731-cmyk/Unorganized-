/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {FormEvent, useEffect, useRef, useState} from 'react';
import {MidnightBgm} from './audio/bgm';

const TARGET_DROP_DATE = '2027-01-05T23:59:00';

interface LiveClockState {
  hours: string;
  minutes: string;
  period: 'AM' | 'PM';
}

interface CountdownState {
  days: string;
  hours: string;
  minutes: string;
  seconds: string;
}

function pad(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

function getLiveClock(): LiveClockState {
  const now = new Date();
  const hours24 = now.getHours();
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;

  return {
    hours: pad(hours12),
    minutes: pad(now.getMinutes()),
    period,
  };
}

function computeCountdown(targetMs: number): CountdownState {
  const diff = targetMs - Date.now();
  if (!Number.isFinite(targetMs) || diff <= 0) {
    return {
      days: '00',
      hours: '00',
      minutes: '00',
      seconds: '00',
    };
  }

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    days: pad(days),
    hours: pad(hours),
    minutes: pad(minutes),
    seconds: pad(seconds),
  };
}

export default function App() {
  const targetMs = new Date(TARGET_DROP_DATE).getTime();
  const [clock, setClock] = useState<LiveClockState>(() => getLiveClock());
  const [countdown, setCountdown] = useState<CountdownState>(() => computeCountdown(targetMs));
  const [email, setEmail] = useState('');
  const [signupSubmitted, setSignupSubmitted] = useState(false);
  const [signupError, setSignupError] = useState<string | null>(null);
  const [ownerPassword, setOwnerPassword] = useState('');
  const [ownerError, setOwnerError] = useState<string | null>(null);
  const [bgmPlaying, setBgmPlaying] = useState(false);

  const bgmRef = useRef<MidnightBgm | null>(null);
  const bgmBtnRef = useRef<HTMLButtonElement | null>(null);
  const userMutedRef = useRef(false);
  const wasPlayingBeforeHideRef = useRef(false);

  useEffect(() => {
    setClock(getLiveClock());
    setCountdown(computeCountdown(targetMs));

    const timerId = window.setInterval(() => {
      setClock(getLiveClock());
      setCountdown(computeCountdown(targetMs));
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [targetMs]);

  useEffect(() => {
    const bgm = new MidnightBgm();
    bgmRef.current = bgm;

    const handleFirstGesture = (event: Event) => {
      if (userMutedRef.current || bgm.isPlaying()) return;
      if (bgmBtnRef.current && event.target instanceof Node && bgmBtnRef.current.contains(event.target)) {
        return;
      }
      void bgm.start().then((started) => {
        if (started) {
          setBgmPlaying(true);
          document.removeEventListener('pointerdown', handleFirstGesture);
          document.removeEventListener('keydown', handleFirstGesture);
        }
      });
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (bgm.isPlaying()) {
          wasPlayingBeforeHideRef.current = true;
          bgm.stop();
          setBgmPlaying(false);
        }
      } else if (wasPlayingBeforeHideRef.current && !userMutedRef.current) {
        wasPlayingBeforeHideRef.current = false;
        void bgm.start().then((started) => {
          if (started) {
            setBgmPlaying(true);
          }
        });
      }
    };

    document.addEventListener('pointerdown', handleFirstGesture);
    document.addEventListener('keydown', handleFirstGesture);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('pointerdown', handleFirstGesture);
      document.removeEventListener('keydown', handleFirstGesture);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      bgm.dispose();
      bgmRef.current = null;
    };
  }, []);

  async function handleBgmToggle() {
    const bgm = bgmRef.current;
    if (!bgm) return;
    if (bgm.isPlaying()) {
      userMutedRef.current = true;
      bgm.stop();
      setBgmPlaying(false);
    } else {
      userMutedRef.current = false;
      const started = await bgm.start();
      setBgmPlaying(started);
    }
  }

  function handleSignupSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setSignupError('Please enter a valid email address.');
      setSignupSubmitted(false);
      return;
    }
    setSignupError(null);
    setSignupSubmitted(true);
  }

  function handleOwnerSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ownerPassword.trim()) {
      setOwnerError('Please enter the store password.');
      return;
    }
    setOwnerError('Storefront password authentication runs when hosted on Shopify.');
  }

  const currentYear = new Date().getFullYear();

  return (
    <>
      <div className="scanlines" aria-hidden="true" />

      <header className="hud">
        <div className="hud__inner">
          <span>
            TIME: {clock.hours}
            <span className="hud__colon">:</span>
            {clock.minutes} {clock.period}
          </span>
          <span>
            DROP: <span className="hud__soon">SOON</span>
          </span>
        </div>
      </header>

      <main className="page">
        <div className="bgm-bar">
          <button
            ref={bgmBtnRef}
            type="button"
            className="bgm-toggle"
            aria-pressed={bgmPlaying}
            aria-label="Toggle background music"
            onClick={handleBgmToggle}
          >
            {bgmPlaying ? 'BGM: ON' : 'BGM: OFF'}
          </button>
        </div>

        <section className="hero" aria-label="Unorganized Genius">
          <h1 className="sr-only">Unorganized Genius</h1>
          <div className="hero__media">
            <img
              className="hero__img"
              src="/assets/hero.webp"
              alt="Unorganized Genius character lounging on a blue beanbag surrounded by papers, laptop, pizza box, and a clock nearing 11:59"
              width={1120}
              height={1024}
              loading="eager"
            />
          </div>
          <p className="hero__tagline">Chaos all week. Genius at the deadline.</p>
        </section>

        <section className="countdown" aria-label="Countdown to drop">
          <div className="countdown__box">
            <span className="countdown__num">{countdown.days}</span>
            <span className="countdown__label">DAYS</span>
          </div>
          <div className="countdown__box">
            <span className="countdown__num">{countdown.hours}</span>
            <span className="countdown__label">HRS</span>
          </div>
          <div className="countdown__box">
            <span className="countdown__num">{countdown.minutes}</span>
            <span className="countdown__label">MIN</span>
          </div>
          <div className="countdown__box">
            <span className="countdown__num">{countdown.seconds}</span>
            <span className="countdown__label">SEC</span>
          </div>
        </section>

        <section className="panel" aria-labelledby="waitlist-heading">
          <h2 id="waitlist-heading" className="panel__title">
            JOIN THE LAST-MINUTE LIST
          </h2>
          <p className="panel__copy">We email you once, when the drop goes live.</p>

          <form className="signup" onSubmit={handleSignupSubmit} noValidate>
            {signupSubmitted && (
              <p className="signup__success" role="status">
                You’re on the list. See you at 11:59.
              </p>
            )}

            {signupError && (
              <div className="form__errors" role="alert">
                {signupError}
              </div>
            )}

            <input type="hidden" name="contact[tags]" value="prospect, password page, waitlist" />

            <div className="field">
              <label className="field__label" htmlFor="signup-email">
                EMAIL ADDRESS
              </label>
              <input
                id="signup-email"
                className="field__input"
                type="email"
                name="contact[email]"
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="off"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-invalid={signupError ? true : undefined}
              />
            </div>

            <button className="signup__submit" type="submit">
              JOIN THE LIST
            </button>
          </form>
        </section>

        <section className="drop-section" aria-labelledby="first-drop-heading">
          <div>
            <h2 id="first-drop-heading" className="section__title">
              FIRST DROP
            </h2>
            <p className="section__copy">The black hoodie. Front and back.</p>
          </div>

          <div className="drop-grid">
            <figure className="drop-card">
              <img
                className="drop-card__img"
                src="/assets/hoodie-front.webp"
                alt="Unorganized Genius black hoodie front view with Unorganized Since Last Minute graphic"
                width={900}
                height={1125}
                loading="lazy"
              />
              <figcaption className="drop-card__caption">FRONT</figcaption>
            </figure>

            <figure className="drop-card">
              <img
                className="drop-card__img"
                src="/assets/hoodie-back.webp"
                alt="Unorganized Genius black hoodie back view with character graphic and Unorganized wordmark"
                width={900}
                height={1125}
                loading="lazy"
              />
              <figcaption className="drop-card__caption">BACK</figcaption>
            </figure>
          </div>
        </section>

        <footer className="footer">
          <img
            className="footer__logo"
            src="/assets/logo-circle.webp"
            alt="Unorganized Genius circular 11:59 logo"
            width={72}
            height={72}
            loading="lazy"
          />

          <a
            className="footer__link"
            href="https://www.instagram.com/unorganized.genius/"
            target="_blank"
            rel="noopener noreferrer"
          >
            @unorganized.genius
          </a>

          <p className="footer__copy">&copy; {currentYear} UNORGANIZED GENIUS. ALL RIGHTS RESERVED.</p>

          <details className="owner-details">
            <summary className="owner-details__summary">Store owner?</summary>
            <div className="owner-details__body">
              <form className="owner" onSubmit={handleOwnerSubmit} noValidate>
                {ownerError && (
                  <div className="form__errors" role="alert">
                    {ownerError}
                  </div>
                )}

                <div className="field">
                  <label className="field__label" htmlFor="owner-password">
                    STORE PASSWORD
                  </label>
                  <input
                    id="owner-password"
                    className="field__input"
                    type="password"
                    name="password"
                    autoComplete="current-password"
                    required
                    value={ownerPassword}
                    onChange={(event) => setOwnerPassword(event.target.value)}
                    aria-invalid={ownerError ? true : undefined}
                  />
                </div>

                <button className="owner__submit" type="submit">
                  ENTER
                </button>
              </form>
            </div>
          </details>
        </footer>
      </main>
    </>
  );
}
