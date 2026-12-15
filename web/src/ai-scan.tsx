import { createRoot } from 'react-dom/client';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  AppleLogo,
  ArrowUp,
  ArrowUpRight,
  Check,
  Copy,
  Cpu,
  DeviceMobile,
  Laptop,
  Lightning,
  ShieldCheck,
  Sparkle,
} from '@phosphor-icons/react';
import icon from './assets/icon.png';
import { arc } from './model';
import { LINKS } from './links';
import {
  computeAIReadinessScore,
  evaluateModels,
  HARDWARE_PRESETS,
  runBrowserHardwareScan,
  type AIModelSpec,
  type HardwareProfile,
} from './ai-engine';
import './ai-scan.css';

const RAM_OPTIONS = [8, 16, 18, 24, 32, 48, 64, 96, 128];
const CATEGORIES: ('All' | AIModelSpec['category'])[] = ['All', 'Coding', 'Reasoning', 'Everyday', 'Vision', 'Ultra-Fast'];

function ScoreGauge({ score, color, scanning }: { score: number; color: string; scanning: boolean }) {
  const ratio = Math.min(1, Math.max(0.02, score / 100));
  return (
    <div className="scan-ring">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="46" fill="rgba(6,15,30,.72)" stroke="rgba(220,236,255,.22)" strokeWidth="1.2" />
        <path fill="none" d={arc(40, -118, 118)} stroke="rgba(215,234,255,.16)" strokeWidth="6" strokeLinecap="round" />
        <path
          fill="none"
          d={arc(40, -118, -118 + 236 * ratio)}
          stroke={color}
          strokeWidth="6.4"
          strokeLinecap="round"
          style={{ transition: 'all .45s cubic-bezier(.23,1,.32,1)' }}
        />
      </svg>
      <div className="scan-ring-center">
        <span className="scan-ring-score">{scanning ? '…' : score}</span>
        <span className="scan-ring-label">AI Score</span>
      </div>
    </div>
  );
}

