import { useEffect, type RefObject } from 'react';
import { AppleLogo, ArrowUp } from '@phosphor-icons/react';
import icon from './assets/icon.png';
import { LINKS } from './links';

export type NavPage = 'home' | 'ai-scan' | 'audit' | 'aeo-geo' | 'ai-usage';

const NAV_ITEMS: { id: NavPage; label: string; href: string }[] = [
  { id: 'home', label: 'Overview', href: '/' },
  { id: 'ai-scan', label: 'AI Scan', href: '/ai-scan' },
  { id: 'audit', label: 'Website Audit', href: '/audit' },
  { id: 'aeo-geo', label: 'AEO & GEO', href: '/aeo-geo' },
  { id: 'ai-usage', label: 'AI Usage', href: '/ai-usage' },
];

export function useAlpineParallax(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    let raf = 0;
    let target = 0;
    let smooth = 0;

    const read = () => {
      const h = Math.max(1, el.offsetHeight);
      return Math.min(1, Math.max(0, window.scrollY / h));
    };

    const tick = () => {
      raf = 0;
      if (mq.matches) return;
      const diff = target - smooth;
      if (Math.abs(diff) < 0.0008) {
        smooth = target;
        el.style.setProperty('--sub-p', smooth.toFixed(4));
        return;
      }
      smooth += diff * 0.18;
      el.style.setProperty('--sub-p', smooth.toFixed(4));
      raf = requestAnimationFrame(tick);
    };

    const onScroll = () => {
      if (mq.matches) return;
      target = read();
      if (!raf) raf = requestAnimationFrame(tick);
    };

    target = smooth = read();
    el.style.setProperty('--sub-p', smooth.toFixed(4));
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [ref]);
}

export function SiteNav({ active }: { active: NavPage }) {
  return (
    <header className="wrap">
      <div className="nav-shell">
        <div className="nav-top-row">
          <a className="brand" href="/">
            <img width="44" height="44" src={icon} alt="" />
            PeakMaxx
          </a>
          <div className="nav-actions">
            <span className="nav-os-badge">
              <i aria-hidden="true" />
              <span>
                <strong>macOS 13+</strong>
                <small>Apple Silicon Native</small>
              </span>
            </span>
            <a className="nav-dl-white" href={LINKS.macUrl} target="_blank" rel="noopener noreferrer">
              <AppleLogo weight="fill" />
              Download Free
            </a>
            <a className="nav-store-pill" href={LINKS.macUrl} target="_blank" rel="noopener noreferrer">
              Mac App Store
            </a>
          </div>
        </div>
        <nav className="nav-links" aria-label="PeakMaxx navigation">
          {NAV_ITEMS.map((item) => (
            <a key={item.id} href={item.href} className={active === item.id ? 'nav-active' : undefined}>
              {item.label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function BuiltForRibbon() {
  return (
    <div className="hero-dock-ribbon wrap" aria-label="Platform highlights">
      <div className="hero-dock-ribbon-inner">
        <span>BUILT FOR</span>
        <strong>macOS Sequoia</strong>
        <em>·</em>
        <strong>Apple Silicon M1–M4</strong>
        <em>·</em>
        <strong>iOS &amp; iPadOS</strong>
        <em>·</em>
        <strong>Liquid Glass UI</strong>
        <em>·</em>
        <strong>100% On-Device</strong>
      </div>
    </div>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer wrap">
      <div className="footer-shell glass-surface">
        <a className="brand" href="/">
          <img width="44" height="44" src={icon} alt="" />
          PeakMaxx
        </a>
        <nav className="footer-nav" aria-label="Footer">
          <a href="/">Overview</a>
          <a href="/ai-scan">AI Scan</a>
          <a href="/audit">Website Audit</a>
          <a href="/aeo-geo">AEO &amp; GEO</a>
          <a href="/ai-usage">AI Usage</a>
          <a href={LINKS.privacy}>Privacy</a>
          <a href={LINKS.terms}>Terms</a>
          <a href={LINKS.support}>Support</a>
          <a className="footer-top" href="#top">
            Back to top <ArrowUp weight="bold" />
          </a>
        </nav>
      </div>
    </footer>
  );
}
