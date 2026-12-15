import {createRoot} from 'react-dom/client';
import {useEffect,useRef,useState,type CSSProperties} from 'react';
import {AppleLogo,Play,CaretDown,HandPointing,Cpu,Memory,HardDrive,Speedometer,Plus,Minus,ArrowUp,X,Pause} from '@phosphor-icons/react';
import icon from './assets/icon.png';
import {HUD} from './Instrument';
import {ScrollDialShowcase} from './Dial3D';
import {GlassTilt,useHeroScrollDepth,useReveal} from './motion';
import {modes,workloads} from './model';
import './site.css';

const sections=[
 ['CPU load','Compare user and system activity, check the busiest core, and see when your Mac starts running hot.','#27E2A0','40% weight'],
 ['Memory','See how much RAM is in use, how much is compressed, and how much is left for the next app you open.','#FFDA34','35% weight'],
 ['Disk I/O & SSD','Check transfer speed and free space together. Even a quiet drive can slow you down when it’s almost full.','#FF606B','10% weight'],
 ['System performance','Compare CPU, memory, system load, and storage. The four bars show what’s pulling the score down.','#27E2A0','1–100 score']
];
const questions=[
 ['When can I download Peakdial?','Peakdial is 100% free for macOS 13+ and iOS with zero subscriptions, zero ads, and zero telemetry sent off your device.'],
 ['How is the score calculated?','CPU headroom counts for 40% of the score, memory for 35%, system load for 15%, and storage for 10%. Scores from 85 to 100 are Peak, 65–84 are Good, 40–64 are Busy, and anything below 40 is Slow.'],
 ['Does the demo read my Mac?','No. The demo plays sample workloads. Even the burst test uses example results. The native Mac and iOS apps read live telemetry directly from your hardware.']
];
function Brand(){return <a className="brand" href="#overview"><img width="44" height="44" src={icon} alt=""/>Peakdial</a>}
function Demo({end}:{end:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const [scenario,choose]=useState(0),[live,run]=useState(!matchMedia('(prefers-reduced-motion: reduce)').matches);
 useEffect(()=>{const dialog=ref.current!;dialog.showModal();document.body.style.overflow='hidden';return()=>{dialog.close();document.body.style.overflow=''}},[]);
 return <dialog className="theatre" aria-label="Interactive demo" ref={ref} onCancel={end}>
  <div className="stage">
   <div className="stage-bar"><div><img src={icon} width="36" alt=""/>Peakdial demo</div><button onClick={end} aria-label="Exit demo"><X weight="bold"/></button></div>
   <div className="demo-grid"><section className="scenarios"><h2>Try a workload.</h2><p>Switch between sample readings to see how the gauges respond.</p>
    <div className="switches" aria-label="Sample workloads" role="group">{workloads.map((item,i)=><button key={i} onClick={()=>choose(i)} aria-pressed={scenario===i}>{item.name}</button>)}</div>
    <div className="reason" aria-live="polite">{workloads[scenario].note}</div>
    <button className="pause" onClick={()=>run(!live)}>{live?<Pause weight="fill"/>:<Play weight="fill"/>}{live?'Pause':'Resume'} readings</button>
   </section><div className="demo-hud"><GlassTilt><HUD scenario={scenario} live={live} onExit={end}/></GlassTilt></div></div>
  </div>
 </dialog>
}
function Guide(){
 const [index,open]=useState(0),[shown,setShown]=useState(true);
 const sectionRef=useRef<HTMLElement>(null);
 useReveal(sectionRef);
 return <section id="gauges" ref={sectionRef} className="guide-band"><div className="guide wrap"><div className="guide-copy">
  <div className="section-pill"><i style={{background:'#27E2A0'}}/>Live telemetry strip</div>
  <h2>Four gauges.<br/>One glance.</h2>
  <p className="section-lead">Click any dial in the compact HUD to slide open full kernel metrics, sparklines, and instant burst benchmarks.</p>
  <div className="list pd-glass">{sections.map(([label,description,accent,tag],i)=>{
   const expanded=i===index&&shown, Icon=[Cpu,Memory,HardDrive,Speedometer][i];
   return <div className={'item'+(expanded?' open':'')} key={label} style={{'--accent':accent} as CSSProperties}>
    <h3><button aria-expanded={expanded} aria-controls={'description-'+i} onClick={()=>{open(i);setShown(i===index?!expanded:true)}}>
     <span className="item-icon"><Icon weight="duotone"/></span>
     <span className="item-title">{label}<small>{tag}</small></span>
     <span className="item-toggle">{expanded?<Minus weight="bold"/>:<Plus weight="bold"/>}</span>
    </button></h3>
    <p id={'description-'+i} hidden={!expanded}>{description}</p>
   </div>
  })}</div></div>
  <div className="scene pd-glass"><GlassTilt><HUD key={index} start={modes[index]} guideMode={modes[index]} guide fixedTick={index===0?2:0}/></GlassTilt></div>
 </div></section>
}
function Page(){
 const [demo,show]=useState(false);
 const summitRef=useRef<HTMLElement>(null);
 const faqRef=useRef<HTMLElement>(null);
 useHeroScrollDepth(summitRef);
 useReveal(faqRef);
 return <>
  <main><section id="overview" ref={summitRef} className="summit">
   <header className="wrap"><Brand/><nav aria-label="Main navigation"><a href="#overview">Overview</a><a href="#ratings">Ratings</a><a href="#gauges">Gauges</a><a href="#faq">FAQ</a><span><AppleLogo weight="fill"/>macOS &amp; iOS</span></nav></header>
   <div className="hero wrap">
    <div className="copy"><h1>Your Mac,<br/>at a glance.</h1>
     <p>See CPU, memory, and disk activity in real time. Find out what’s slowing your Mac down.</p>
     <div className="actions"><button className="try" onClick={()=>show(true)} aria-haspopup="dialog"><Play weight="fill"/>Try the demo</button><a href="#ratings">Explore ratings<CaretDown weight="bold"/></a></div>
     <div className="store"><AppleLogo weight="fill"/>Free on the App Store for macOS 13+ &amp; iOS</div>
    </div>
    <div className="product"><GlassTilt><HUD/></GlassTilt><div className="hint" title="Interactive preview using sample data"><HandPointing/><span>Click a gauge to explore</span><span>Tap a gauge to explore</span></div></div>
   </div>
  </section>
  <ScrollDialShowcase/>
  <Guide/>
  <section className="faq-band" id="faq" ref={faqRef}><div className="faq wrap">
   <div className="faq-intro">
    <div className="section-pill"><i style={{background:'#FFDA34'}}/>Details &amp; Privacy</div>
    <h2>Questions</h2>
    <p className="section-lead">Built natively in Swift and AppKit for Apple silicon and Intel Macs, plus a companion iOS app.</p>
    <div className="faq-cta">
     <button className="try" onClick={()=>show(true)} aria-haspopup="dialog"><Play weight="fill"/>Try the demo</button>
    </div>
   </div>
   <div className="faq-list">{questions.map(([q,a],i)=><details className="pd-glass" key={q} open={i===0}><summary><span>{q}</span><span className="item-toggle"><Plus weight="bold"/><Minus weight="bold"/></span></summary><p>{a}</p></details>)}</div>
  </div></section></main>
  <footer className="site-footer"><div className="wrap"><div className="footer-dock pd-glass"><Brand/><div className="footer-links"><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><a href="/support.html">Support</a><a className="top-pill" href="#overview">Back to top <ArrowUp weight="bold"/></a></div></div></div></footer>
  {demo&&<Demo end={()=>show(false)}/>}
 </>
}
createRoot(document.getElementById('root')!).render(<Page/>);
