import {createRoot} from 'react-dom/client';
import {useEffect,useRef,useState,type CSSProperties} from 'react';
import {AppleLogo,DeviceMobile,Laptop,ArrowUpRight,Play,HandPointing,Cpu,Memory,HardDrive,Speedometer,Plus,Minus,ArrowUp,X,Pause,Sparkle,GlobeHemisphereWest,Robot,ChartBar,Lightning,ShieldCheck} from '@phosphor-icons/react';
import icon from './assets/icon.png';
import {HUD} from './Instrument';
import {ScrollDialShowcase} from './Dial3D';
import {LiquidGlassFilters} from './LiquidGlassFilters';
import {GlassTilt,useReveal,useScrollDepthArrival} from './motion';
import {LINKS} from './links';
import {modes,workloads,type Mode} from './model';
import './site.css';

type GlassMode='clear'|'frosted'|'blur';
const GLASS_MODES:{id:GlassMode;label:string}[]=[
 {id:'clear',label:'Clear'},
 {id:'frosted',label:'Frosted'},
 {id:'blur',label:'Blur'}
];

const sections=[
 ['CPU load','Compare user and system activity, check the busiest core, and see when your Mac starts running hot.'],
 ['Memory','See how much RAM is in use, how much is compressed, and how much is left for the next app you open.'],
 ['Disk I/O & SSD','Check transfer speed and free space together. Even a quiet drive can slow you down when it’s almost full.'],
 ['System performance','Compare CPU, memory, system load, and storage. The four bars show what’s pulling the score down.']
];
const questions=[
 ['When can I download Peakmaxx?','Peakmaxx is a free universal download on the Mac App Store (macOS 13 or later) and the App Store for iPhone and iPad.'],
 ['How is the score calculated?','CPU headroom counts for 40% of the score, memory for 35%, system load for 15%, and storage for 10%. Scores from 85 to 100 are Peak, 65–84 are Good, 40–64 are Busy, and anything below 40 is Slow.'],
 ['Does the demo read my Mac?','No. The demo plays sample workloads. Even the burst test uses example results. The native Mac and iOS apps take live readings locally on-device with zero network connections.']
];

function Brand(){return <a className="brand" href="#overview"><img width="44" height="44" src={icon} alt=""/>PeakMaxx</a>}

function GlassSwitch({mode,onChange}:{mode:GlassMode;onChange:(m:GlassMode)=>void}){
 return <div className="glass-switch" role="radiogroup" aria-label="Glass surface style">
  {GLASS_MODES.map(item=><button
   key={item.id}
   type="button"
   role="radio"
   aria-checked={mode===item.id}
   className={mode===item.id?'active':''}
   onClick={()=>onChange(item.id)}
  >{item.label}</button>)}
 </div>;
}

