import { createRoot } from 'react-dom/client';
import { useState, type CSSProperties, type FormEvent } from 'react';
import { AppleLogo, ArrowUp, ArrowUpRight, Check, Cookie, DeviceMobile, Laptop, Lightning, ShieldCheck, Sparkle } from '@phosphor-icons/react';
import icon from './assets/icon.png';
import { colors, type Rating } from './model';
import { LINKS } from './links';
import './ai-usage.css';

interface ProviderUsage {
  id: 'anthropic' | 'openai' | 'grok' | 'gemini';
  name: string;
  plan: string;
  fiveHourPct: number;
  fiveHourReset: string;
  weeklyPct: number;
  weeklyReset: string;
  tokensToday: string;
  bestFor: string;
  status: Rating;
}

const PROVIDERS: ProviderUsage[] = [
  {
    id: 'anthropic',
    name: 'Claude (Anthropic)',
    plan: 'Claude Max',
    fiveHourPct: 82,
    fiveHourReset: 'Resets in 1h 18m',
    weeklyPct: 64,
    weeklyReset: 'Resets Thu 9:00 AM',
    tokensToday: '1.42M tokens',
    bestFor: 'Deep coding & refactoring',
    status: 'Busy',
  },
  {
    id: 'openai',
    name: 'ChatGPT (OpenAI)',
    plan: 'ChatGPT Pro',
    fiveHourPct: 34,
    fiveHourReset: 'Resets in 3h 42m',
    weeklyPct: 28,
    weeklyReset: 'Resets Mon 12:00 AM',
    tokensToday: '680K tokens',
    bestFor: 'Reasoning (o3) & research',
    status: 'Peak',
  },
  {
    id: 'grok',
    name: 'Grok (xAI)',
    plan: 'SuperGrok',
    fiveHourPct: 21,
    fiveHourReset: 'Resets in 4h 05m',
    weeklyPct: 19,
    weeklyReset: 'Resets Sun 6:00 PM',
    tokensToday: '310K tokens',
    bestFor: 'Real-time X & fast iteration',
    status: 'Peak',
  },
  {
    id: 'gemini',
    name: 'Gemini (Google)',
    plan: 'Gemini Ultra',
    fiveHourPct: 48,
    fiveHourReset: 'Resets in 2h 50m',
    weeklyPct: 37,
    weeklyReset: 'Resets Fri 12:00 AM',
    tokensToday: '2.15M tokens',
    bestFor: '1M-token context & multimodal',
    status: 'Good',
  },
];