function AIScanPage() {
  const [hw, setHw] = useState<HardwareProfile>(HARDWARE_PRESETS[2]);
  const [computeMops, setComputeMops] = useState<number>(380);
  const [scanning, setScanning] = useState<boolean>(true);
  const [category, setCategory] = useState<'All' | AIModelSpec['category']>('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function triggerScan() {
    setScanning(true);
    await new Promise((r) => setTimeout(r, 320));
    const result = await runBrowserHardwareScan();
    setHw(result.profile);
    setComputeMops(result.computeMops);
    setScanning(false);
  }

  useEffect(() => {
    triggerScan();
  }, []);

  const readiness = useMemo(() => computeAIReadinessScore(hw), [hw]);
  const allFits = useMemo(() => evaluateModels(hw), [hw]);

  const topPick = useMemo(() => {
    const fitting = allFits.filter((f) => f.fits);
    if (fitting.length === 0) return allFits[0];
    // Pick the strongest (highest parameter count) model that runs at Peak or Good
    const strong = fitting.filter((f) => f.rating === 'Peak' || f.rating === 'Good');
    const pool = strong.length > 0 ? strong : fitting;
    return pool[pool.length - 1];
  }, [allFits]);

  const visibleModels = useMemo(() => {
    const list = category === 'All' ? allFits : allFits.filter((f) => f.model.category === category);
    return [...list].sort((a, b) => Number(b.fits) - Number(a.fits) || b.model.paramsB - a.model.paramsB);
  }, [allFits, category]);

  function copyCmd(id: string, cmd: string) {
    navigator.clipboard?.writeText(cmd).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  }

  return (
    <>
      <main>
        <section className="ai-hero" id="top">
          <header className="wrap">
            <div className="nav-shell">
              <a className="brand" href="/">
                <img width="44" height="44" src={icon} alt="" />
                PeakMaxx
              </a>
              <nav className="nav-links" aria-label="Main navigation">
                <a href="/">Overview</a>
                <a href="/ai-scan" className="nav-active">AI Scan</a>
                <a href="/audit">Website Audit</a>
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

          <div className="ai-hero-grid wrap">
            <div className="ai-hero-copy">
              <span className="section-eyebrow">
                <Sparkle weight="fill" />
                Free On-Device Hardware Scan
              </span>
              <h1>
                Which AI model fits
                <br />
                <span className="hero-title-accent">your system best?</span>
              </h1>
              <p>
                Run a free instant scan of your CPU, memory, and GPU to see which local LLMs—Llama, Qwen Coder, DeepSeek-R1,
                Gemma, and Mistral—run fastest on your machine without cloud fees or swap stalls.
              </p>

              <div className="ai-hero-actions">
                <button type="button" className="scan-btn" onClick={triggerScan} disabled={scanning}>
                  <Lightning weight="fill" />
                  {scanning ? 'Scanning hardware…' : 'Rescan My System Free'}
                </button>
                <span className="scan-note">
                  <ShieldCheck weight="fill" />
                  100% local · Zero data uploaded
                </span>
              </div>
            </div>

            <div className="scan-card glass-surface" style={{ '--score-ink': readiness.color } as CSSProperties}>
              <div className="scan-card-top">
                <div className="scan-card-title">
                  <i />
                  <span>{hw.label}</span>
                </div>
                <span className="scan-pill">{scanning ? 'Analyzing…' : readiness.rating}</span>
              </div>

              <div className="scan-gauge-row">
                <ScoreGauge score={readiness.score} color={readiness.color} scanning={scanning} />
                <div className="scan-specs">
                  <div className="scan-spec">
                    <span>Processor / GPU</span>
                    <strong title={hw.chip}>{hw.chip}</strong>
                  </div>
                  <div className="scan-spec">
                    <span>Unified Memory / RAM</span>
                    <strong>{hw.ramGB} GB</strong>
                  </div>
                  <div className="scan-spec">
                    <span>CPU Cores &amp; Burst</span>
                    <strong>
                      {hw.cores} cores · {computeMops} MOp/s
                    </strong>
                  </div>
                  <div className="scan-spec">
                    <span>Est. Memory Bandwidth</span>
                    <strong>{hw.bandwidthGBs} GB/s</strong>
                  </div>
                </div>
              </div>

              <p style={{ fontSize: '14.5px', lineHeight: 1.5, color: '#dbe9fa' }}>{readiness.summary}</p>

              <div className="scan-controls">
                <div className="scan-control-row">
                  <label htmlFor="preset-select">Compare or fine-tune hardware</label>
                  <select
                    id="preset-select"
                    className="scan-select"
                    value={HARDWARE_PRESETS.findIndex((p) => p.label === hw.label)}
                    onChange={(e) => {
                      const idx = Number(e.target.value);
                      if (idx >= 0 && HARDWARE_PRESETS[idx]) setHw(HARDWARE_PRESETS[idx]);
                    }}
                  >
                    <option value={-1}>Detected Browser Profile</option>
                    {HARDWARE_PRESETS.map((p, idx) => (
                      <option key={p.label} value={idx}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="scan-control-row">
                  <label>Exact RAM (browsers mask unified memory)</label>
                  <div className="ram-pills" role="group" aria-label="Select exact RAM">
                    {RAM_OPTIONS.map((gb) => (
                      <button
                        key={gb}
                        type="button"
                        className={hw.ramGB === gb ? 'active' : ''}
                        onClick={() => setHw((prev) => ({ ...prev, ramGB: gb }))}
                      >
                        {gb} GB
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="ai-results-band" id="models">
          <div className="wrap">
            <div className="ai-results-head">
              <div>
                <span className="section-eyebrow">
                  <Cpu weight="bold" />
                  Optimization Analysis
                </span>
                <h2>Best AI models for {hw.ramGB} GB</h2>
                <p>
                  Calculated from safe unified-memory headroom (76% ceiling to prevent swap thrashing) and memory-bandwidth
                  token throughput.
                </p>
              </div>
              <div className="cat-tabs" role="tablist" aria-label="Filter models by task">
                {CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="tab"
                    aria-selected={category === c}
                    className={category === c ? 'active' : ''}
                    onClick={() => setCategory(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div className="top-pick glass-surface">
              <div>
                <span className="top-pick-badge">
                  <Sparkle weight="fill" />
                  #1 Best Match for Your System
                </span>
                <h3>{topPick.model.name}</h3>
                <p>{topPick.model.summary}</p>
                <div className="top-pick-stats">
                  <span>{topPick.model.category}</span>
                  <span>~{topPick.estTokPerSec} tok/s</span>
                  <span>{topPick.model.vramGB} GB RAM</span>
                  <span>{topPick.model.quant}</span>
                </div>
              </div>

              <div className="cmd-box">
                <small>Run locally in Terminal (Ollama)</small>
                <div className="cmd-row">
                  <code>{topPick.model.ollamaCmd}</code>
                  <button
                    type="button"
                    className="copy-btn"
                    onClick={() => copyCmd('top-' + topPick.model.id, topPick.model.ollamaCmd)}
                  >
                    {copiedId === 'top-' + topPick.model.id ? <Check weight="bold" /> : <Copy weight="bold" />}
                    {copiedId === 'top-' + topPick.model.id ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <small style={{ color: '#27E2A0', textTransform: 'none', letterSpacing: 0 }}>{topPick.verdict}</small>
              </div>
            </div>

            <div className="model-grid">
              {visibleModels.map((fit) => (
                <article
                  key={fit.model.id}
                  className={'model-card glass-surface' + (fit.fits ? '' : ' no-fit')}
                  style={{ '--fit-ink': fit.color } as CSSProperties}
                >
                  <div className="model-card-head">
                    <div>
                      <h3>{fit.model.name}</h3>
                      <div className="model-card-meta">
                        {fit.model.family} · {fit.model.category} · {fit.model.vramGB} GB VRAM ({fit.model.quant})
                      </div>
                    </div>
                    <span className="fit-pill">
                      <i />
                      {fit.fits ? fit.rating : "Won't Fit"}
                    </span>
                  </div>
                  <p>{fit.model.summary}</p>
                  <div className="model-card-foot">
                    <span className="model-speed">{fit.fits ? `~${fit.estTokPerSec} tok/s` : 'Needs more RAM'}</span>
                    <span className="model-verdict">{fit.verdict}</span>
                    {fit.fits && (
                      <button
                        type="button"
                        className="copy-btn"
                        onClick={() => copyCmd(fit.model.id, fit.model.ollamaCmd)}
                      >
                        {copiedId === fit.model.id ? <Check weight="bold" /> : <Copy weight="bold" />}
                        {copiedId === fit.model.id ? 'Copied' : 'Ollama'}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="pro-upsell-band" id="pro">
          <div className="wrap">
            <div className="pro-upsell-card glass-surface">
              <div>
                <span className="section-eyebrow">
                  <Sparkle weight="fill" />
                  Peakmaxx Pro Inside the App
                </span>
                <h2>
                  Want exact kernel-level
                  <br />
                  AI diagnostics?
                </h2>
                <p>
                  Browsers intentionally hide real unified memory pressure, thermal throttling, and true NVMe read speeds.
                  Download Peakmaxx free for live CPU, RAM, Disk, and Score gauges—then unlock{' '}
                  <strong>Peakmaxx Pro AI Fit</strong> right inside the app for hardware-verified model recommendations.
                </p>
                <ul className="pro-perks">
                  <li>
                    <Check weight="bold" />
                    Exact Activity Monitor unified memory &amp; swap
                  </li>
                  <li>
                    <Check weight="bold" />
                    Real 128 MB uncached SSD model-load speed
                  </li>
                  <li>
                    <Check weight="bold" />
                    Live thermal headroom before long inference runs
                  </li>
                  <li>
                    <Check weight="bold" />
                    One-tap Ollama &amp; MLX recommendations on Mac &amp; iOS
                  </li>
                </ul>
              </div>

              <div className="pro-cta-box">
                <button
                  type="button"
                  className="scan-btn"
                  style={{ width: '100%', justifyContent: 'center', marginBottom: '12px' }}
                  onClick={async () => {
                    try {
                      const r = await fetch('/api/checkout', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ tierId: 'pro_advisor' }),
                      });
                      const d = await r.json();
                      if (d.url) window.location.href = d.url;
                    } catch {
                      window.location.href = LINKS.macUrl;
                    }
                  }}
                >
                  <Sparkle weight="fill" /> Unlock PeakMaxx Pro — $4.99
                </button>
                <div className="store" role="group" aria-label="Download Peakmaxx">
                  <a className="store-btn store-mac" href={LINKS.macUrl} target="_blank" rel="noopener noreferrer">
                    <span className="store-icon" aria-hidden="true">
                      <AppleLogo weight="fill" />
                      <Laptop className="store-subicon" weight="bold" />
                    </span>
                    <span className="store-text">
                      <small>Free download · Optional Pro upgrade</small>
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
                      <small>iPhone &amp; iPad · Free + Pro AI Fit</small>
                      <strong>iOS App Store</strong>
                    </span>
                    <ArrowUpRight className="store-arrow" weight="bold" aria-hidden="true" />
                  </a>
                </div>
                <p className="pro-subnote">
                  Core system gauges and burst tests are 100% free forever. Peakmaxx Pro AI Model Advisor is an optional
                  one-time upgrade inside the app.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer wrap">
        <div className="footer-shell glass-surface">
          <a className="brand" href="/">
            <img width="44" height="44" src={icon} alt="" />
            Peakmaxx
          </a>
          <nav className="footer-nav" aria-label="Footer">
            <a href="/">Home</a>
            <a href={LINKS.privacy}>Privacy</a>
            <a href={LINKS.terms}>Terms</a>
            <a href={LINKS.support}>Support</a>
            <a className="footer-top" href="#top">
              Back to top <ArrowUp weight="bold" />
            </a>
          </nav>
        </div>
      </footer>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<AIScanPage />);
