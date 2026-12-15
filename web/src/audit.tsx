import { createRoot } from 'react-dom/client';
import { useState, type FormEvent } from 'react';
import { AppleLogo, ArrowUp, Check, Copy, Lightning, ShieldCheck, Sparkle } from '@phosphor-icons/react';
import icon from './assets/icon.png';
import { arc, colors, type Rating } from './model';
import { LINKS } from './links';
import './audit.css';

interface AuditReport {
  overall: number;
  rating: Rating;
  categories: { name: string; score: number; rating: Rating }[];
  telemetry: {
    url: string;
    status: number;
    ttfbMs: number;
    totalMs: number;
    sizeKB: number;
    compression: string;
    cacheControl: string;
    httpsOk: boolean;
    hasHsts: boolean;
    hasCsp: boolean;
    title: string;
    h1Count: number;
    imgCount: number;
    imgWithAlt: number;
    scriptCount: number;
  };
  summary: string;
  findings: { title: string; impact: 'High' | 'Medium' | 'Low'; category: string; fix: string }[];
  nimPowered: boolean;
}

const SAMPLE_REPORT: AuditReport = {
  overall: 84,
  rating: 'Good',
  categories: [
    { name: 'Performance', score: 91, rating: 'Peak' },
    { name: 'SEO & Discovery', score: 88, rating: 'Peak' },
    { name: 'Security', score: 65, rating: 'Good' },
    { name: 'UX & Structure', score: 92, rating: 'Peak' },
  ],
  telemetry: {
    url: 'https://peakdial.vercel.app',
    status: 200,
    ttfbMs: 142,
    totalMs: 228,
    sizeKB: 18.4,
    compression: 'br',
    cacheControl: 'public, max-age=0, must-revalidate',
    httpsOk: true,
    hasHsts: true,
    hasCsp: false,
    title: 'Peakmaxx — Performance monitor for Mac, iPhone & iPad',
    h1Count: 1,
    imgCount: 4,
    imgWithAlt: 4,
    scriptCount: 2,
  },
  summary: 'Fast edge response (142 ms TTFB) and clean Brotli delivery. Adding a Content-Security-Policy header and canonical tag pushes this site into Peak (92+).',
  findings: [
    { title: 'Missing Content-Security-Policy header', impact: 'High', category: 'Security', fix: 'Add a Content-Security-Policy header in vercel.json to protect against script injection.' },
    { title: 'Add canonical URL tag', impact: 'Medium', category: 'SEO', fix: 'Include <link rel="canonical" href="https://peakdial.vercel.app/" /> in index.html.' },
    { title: 'Edge cache static assets aggressively', impact: 'Low', category: 'Performance', fix: 'Serve hashed Vite assets with immutable 1-year Cache-Control headers.' },
    { title: 'Strong mobile viewport & alt coverage', impact: 'Low', category: 'UX', fix: 'All images carry descriptive alt text and viewport scaling is configured cleanly.' },
  ],
  nimPowered: false,
};

