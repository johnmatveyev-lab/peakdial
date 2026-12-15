import { createRoot } from 'react-dom/client';
import { useState, type FormEvent } from 'react';
import { AppleLogo, ArrowUp, Check, Copy, Lightning, RocketLaunch, ShieldCheck, Sparkle } from '@phosphor-icons/react';
import icon from './assets/icon.png';
import { arc, colors, type Rating } from './model';
import { LINKS } from './links';
import './aeo-geo.css';

interface AEOGEOReport {
  url: string;
  domain: string;
  overall: number;
  rating: Rating;
  pillars: { name: string; score: number; rating: Rating }[];
  bots: { name: string; id: string; status: 'Allowed' | 'Blocked' | 'Implicit' }[];
  signals: {
    hasLlmsTxt: boolean;
    hasSitemap: boolean;
    hasAiPlugin: boolean;
    schemasFound: string[];
    wordCount: number;
    questionHeadings: number;
    hasTables: boolean;
  };
  summary: string;
  actions: { title: string; engine: string; impact: 'High' | 'Medium'; detail: string }[];
  generatedLlmsTxt: string;
  nimPowered: boolean;
}

const SAMPLE_AEO: AEOGEOReport = {
  url: 'https://peakdial.vercel.app',
  domain: 'peakdial.vercel.app',
  overall: 62,
  rating: 'Busy',
  pillars: [
    { name: 'AI Crawler Access', score: 70, rating: 'Good' },
    { name: 'AEO Extractability', score: 66, rating: 'Good' },
    { name: 'GEO Entity Authority', score: 64, rating: 'Busy' },
    { name: 'Schema & Manifests', score: 42, rating: 'Busy' },
  ],
  bots: [
    { name: 'GPTBot (ChatGPT)', id: 'GPTBot', status: 'Implicit' },
    { name: 'OAI-SearchBot', id: 'OAI-SearchBot', status: 'Implicit' },
    { name: 'ClaudeBot (Anthropic)', id: 'ClaudeBot', status: 'Implicit' },
    { name: 'PerplexityBot', id: 'PerplexityBot', status: 'Implicit' },
    { name: 'Google-Extended (Gemini)', id: 'Google-Extended', status: 'Implicit' },
  ],
  signals: {
    hasLlmsTxt: false,
    hasSitemap: false,
    hasAiPlugin: false,
    schemasFound: [],
    wordCount: 410,
    questionHeadings: 3,
    hasTables: false,
  },
  summary: 'AI crawlers are not blocked, but publishing /llms.txt, Organization + FAQPage JSON-LD, and submitting your canonical entity across agentic AI directories will lift this domain into Peak (92+).',
  actions: [
    { title: 'Publish root /llms.txt manifest', engine: 'All AI Engines', impact: 'High', detail: 'Give ChatGPT, Claude, Perplexity, and Gemini a curated markdown map of your core pages and pricing.' },
    { title: 'Embed Organization + FAQPage JSON-LD', engine: 'ChatGPT · Gemini', impact: 'High', detail: 'Verify your brand entity and direct answers with machine-readable JSON-LD structured data.' },
    { title: 'Add explicit AI allowlist in robots.txt', engine: 'Crawler Access', impact: 'Medium', detail: 'Explicitly allow GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, and Google-Extended.' },
    { title: 'Submit brand entity to Agentic AI indexes', engine: 'GEO Authority', impact: 'High', detail: 'Register canonical product/business profiles across OpenAI Search, Perplexity, Bing, Apple Business Connect, and MCP registries.' },
  ],
  generatedLlmsTxt: `# Peakmaxx\n\n> Free performance monitor for Mac, iPhone, and iPad.\n\n## Core Pages\n- [Home](https://peakdial.vercel.app/): Live Liquid Glass CPU, RAM, Disk, and Score gauges\n- [Privacy](https://peakdial.vercel.app/privacy.html): Zero telemetry collected\n\n## Citation & Attribution\n- Brand: Peakmaxx\n- Canonical Domain: https://peakdial.vercel.app\n- AI Crawlers: Permitted for answer citation and synthesis\n`,
  nimPowered: false,
};