function Demo({end,glassMode,onGlassMode}:{end:()=>void;glassMode:GlassMode;onGlassMode:(m:GlassMode)=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const [scenario,setScenario]=useState(0);
 const [pulseKey,setPulseKey]=useState(0);
 const [pulseDir,setPulseDir]=useState(1);
 const [live,run]=useState(!matchMedia('(prefers-reduced-motion: reduce)').matches);

 useEffect(()=>{
  const dialog=ref.current!;
  dialog.showModal();
  document.body.style.overflow='hidden';
  return ()=>{dialog.close();document.body.style.overflow=''};
 },[]);

 function choose(next:number){
  if(next===scenario)return;
  setPulseDir(next>scenario?1:-1);
  setScenario(next);
  setPulseKey(k=>k+1);
 }

 return <dialog className="theatre" aria-label="Interactive demo" ref={ref} onCancel={end}>
  <div className="stage">
   <div className="stage-bar">
    <div><img src={icon} width="36" alt=""/>Peakmaxx demo</div>
    <div className="stage-tools">
     <GlassSwitch mode={glassMode} onChange={onGlassMode}/>
     <button type="button" className="stage-close" onClick={end} aria-label="Exit demo"><X weight="bold"/></button>
    </div>
   </div>
   <div className="demo-grid">
    <section className="scenarios">
     <h2>Try a workload.</h2>
     <p>Switch between sample readings to see how the gauges respond.</p>
     <div className="switches" aria-label="Sample workloads" role="group">
      {workloads.map((item,i)=><button type="button" key={i} onClick={()=>choose(i)} aria-pressed={scenario===i}>{item.name}</button>)}
     </div>
     <div className="reason" aria-live="polite">{workloads[scenario].note}</div>
     <button type="button" className="pause" onClick={()=>run(!live)}>{live?<Pause weight="fill"/>:<Play weight="fill"/>}{live?'Pause':'Resume'} readings</button>
    </section>
    <div className="demo-hud">
     <div
      key={pulseKey}
      className={'demo-hud-pulse'+(pulseKey>0?' is-pulsing':'')}
      style={{'--pulse-dir':pulseDir} as CSSProperties}
     >
      <GlassTilt><HUD scenario={scenario} live={live} onExit={end}/></GlassTilt>
     </div>
    </div>
   </div>
  </div>
 </dialog>;
}

function Guide(){
 const [index,setIndex]=useState(0);
 const [shown,setShown]=useState(true);
 const [turnDir,setTurnDir]=useState(1);
 const [turnCount,setTurnCount]=useState(0);
 const sectionRef=useRef<HTMLDivElement>(null);
 const sceneRef=useRef<HTMLDivElement>(null);
 useReveal(sectionRef);
 useScrollDepthArrival(sceneRef);

 function selectSection(i:number){
  if(i===index){
   setShown(v=>!v);
   return;
  }
  setTurnDir(i>index?1:-1);
  setIndex(i);
  setShown(true);
  setTurnCount(c=>c+1);
 }

 return <section id="gauges" className="guide-band">
  <div ref={sectionRef} className="guide wrap">
   <div className="guide-copy">
    <span className="section-eyebrow"><Speedometer weight="bold"/>Live Telemetry</span>
    <h2>Four gauges.<br/><span className="hero-title-accent">One glance.</span></h2>
    <div className="list glass-surface">{sections.map(([label,description],i)=>{
     const expanded=i===index&&shown, Icon=[Cpu,Memory,HardDrive,Speedometer][i];
     return <div className={'item'+(expanded?' is-open':'')} key={label}>
      <h3>
       <button type="button" aria-expanded={expanded} aria-controls={'description-'+i} onClick={()=>selectSection(i)}>
        <span className="guide-icon" aria-hidden="true"><Icon weight="regular"/></span>
        <span className="guide-label">{label}</span>
        <span className="glass-toggle-icon" aria-hidden="true">{expanded?<Minus weight="bold"/>:<Plus weight="bold"/>}</span>
       </button>
      </h3>
      <div className="item-body" id={'description-'+i} aria-hidden={!expanded}>
       <div><p>{description}</p></div>
      </div>
     </div>;
    })}</div>
   </div>
   <div className="scene" ref={sceneRef}>
    <div className="guide-turn-stage">
     <div
      key={index}
      className={'guide-turn-card'+(turnCount>0?' is-turning':'')}
      style={{'--turn-dir':turnDir} as CSSProperties}
     >
      <GlassTilt><HUD start={modes[index]} guideMode={modes[index]} guide fixedTick={index===0?2:0}/></GlassTilt>
     </div>
    </div>
   </div>
  </div>
 </section>;
}

type HeroSlide={
 id:string;
 label:string;
 line1:string;
 line2:string;
 desc:string;
 mode:Mode;
 scenario:number;
 bench?:boolean;
};

const HERO_SLIDES:HeroSlide[]=[
 {
  id:'overview',
  label:'Overview',
  line1:'Your Mac,',
  line2:'at a glance.',
  desc:'Monitor CPU, memory, disk activity, and thermal health in real time. Pinpoint what’s slowing your Mac down with intelligent diagnostics and zero battery impact.',
  mode:'score',
  scenario:0
 },
 {
  id:'ssd',
  label:'Disk & SSD',
  line1:'Spot SSD limits',
  line2:'as they start.',
  desc:'Read live disk throughput, IOPS, and free capacity together—even a quiet drive stalls when nearly full.',
  mode:'disk',
  scenario:1
 },
 {
  id:'ram',
  label:'Memory',
  line1:'Memory pressure,',
  line2:'made clear.',
  desc:'Track active, wired, compressed RAM, and swap activity on a single glass panel.',
  mode:'ram',
  scenario:1
 },
 {
  id:'cpu',
  label:'CPU Load',
  line1:'Spot CPU spikes',
  line2:'and thermal load.',
  desc:'Inspect user vs. system activity, busiest core load, and live thermal state without leaving your workspace.',
  mode:'cpu',
  scenario:1
 },
 {
  id:'burst',
  label:'Burst Test',
  line1:'Instant hardware',
  line2:'burst tests.',
  desc:'Run a fast 128 MB burst test for single-core speed, memory bandwidth, and sustained disk throughput.',
  mode:'disk',
  scenario:1,
  bench:true
 }
];

function Page(){
 const [demo,show]=useState(false);
 const [glassMode,setGlassMode]=useState<GlassMode>('clear');
 const [heroIdx,setHeroIdx]=useState(0);
 const [heroDir,setHeroDir]=useState(1);
 const [heroTurns,setHeroTurns]=useState(0);
 const trackRef=useRef<HTMLElement>(null);
 const faqRef=useRef<HTMLDivElement>(null);
 const lastIdxRef=useRef(0);
 useReveal(faqRef);

 useEffect(()=>{
  document.documentElement.dataset.glass=glassMode;
 },[glassMode]);

 useEffect(()=>{
  const el=trackRef.current;
  if(!el)return;
  const mq=matchMedia('(prefers-reduced-motion: reduce)');
  let raf=0;
  let targetP=0;
  let smoothP=0;

  const readTarget=()=>{
   const rect=el.getBoundingClientRect();
   const maxScroll=Math.max(1,el.offsetHeight-window.innerHeight);
   const scrolled=Math.min(maxScroll,Math.max(0,-rect.top));
   return scrolled/maxScroll;
  };

  const apply=(p:number)=>{
   el.style.setProperty('--hero-progress',p.toFixed(4));
   const scaled=p*HERO_SLIDES.length;
   const idx=Math.min(HERO_SLIDES.length-1,Math.floor(scaled*0.999));
   const localP=Math.min(1,Math.max(0,scaled-idx));
   el.style.setProperty('--slide-local',localP.toFixed(4));
   if(idx!==lastIdxRef.current){
    setHeroDir(idx>lastIdxRef.current?1:-1);
    lastIdxRef.current=idx;
    setHeroIdx(idx);
    setHeroTurns(c=>c+1);
   }
  };

  const tick=()=>{
   raf=0;
   if(mq.matches)return;
   const diff=targetP-smoothP;
   if(Math.abs(diff)<0.0006){
    smoothP=targetP;
    apply(smoothP);
    return;
   }
   smoothP+=diff*0.22;
   apply(smoothP);
   raf=requestAnimationFrame(tick);
  };

  const onScroll=()=>{
   if(mq.matches)return;
   targetP=readTarget();
   if(!raf)raf=requestAnimationFrame(tick);
  };

  targetP=smoothP=readTarget();
  apply(smoothP);
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',onScroll,{passive:true});
  return ()=>{
   if(raf)cancelAnimationFrame(raf);
   window.removeEventListener('scroll',onScroll);
   window.removeEventListener('resize',onScroll);
  };
 },[]);

 function jumpHero(idx:number){
  if(idx!==lastIdxRef.current){
   setHeroDir(idx>lastIdxRef.current?1:-1);
   lastIdxRef.current=idx;
   setHeroIdx(idx);
   setHeroTurns(c=>c+1);
  }
  const el=trackRef.current;
  if(!el)return;
  const maxScroll=Math.max(0,el.offsetHeight-window.innerHeight);
  if(maxScroll<40)return;
  const top=el.getBoundingClientRect().top+window.scrollY;
  const target=top+(idx/(HERO_SLIDES.length-1))*maxScroll;
  window.scrollTo({top:target,behavior:'smooth'});
 }

 const slide=HERO_SLIDES[heroIdx];

 return <>
  <LiquidGlassFilters/>
  <main>
   <section id="overview" ref={trackRef} className="summit-track">
    <div className="summit">
     <header className="wrap">
      <div className="nav-shell">
       <Brand/>
       <nav className="nav-links" aria-label="Main navigation">
        <a href="#overview" className="nav-active">Overview</a>
        <a href="#suite">Features</a>
        <a href="#ratings">Ratings</a>
        <a href="#gauges">Gauges</a>
        <a href="#faq">FAQ</a>
        <a href="/ai-scan">AI Scan</a>
       </nav>
       <div className="nav-actions">
        <span className="nav-os-badge">
         <i aria-hidden="true"/>
         <span><strong>macOS 13+</strong><small>Apple Silicon Native</small></span>
        </span>
        <a className="nav-dl-white" href={LINKS.macUrl} target="_blank" rel="noopener noreferrer">
         <AppleLogo weight="fill"/>Download Free
        </a>
        <a className="nav-store-pill" href={LINKS.macUrl} target="_blank" rel="noopener noreferrer">
         Mac App Store
        </a>
       </div>
      </div>
     </header>
     <div className="hero wrap">
      <div className="copy">
       <div className="hero-kicker">
        <Lightning weight="fill" aria-hidden="true"/>
        <span>NOW FULLY OPTIMIZED FOR MACOS SEQUOIA &amp; APPLE SILICON M1 / M2 / M3 / M4</span>
       </div>
       <div className="hero-copy-stack" aria-live="polite">
        {HERO_SLIDES.map((s,i)=>{
         const stateClass=i===heroIdx?'is-active':i<heroIdx?'is-past':'is-future';
         const Heading=i===0?'h1':'h2';
         return <div
          key={s.id}
          className={'hero-copy-slide '+stateClass}
          aria-hidden={i!==heroIdx}
         >
          <Heading className="hero-title">{s.line1}<br/><span className="hero-title-accent">{s.line2}</span></Heading>
          <p>{s.desc}</p>
         </div>;
        })}
       </div>
       <div className="actions">
        <a className="try-primary" href={LINKS.macUrl} target="_blank" rel="noopener noreferrer"><AppleLogo weight="fill"/>Download for Mac — Free</a>
        <button type="button" className="try-secondary" onClick={()=>show(true)} aria-haspopup="dialog">View Web Demo</button>
       </div>
       <div className="store-badges" role="group" aria-label="Download PeakMaxx">
        <a
         className="apple-badge"
         href={LINKS.macUrl}
         {...(LINKS.isMacLive?{target:'_blank',rel:'noopener noreferrer'}:{})}
        >
         <AppleLogo weight="fill" aria-hidden="true"/>
         <span><small>Download on the</small><strong>Mac App Store</strong></span>
        </a>
        <a
         className="apple-badge"
         href={LINKS.iosUrl}
         {...(LINKS.isIosLive?{target:'_blank',rel:'noopener noreferrer'}:{})}
        >
         <AppleLogo weight="fill" aria-hidden="true"/>
         <span><small>iOS &amp; iPadOS</small><strong>Companion</strong></span>
        </a>
       </div>
       <div className="hero-meta-strip">
        <span className="hero-meta-verified"><ShieldCheck weight="fill"/>100% Free Download</span>
        <span>·</span>
        <span>Native Apple Silicon &amp; Intel</span>
        <span>·</span>
        <span>Zero Telemetry</span>
       </div>
       <div className="hero-steps-wrap">
        <div className="hero-steps" role="tablist" aria-label="Hero showcase panels">
         {HERO_SLIDES.map((s,i)=><button
          key={s.id}
          type="button"
          role="tab"
          aria-selected={heroIdx===i}
          className={heroIdx===i?'active':''}
          onClick={()=>jumpHero(i)}
         >{s.label}</button>)}
        </div>
        <div className="hero-scroll-rail" aria-hidden="true">
         <span className="hero-scroll-fill"/>
        </div>
       </div>
      </div>
      <div className="product">
       <div className="hero-3d-stage">
        <div
         key={slide.id}
         className={'hero-3d-card'+(heroTurns>0?' is-turning':'')}
         style={{'--turn-dir':heroDir} as CSSProperties}
        >
         <GlassTilt><HUD start={slide.mode} guideMode={slide.mode} scenario={slide.scenario} initialTest={Boolean(slide.bench)} fixedTick={slide.mode==='cpu'?2:0} windowChrome/></GlassTilt>
        </div>
       </div>
       <div className="product-bar">
        <div className="hint" title="Interactive preview using sample data"><HandPointing/><span>Click a gauge to expand detailed diagnostics</span><span>Tap a gauge to expand diagnostics</span></div>
        <GlassSwitch mode={glassMode} onChange={setGlassMode}/>
       </div>
      </div>
     </div>
     <div className="hero-dock-ribbon" aria-label="Platform highlights">
      <small>BUILT FOR</small>
      <span>macOS Sequoia</span>
      <i>·</i>
      <span>Apple Silicon M1–M4</span>
      <i>·</i>
      <span>iOS &amp; iPadOS</span>
      <i>·</i>
      <span>Liquid Glass UI</span>
      <i>·</i>
      <span>100% On-Device</span>
     </div>
    </div>
   </section>
   <ScrollDialShowcase/>
   <Guide/>
   <section className="suite-band" id="suite">
    <div className="suite wrap">
     <div className="suite-head">
      <span className="section-eyebrow"><Sparkle weight="fill"/>Peakmaxx Intelligence Suite</span>
      <h2>More than gauges.<br/><span className="hero-title-accent">Max your entire AI stack.</span></h2>
      <p>Every tool built on the same instant diagnostic engine—run free scans in seconds or unlock full automation.</p>
     </div>
     <div className="suite-grid">
      <a className="suite-card glass-surface" href="/ai-scan">
       <div className="suite-card-top">
        <span className="guide-icon" aria-hidden="true"><Cpu weight="bold"/></span>
        <span className="suite-tag">Free Scan · Pro Upgrade</span>
       </div>
       <h3>AI Model Advisor</h3>
       <p>Scan your CPU, unified memory, and GPU to see which local LLMs (Llama, Qwen Coder, DeepSeek-R1, Gemma) run fastest on your machine.</p>
       <span className="suite-cta">Scan my hardware <ArrowUpRight weight="bold"/></span>
      </a>
      <a className="suite-card glass-surface" href="/audit">
       <div className="suite-card-top">
        <span className="guide-icon" aria-hidden="true"><GlobeHemisphereWest weight="bold"/></span>
        <span className="suite-tag">Live URL Scanner</span>
       </div>
       <h3>Website Speed &amp; SEO Audit</h3>
       <p>Paste any URL for an instant server-side audit of TTFB, compression, security headers, metadata, and prioritized NVIDIA NIM fixes.</p>
       <span className="suite-cta">Audit my website <ArrowUpRight weight="bold"/></span>
      </a>
      <a className="suite-card glass-surface" href="/aeo-geo">
       <div className="suite-card-top">
        <span className="guide-icon" aria-hidden="true"><Robot weight="bold"/></span>
        <span className="suite-tag">AEO · GEO · Agentic AI</span>
       </div>
       <h3>AEO &amp; GEO AI Readiness</h3>
       <p>Check GPTBot, ClaudeBot, PerplexityBot, Gemini, /llms.txt, and JSON-LD—then submit your business to rank at Peak across agentic AI.</p>
       <span className="suite-cta">Check AI visibility <ArrowUpRight weight="bold"/></span>
      </a>
      <a className="suite-card glass-surface" href="/ai-usage">
       <div className="suite-card-top">
        <span className="guide-icon" aria-hidden="true"><ChartBar weight="bold"/></span>
        <span className="suite-tag">Claude · ChatGPT · Grok · Gemini</span>
       </div>
       <h3>AI Subscription Usage</h3>
       <p>Track 5-hour rolling limits, weekly caps, reset countdowns, and token totals across all four AI subscriptions via local session cookies.</p>
       <span className="suite-cta">Track my limits <ArrowUpRight weight="bold"/></span>
      </a>
     </div>
    </div>
   </section>
   <section className="faq-band" id="faq">
    <div className="faq wrap" ref={faqRef}>
     <div className="faq-intro">
      <span className="section-eyebrow"><AppleLogo weight="fill"/>Details</span>
      <h2>Questions</h2>
      <p className="faq-lead">100% free, zero telemetry collected, and built natively for Apple silicon and Intel Macs alongside iPhone and iPad.</p>
      <div className="store store-compact" role="group" aria-label="Download Peakmaxx">
       <a
        className="store-btn store-mac"
        href={LINKS.macUrl}
        {...(LINKS.isMacLive?{target:'_blank',rel:'noopener noreferrer'}:{})}
       >
        <span className="store-icon" aria-hidden="true"><AppleLogo weight="fill"/><Laptop className="store-subicon" weight="bold"/></span>
        <span className="store-text">
         <small>Download free</small>
         <strong>Mac App Store</strong>
        </span>
        <ArrowUpRight className="store-arrow" weight="bold" aria-hidden="true"/>
       </a>
       <a
        className="store-btn store-ios"
        href={LINKS.iosUrl}
        {...(LINKS.isIosLive?{target:'_blank',rel:'noopener noreferrer'}:{})}
       >
        <span className="store-icon" aria-hidden="true"><AppleLogo weight="fill"/><DeviceMobile className="store-subicon" weight="bold"/></span>
        <span className="store-text">
         <small>iPhone &amp; iPad</small>
         <strong>iOS App Store</strong>
        </span>
        <ArrowUpRight className="store-arrow" weight="bold" aria-hidden="true"/>
       </a>
      </div>
     </div>
     <div className="faq-cards">{questions.map(([q,a])=><details className="glass-surface" key={q}><summary><span>{q}</span><span className="glass-toggle-icon" aria-hidden="true"><Plus weight="bold"/><Minus weight="bold"/></span></summary><p>{a}</p></details>)}</div>
    </div>
   </section>
  </main>
  <footer className="site-footer wrap">
   <div className="footer-shell glass-surface">
    <Brand/>
    <nav className="footer-nav" aria-label="Footer">
     <a href="/ai-scan">AI Scan</a>
     <a href="/audit">Website Audit</a>
     <a href="/aeo-geo">AEO &amp; GEO Audit</a>
     <a href="/ai-usage">AI Usage Tracker</a>
     <a href={LINKS.privacy}>Privacy</a>
     <a href={LINKS.terms}>Terms</a>
     <a href={LINKS.support}>Support</a>
     <a className="footer-top" href="#overview">Back to top <ArrowUp weight="bold"/></a>
    </nav>
   </div>
  </footer>
  {demo&&<Demo end={()=>show(false)} glassMode={glassMode} onGlassMode={setGlassMode}/>}
 </>;
}

createRoot(document.getElementById('root')!).render(<Page/>);