function AuditPage() {
  const [urlInput, setUrlInput] = useState('https://peakdial.vercel.app');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState<AuditReport>(SAMPLE_REPORT);
  const [copied, setCopied] = useState(false);
  const [leadEmail, setLeadEmail] = useState('');
  const [leadSent, setLeadSent] = useState(false);

  async function runAudit(e: FormEvent) {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Audit failed');
      setReport(data as AuditReport);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function copyShareCard() {
    const text = `Website Audit for ${report.telemetry.url}: ${report.overall}/100 (${report.rating}) · TTFB ${report.telemetry.ttfbMs}ms · Powered by Peakmaxx`;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  async function submitLead(e: FormEvent) {
    e.preventDefault();
    if (!leadEmail.trim()) return;
    try {
      const r = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tierId: 'audit_fix_pack',
          email: leadEmail.trim(),
          domain: report.telemetry.url,
        }),
      });
      const d = await r.json();
      if (d.url) {
        window.location.href = d.url;
        return;
      }
    } catch {
      // Fallback to queued confirmation
    }
    setLeadSent(true);
  }

  const ink = colors[report.rating];
  const ratio = Math.max(0.02, Math.min(1, report.overall / 100));

  return (
    <>
      <main>
        <section className="funnel-hero" id="top">
          <header className="wrap">
            <div className="nav-shell">
              <a className="brand" href="/">
                <img width="44" height="44" src={icon} alt="" />
                PeakMaxx
              </a>
              <nav className="nav-links" aria-label="Main navigation">
                <a href="/">Overview</a>
                <a href="/ai-scan">AI Scan</a>
                <a href="/audit" className="nav-active">Website Audit</a>
                <a href="/aeo-geo">AEO &amp; GEO</a>
                <a href="/ai-usage">AI Usage</a>
              </nav>
              <div className="nav-actions">
                <a className="nav-dl-white" href={LINKS.macUrl} target="_blank" rel="noopener noreferrer">
                  <AppleLogo weight="fill" />Download Free
                </a>
              </div>
            </div>
          </header>

          <div className="funnel-hero-inner wrap">
            <span className="section-eyebrow">
              <Sparkle weight="fill" />
              Free Instant Website Audit · NVIDIA NIM Powered
            </span>
            <h1>
              Paste your URL.
              <br />
              <span className="hero-title-accent">Uncover every speed &amp; SEO leak.</span>
            </h1>
            <p>
              Get a real server-side scan of TTFB, compression, security headers, metadata, and prioritized fixes in seconds—100%
              free, no credit card required.
            </p>

            <form className="url-form glass-surface" onSubmit={runAudit}>
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://yourdomain.com"
                aria-label="Website URL to audit"
              />
              <button type="submit" className="url-submit" disabled={loading}>
                <Lightning weight="fill" />
                {loading ? 'Auditing…' : 'Run Free Audit'}
              </button>
            </form>

            {error && <div className="funnel-err" role="alert">{error}</div>}

            <div className="funnel-trust">
              <span><ShieldCheck weight="fill" /> Live HTTP + Security Header Scan</span>
              <span><Check weight="bold" /> Prioritized NVIDIA NIM Action Plan</span>
              <span><Check weight="bold" /> Instant Shareable Scorecard</span>
            </div>
          </div>
        </section>

        <section className="report-band" id="report">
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
                  <h2>{report.telemetry.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}</h2>
                  <button type="button" className="share-btn" onClick={copyShareCard}>
                    {copied ? <Check weight="bold" /> : <Copy weight="bold" />}
                    {copied ? 'Scorecard Copied' : 'Share Score'}
                  </button>
                </div>
                <p className="report-summary">{report.summary}</p>
                <div className="cat-bars">
                  {report.categories.map((c) => (
                    <div className="cat-box" key={c.name}>
                      <div className="cat-box-top">
                        <span>{c.name}</span>
                        <strong style={{ color: colors[c.rating] }}>{c.score}</strong>
                      </div>
                      <div className="cat-meter">
                        <i style={{ width: `${c.score}%`, background: colors[c.rating] }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="metrics-strip">
              <div className="metric-chip glass-surface"><span>HTTP Status</span><strong>{report.telemetry.status}</strong></div>
              <div className="metric-chip glass-surface"><span>TTFB</span><strong>{report.telemetry.ttfbMs} ms</strong></div>
              <div className="metric-chip glass-surface"><span>HTML Payload</span><strong>{report.telemetry.sizeKB} KB</strong></div>
              <div className="metric-chip glass-surface"><span>Compression</span><strong>{report.telemetry.compression.toUpperCase()}</strong></div>
              <div className="metric-chip glass-surface"><span>HSTS / CSP</span><strong>{report.telemetry.hasHsts ? 'Yes' : 'No'} / {report.telemetry.hasCsp ? 'Yes' : 'No'}</strong></div>
              <div className="metric-chip glass-surface"><span>Scripts</span><strong>{report.telemetry.scriptCount} tags</strong></div>
            </div>

            <div className="findings-grid">
              {report.findings.map((f) => (
                <article className="finding-card glass-surface" key={f.title}>
                  <div className="finding-head">
                    <h3>{f.title}</h3>
                    <span className={`impact-pill impact-${f.impact}`}>{f.impact} Impact</span>
                  </div>
                  <p>{f.fix}</p>
                </article>
              ))}
            </div>

            <div className="funnel-convert glass-surface" id="blueprint">
              <div>
                <span className="section-eyebrow"><Sparkle weight="fill" />Turn Your Audit Into 95+ Peak Speed</span>
                <h2>Free Scan vs. Done-For-You Optimization</h2>
                <table className="compare-table">
                  <thead>
                    <tr><th>Deliverable</th><th>Free Scan</th><th>Full Fix Pack</th></tr>
                  </thead>
                  <tbody>
                    <tr><td>Live TTFB, Payload &amp; Header Check</td><td>Included</td><td>Included</td></tr>
                    <tr><td>Prioritized NVIDIA NIM Executive Summary</td><td>Included</td><td>Included</td></tr>
                    <tr><td>Copy-Paste CSP, Caching &amp; Meta Configs</td><td>Preview</td><td>Full Custom Pack</td></tr>
                    <tr><td>Core Web Vitals + Conversion Speed Implementation</td><td>—</td><td>Done For You</td></tr>
                  </tbody>
                </table>
              </div>

              <div className="lead-card">
                <h3>Get Your Full Fix Blueprint</h3>
                <p>Enter your email to receive the complete implementation checklist, ready-to-paste security headers, and a custom Peak optimization quote for <strong>{report.telemetry.url.replace(/^https?:\/\//, '')}</strong>.</p>
                {leadSent ? (
                  <div className="lead-ok">
                    Request received for {leadEmail}. Your custom fix blueprint for {report.telemetry.url} is queued!
                  </div>
                ) : (
                  <form onSubmit={submitLead} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <input
                      type="email"
                      required
                      value={leadEmail}
                      onChange={(e) => setLeadEmail(e.target.value)}
                      placeholder="founder@company.com"
                      aria-label="Your work email"
                    />
                    <button type="submit" className="lead-submit">
                      <Lightning weight="fill" /> Get Full Fix Blueprint — $29
                    </button>
                  </form>
                )}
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

createRoot(document.getElementById('root')!).render(<AuditPage />);