function AIUsagePage() {
  const [selected, setSelected] = useState<ProviderUsage>(PROVIDERS[0]);
  const [email, setEmail] = useState('');
  const [joined, setJoined] = useState(false);

  async function handleJoin(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    try {
      const r = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tierId: 'pro_advisor',
          email: email.trim(),
        }),
      });
      const d = await r.json();
      if (d.url) {
        window.location.href = d.url;
        return;
      }
    } catch {
      // Fallback to waitlist confirmation
    }
    setJoined(true);
  }

  const freshest = [...PROVIDERS].sort((a, b) => a.fiveHourPct - b.fiveHourPct)[0];

  return (
    <>
      <main>
        <section className="usage-hero" id="top">
          <header className="wrap">
            <div className="nav-shell">
              <a className="brand" href="/">
                <img width="44" height="44" src={icon} alt="" />
                PeakMaxx
              </a>
              <nav className="nav-links" aria-label="Main navigation">
                <a href="/">Overview</a>
                <a href="/ai-scan">AI Scan</a>
                <a href="/audit">Website Audit</a>
                <a href="/aeo-geo">AEO &amp; GEO</a>
                <a href="/ai-usage" className="nav-active">AI Usage</a>
              </nav>
              <div className="nav-actions">
                <a className="nav-dl-white" href={LINKS.macUrl} target="_blank" rel="noopener noreferrer">
                  <AppleLogo weight="fill" />Download Free
                </a>
              </div>
            </div>
          </header>

          <div className="usage-grid wrap">
            <div className="usage-copy">
              <span className="section-eyebrow">
                <Sparkle weight="fill" />
                Unified AI Subscription Telemetry
              </span>
              <h1>
                Every AI limit,
                <br />
                <span className="hero-title-accent">one Liquid Glass dial.</span>
              </h1>
              <p>
                Track your <strong>Claude</strong>, <strong>ChatGPT</strong>, <strong>Grok</strong>, and{' '}
                <strong>Gemini</strong> 5-hour rolling windows, weekly caps, and token totals side by side—using secure
                on-device login cookies with zero third-party password sharing.
              </p>

              <div className="store" role="group" aria-label="Download Peakmaxx">
                <a className="store-btn store-mac" href={LINKS.macUrl} target="_blank" rel="noopener noreferrer">
                  <span className="store-icon" aria-hidden="true">
                    <AppleLogo weight="fill" />
                    <Laptop className="store-subicon" weight="bold" />
                  </span>
                  <span className="store-text">
                    <small>Native macOS HUD</small>
                    <strong>Mac App Store</strong>
                  </span>
                  <ArrowUpRight className="store-arrow" weight="bold" aria-hidden="true" />
                </a>
                <a className="store-btn store-ios" href={LINKS.iosUrl} target="_blank" rel="noopener noreferrer">
                  <span className="store-icon" aria-hidden="true">
                    <AppleLogo weight="fill" />
                    <DeviceMobile className="store-subicon" weight="bold" />
                  </span>
                  <span className="store-text">
                    <small>iPhone &amp; iPad</small>
                    <strong>iOS App Store</strong>
                  </span>
                  <ArrowUpRight className="store-arrow" weight="bold" aria-hidden="true" />
                </a>
              </div>
            </div>

            <div className="usage-hud glass-surface">
              <div className="usage-hud-head">
                <div>
                  <strong>Live Subscription Limits</strong>
                  <div className="usage-hud-sub">Click any provider to inspect window &amp; token stats</div>
                </div>
                <span className="scan-pill" style={{ color: '#27E2A0' }}>4 Connected</span>
              </div>

              <div className="provider-grid">
                {PROVIDERS.map((p) => {
                  const ink = colors[p.status];
                  return (
                    <button
                      type="button"
                      key={p.id}
                      className={'prov-card' + (selected.id === p.id ? ' active' : '')}
                      style={{ '--p-ink': ink } as CSSProperties}
                      onClick={() => setSelected(p)}
                    >
                      <div className="prov-top">
                        <span className="prov-name"><i />{p.name.split(' ')[0]}</span>
                        <span className="prov-pct">{p.fiveHourPct}% (5h)</span>
                      </div>
                      <div className="bar-row">
                        <div><span>5-Hour Window</span><span>{p.fiveHourReset}</span></div>
                        <div className="bar-track"><span style={{ width: `${p.fiveHourPct}%` }} /></div>
                      </div>
                      <div className="bar-row">
                        <div><span>Weekly Cap</span><span>{p.weeklyPct}%</span></div>
                        <div className="bar-track"><span style={{ width: `${p.weeklyPct}%`, opacity: 0.78 }} /></div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="router-box">
                <small>Smart Model Routing · {selected.name}</small>
                <strong>{selected.plan} · {selected.tokensToday} today · {selected.weeklyReset}</strong>
                <span>
                  {selected.fiveHourPct >= 75
                    ? `${selected.name} is near its 5-hour cap (${selected.fiveHourPct}%). Switch your next prompt to ${freshest.name} (${freshest.fiveHourPct}% used) to stay unthrottled.`
                    : `${selected.name} has healthy headroom (${100 - selected.fiveHourPct}% left in 5h window) — ideal right now for ${selected.bestFor}.`}
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="usage-funnel-band" id="how">
          <div className="wrap">
            <div className="usage-steps-grid">
              <article className="usage-step glass-surface">
                <small>Step 1 · Native Login</small>
                <h3>Sign in once via macOS WebKit</h3>
                <p>Connect Claude, ChatGPT, Grok, and Gemini directly inside Apple&apos;s native sandboxed WebView. Session cookies stay locally encrypted on your Mac—never uploaded to any server.</p>
              </article>
              <article className="usage-step glass-surface">
                <small>Step 2 · Live Quota Gauges</small>
                <h3>5-Hour &amp; Weekly Limits at a Glance</h3>
                <p>See exact rolling 5-hour caps, weekly allowance burn rate, reset countdowns, and daily token totals in the same Liquid Glass HUD you already use for CPU, RAM, and SSD.</p>
              </article>
              <article className="usage-step glass-surface">
                <small>Step 3 · Smart Routing</small>
                <h3>Never Hit a Surprise Rate Limit</h3>
                <p>Get instant color-coded alerts (Green → Yellow → Orange → Red) before a session locks out so you route heavy prompts to whichever subscription has the most headroom.</p>
              </article>
            </div>

            <div className="usage-cta glass-surface" id="download">
              <div>
                <span className="section-eyebrow"><Cookie weight="fill" />100% Local Session Cookies · Zero Cloud Storage</span>
                <h2>Stop guessing which AI subscription has headroom left.</h2>
                <p>Join early access for the AI Subscription Usage Tracker add-on inside Peakmaxx for macOS &amp; iOS.</p>
                {joined ? (
                  <p style={{ color: '#27E2A0', fontWeight: 700, marginTop: 14 }}>
                    <Check weight="bold" /> You&apos;re on the list ({email})! We&apos;ll send your TestFlight build link shortly.
                  </p>
                ) : (
                  <form className="lead-row" onSubmit={handleJoin}>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@domain.com"
                      aria-label="Email for early access"
                    />
                    <button type="submit"><Lightning weight="fill" /> Unlock Pro Tracker — $4.99</button>
                  </form>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div className="router-box" style={{ background: 'rgba(6,16,34,.55)', borderColor: 'rgba(220,236,255,.20)' }}>
                  <small><ShieldCheck weight="fill" /> Privacy Architecture</small>
                  <strong>Cookies never leave your device</strong>
                  <span>Uses Apple&apos;s native WKWebsiteDataStore on macOS. Disconnect any provider or clear cookies in one click.</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer wrap">
        <div className="footer-shell glass-surface">
          <a className="brand" href="/"><img width="44" height="44" src={icon} alt="" />Peakmaxx</a>
          <nav className="footer-nav" aria-label="Footer">
            <a href="/">Home</a>
            <a href={LINKS.privacy}>Privacy</a>
            <a href={LINKS.terms}>Terms</a>
            <a href={LINKS.support}>Support</a>
            <a className="footer-top" href="#top">Back to top <ArrowUp weight="bold" /></a>
          </nav>
        </div>
      </footer>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<AIUsagePage />);