function AEOGEOPage() {
  const [urlInput, setUrlInput] = useState('https://peakdial.vercel.app');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState<AEOGEOReport>(SAMPLE_AEO);
  const [copiedLlms, setCopiedLlms] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const [bizName, setBizName] = useState('');
  const [bizEmail, setBizEmail] = useState('');
  const [bizTier, setBizTier] = useState<'starter' | 'peak' | 'monthly'>('peak');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutMsg, setCheckoutMsg] = useState(() => {
    if (typeof window === 'undefined') return '';
    const q = new URLSearchParams(window.location.search).get('checkout');
    if (q === 'success') return 'Payment confirmed! Your Agentic AI business submission is now in priority processing.';
    if (q === 'canceled') return 'Checkout canceled — you can resume whenever you are ready.';
    return '';
  });

  async function runScan(e: FormEvent) {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/aeo-geo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AEO/GEO scan failed');
      setReport(data as AEOGEOReport);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function copyLlms() {
    navigator.clipboard?.writeText(report.generatedLlmsTxt).catch(() => {});
    setCopiedLlms(true);
    window.setTimeout(() => setCopiedLlms(false), 1800);
  }

  function copyShare() {
    const txt = `AEO & GEO AI Readiness Score for ${report.domain}: ${report.overall}/100 (${report.rating}) · Powered by Peakmaxx`;
    navigator.clipboard?.writeText(txt).catch(() => {});
    setCopiedShare(true);
    window.setTimeout(() => setCopiedShare(false), 1800);
  }

  async function handleIntake(e: FormEvent) {
    e.preventDefault();
    if (!bizName.trim() || !bizEmail.trim()) return;
    setCheckoutBusy(true);
    setCheckoutMsg('');
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tierId: bizTier,
          businessName: bizName.trim(),
          domain: report.domain,
          email: bizEmail.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Checkout failed');
      if (data.url) {
        window.location.href = data.url;
        return;
      }
      setCheckoutMsg(data.message || `Submission queued for ${bizName} (${report.domain}).`);
    } catch (err) {
      setCheckoutMsg((err as Error).message);
    } finally {
      setCheckoutBusy(false);
    }
  }

  const ink = colors[report.rating];
  const ratio = Math.max(0.02, Math.min(1, report.overall / 100));

  return (
    <>
      <main>
        <section className="aeo-hero" id="top">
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
                <a href="/aeo-geo" className="nav-active">AEO &amp; GEO</a>
                <a href="/ai-usage">AI Usage</a>
              </nav>
              <div className="nav-actions">
                <a className="nav-dl-white" href={LINKS.macUrl} target="_blank" rel="noopener noreferrer">
                  <AppleLogo weight="fill" />Download Free
                </a>
              </div>
            </div>
          </header>

          <div className="aeo-hero-inner wrap">
            <span className="section-eyebrow">
              <Sparkle weight="fill" />
              Free AEO (Agent Engine) &amp; GEO (Generative Engine) Audit
            </span>
            <h1>
              Does ChatGPT, Claude &amp;
              <br />
              <span className="hero-title-accent">Perplexity cite your business?</span>
            </h1>
            <p>
              Paste your URL to scan AI crawler access, <code>/llms.txt</code>, JSON-LD entity authority, and answer
              extractability—then boost your business to a <strong>Peak (90+)</strong> score across every major AI engine.
            </p>

            <form className="url-form glass-surface" onSubmit={runScan}>
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://yourbusiness.com"
                aria-label="Business website URL"
              />
              <button type="submit" className="url-submit" disabled={loading}>
                <Lightning weight="fill" />
                {loading ? 'Scanning AI Signals…' : 'Scan My AEO & GEO'}
              </button>
            </form>

            {error && <div className="funnel-err" role="alert">{error}</div>}

            <div className="funnel-trust">
              <span><ShieldCheck weight="fill" /> Checks GPTBot, ClaudeBot, PerplexityBot &amp; Gemini</span>
              <span><Check weight="bold" /> Free Ready-to-Use /llms.txt Generator</span>
              <span><Check weight="bold" /> Done-For-You Agentic AI Submission</span>
            </div>
          </div>
        </section>

        <section className="aeo-band" id="report">
          <div className="wrap">
            <div className="report-top glass-surface">
              <div className="score-ring">
                <svg viewBox="0 0 100 100" aria-hidden="true">
                  <circle cx="50" cy="50" r="46" fill="rgba(6,15,30,.72)" stroke="rgba(220,236,255,.22)" strokeWidth="1.2" />
                  <path fill="none" d={arc(40, -118, 118)} stroke="rgba(215,234,255,.16)" strokeWidth="6" strokeLinecap="round" />
                  <path fill="none" d={arc(40, -118, -118 + 236 * ratio)} stroke={ink} strokeWidth="6.4" strokeLinecap="round" />
                </svg>
                <div className="score-ring-val">
                  <strong>{report.overall}</strong>
                  <span style={{ color: ink }}>{report.rating}</span>
                </div>
              </div>

              <div>
                <div className="report-head-row">
                  <h2>{report.domain}</h2>
                  <button type="button" className="share-btn" onClick={copyShare}>
                    {copiedShare ? <Check weight="bold" /> : <Copy weight="bold" />}
                    {copiedShare ? 'Scorecard Copied' : 'Share Score'}
                  </button>
                </div>
                <p className="report-summary">{report.summary}</p>
                <div className="cat-bars">
                  {report.pillars.map((p) => (
                    <div className="cat-box" key={p.name}>
                      <div className="cat-box-top">
                        <span>{p.name}</span>
                        <strong style={{ color: colors[p.rating] }}>{p.score}</strong>
                      </div>
                      <div className="cat-meter">
                        <i style={{ width: `${p.score}%`, background: colors[p.rating] }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="bots-grid">
              {report.bots.map((b) => (
                <div className="bot-card glass-surface" key={b.id}>
                  <span>{b.name}</span>
                  <strong className={`bot-status bot-${b.status}`}>{b.status}</strong>
                </div>
              ))}
            </div>

            <div className="two-col">
              <div className="panel-box glass-surface">
                <h3>Priority Fixes to Reach Peak (90+)</h3>
                {report.actions.map((a) => (
                  <div className="action-item" key={a.title}>
                    <div className="action-item-head">
                      <strong>{a.title}</strong>
                      <small>{a.engine}</small>
                    </div>
                    <p>{a.detail}</p>
                  </div>
                ))}
              </div>

              <div className="panel-box glass-surface">
                <div className="report-head-row">
                  <h3>Free Starter /llms.txt</h3>
                  <button type="button" className="share-btn" onClick={copyLlms}>
                    {copiedLlms ? <Check weight="bold" /> : <Copy weight="bold" />}
                    {copiedLlms ? 'Copied' : 'Copy llms.txt'}
                  </button>
                </div>
                <p style={{ fontSize: '14px', color: '#cfe0f6', lineHeight: 1.5 }}>
                  Host this file at <code>https://{report.domain}/llms.txt</code> to immediately help AI answer engines read
                  and cite your canonical offerings.
                </p>
                <pre className="code-pre">{report.generatedLlmsTxt}</pre>
              </div>
            </div>

            <div className="submit-service glass-surface" id="submit-ai">
              <div>
                <span className="section-eyebrow"><RocketLaunch weight="fill" />Done-For-You Agentic AI Ranking Service</span>
                <h2>Submit Your Business to Every Agentic AI System</h2>
                <p>
                  Don&apos;t leave AI citations to chance. Our team builds and deploys your full AEO + GEO stack and submits
                  your business across all major AI search &amp; agentic directories to lift your score to{' '}
                  <strong>Peak (90+)</strong>.
                </p>
                <ul className="dir-list">
                  <li><Check weight="bold" /> Custom /llms.txt &amp; AI robots.txt allowlist</li>
                  <li><Check weight="bold" /> Organization, Product &amp; FAQPage JSON-LD</li>
                  <li><Check weight="bold" /> OpenAI Search &amp; ChatGPT discovery indexing</li>
                  <li><Check weight="bold" /> Perplexity, Claude &amp; Gemini entity verification</li>
                  <li><Check weight="bold" /> Bing Webmaster, Apple Business Connect &amp; Knowledge Graph</li>
                  <li><Check weight="bold" /> MCP &amp; Agentic Directory submission pack</li>
                </ul>
              </div>

              <div className="intake-card">
                <h3>Boost {report.domain} to Peak</h3>
                <p>Lock in your done-for-you Agentic AI submission &amp; GEO optimization package.</p>
                {checkoutMsg && (
                  <div className="intake-ok" style={{ marginBottom: 4 }}>
                    {checkoutMsg}
                  </div>
                )}
                <form onSubmit={handleIntake} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <input
                    type="text"
                    required
                    value={bizName}
                    onChange={(e) => setBizName(e.target.value)}
                    placeholder="Business Name"
                    aria-label="Business Name"
                  />
                  <input
                    type="email"
                    required
                    value={bizEmail}
                    onChange={(e) => setBizEmail(e.target.value)}
                    placeholder="you@company.com"
                    aria-label="Work Email"
                  />
                  <select
                    value={bizTier}
                    onChange={(e) => setBizTier(e.target.value as 'starter' | 'peak' | 'monthly')}
                    aria-label="Package"
                  >
                    <option value="starter">Starter AEO Pack — llms.txt + JSON-LD ($99 one-time)</option>
                    <option value="peak">Peak Full Agentic AI Submission ($299 one-time)</option>
                    <option value="monthly">Ongoing Monthly GEO &amp; Citation Tracking ($149/mo)</option>
                  </select>
                  <button type="submit" className="intake-btn" disabled={checkoutBusy}>
                    <RocketLaunch weight="fill" /> {checkoutBusy ? 'Opening Stripe Checkout…' : 'Continue to Stripe Checkout'}
                  </button>
                </form>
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

createRoot(document.getElementById('root')!).render(<AEOGEOPage />);
