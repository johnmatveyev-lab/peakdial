import {createRoot} from 'react-dom/client';
import {AppleLogo,WifiHigh,BatteryFull,MagnifyingGlass} from '@phosphor-icons/react';
import {HUD} from './Instrument';
import {colors,sample,type Mode} from './model';
import icon from './assets/Peakdial.png';
import alpine from './assets/alpine.webp';
import altitude from './assets/altitude.webp';
import './site.css';
import './print.css';

const params=new URLSearchParams(location.search);
const kind=params.get('kind')||'mac-ui';
const variant=params.get('variant')||'score';

function MacMenuBar(){
 return <div className="mac-menubar">
  <div className="mac-menu-left">
   <AppleLogo weight="fill"/>
   <strong>PeakMaxx</strong>
   <span>View</span>
   <span>Gauges</span>
   <span>Window</span>
   <span>Help</span>
  </div>
  <div className="mac-menu-right">
   <img src={icon} alt="" className="mac-menu-icon"/>
   <WifiHigh weight="bold"/>
   <MagnifyingGlass weight="bold"/>
   <BatteryFull weight="fill"/>
   <span>Tue Dec 15 &nbsp; 9:41 AM</span>
  </div>
 </div>;
}

/* 1. CLEAN MAC UI REFERENCES (Zero marketing copy — pure handoff spec for coding agent) */
function MacUIRef(){
 if(variant==='dock'){
  return <div className="artboard mac-ui-dock">
   <img src={alpine} alt="" className="ab-bg"/>
   <div className="dock-stage">
    <HUD dockOnly scenario={0} fixedTick={0}/>
   </div>
  </div>;
 }
 if(variant==='states'){
  const configs:[string,number,Mode][]=[
   [`Peak · ${sample(1,0).score} / 100`,1,'score'],
   [`Good · ${sample(0,0).score} / 100`,0,'score'],
   [`Busy · ${sample(2,0).score} / 100`,2,'score'],
   [`Slow · ${sample(3,0).score} / 100`,3,'score']
  ];
  return <div className="artboard mac-ui-states">
   <img src={altitude} alt="" className="ab-bg ab-dim"/>
   <div className="states-grid">
    {configs.map(([label,sc,m])=><div className="state-cell" key={label}>
     <div className="state-cap">{label}</div>
     <div className="state-hud"><HUD start={m} scenario={sc} fixedTick={0}/></div>
    </div>)}
   </div>
  </div>;
 }
 const map:Record<string,{mode:Mode;scenario:number;tick:number;bench?:boolean}>={
  score:{mode:'score',scenario:0,tick:0},
  cpu:{mode:'cpu',scenario:0,tick:2},
  ram:{mode:'ram',scenario:0,tick:0},
  disk:{mode:'disk',scenario:0,tick:0},
  bench:{mode:'disk',scenario:0,tick:0,bench:true}
 };
 const cfg=map[variant]||map.score;
 return <div className="artboard mac-ui-single">
  <img src={alpine} alt="" className="ab-bg"/>
  <div className="mac-ui-center">
   <HUD start={cfg.mode} scenario={cfg.scenario} fixedTick={cfg.tick} initialTest={cfg.bench}/>
  </div>
 </div>;
}

/* 2. MAC APP STORE MOCKUPS (2880 x 1800 — Apple 16:10 Retina spec) */
interface MacStoreSpec{
 headline:string;
 sub:string;
 mode:Mode;
 scenario:number;
 tick:number;
 bench?:boolean;
 bg:string;
}
const MAC_STORE:Record<string,MacStoreSpec>={
 '01':{
  headline:'Your Mac,\nat a glance.',
  sub:'Four dock-sized gauges track CPU, memory, disk I/O, and overall system speed in real time.',
  mode:'score',scenario:0,tick:0,bg:altitude
 },
 '02':{
  headline:'Spot CPU spikes\nand thermal load.',
  sub:'Inspect user vs. system activity, busiest core load, and live thermal state without leaving your workspace.',
  mode:'cpu',scenario:0,tick:2,bg:alpine
 },
 '03':{
  headline:'Memory pressure,\nmade clear.',
  sub:'Track active, wired, compressed RAM, and swap activity on a single glass panel.',
  mode:'ram',scenario:0,tick:0,bg:alpine
 },
 '04':{
  headline:'Spot SSD bottlenecks\nas they start.',
  sub:'Read live disk throughput, IOPS, and free capacity together—even a quiet drive stalls when nearly full.',
  mode:'disk',scenario:0,tick:0,bg:altitude
 },
 '05':{
  headline:'Instant hardware\nburst benchmarks.',
  sub:'Run a fast 128 MB burst test for single-core speed, memory bandwidth, and sustained disk throughput.',
  mode:'disk',scenario:0,tick:0,bench:true,bg:alpine
 }
};

function MacStoreMockup(){
 const spec=MAC_STORE[variant]||MAC_STORE['01'];
 return <div className="artboard mac-store">
  <img src={spec.bg} alt="" className="ab-bg"/>
  <div className="mac-store-scrim"/>
  <MacMenuBar/>
  <div className="mac-store-body">
   <div className="mac-store-copy">
    <div className="store-brand"><img src={icon} alt=""/><span>PeakMaxx</span></div>
    <h1>{spec.headline.split('\n').map((line,i)=><span key={i}>{line}{i===0&&<br/>}</span>)}</h1>
    <p>{spec.sub}</p>
    <div className="store-tiers">
     {(['Peak','Good','Busy','Slow'] as const).map(t=><span key={t} style={{color:colors[t]}}><i style={{background:colors[t]}}/>{t}</span>)}
    </div>
   </div>
   <div className="mac-store-hud">
    <HUD start={spec.mode} scenario={spec.scenario} fixedTick={spec.tick} initialTest={spec.bench}/>
   </div>
  </div>
 </div>;
}

/* 3. IPHONE APP STORE CONCEPTS (1320 x 2868 — Apple iPhone 6.9" spec using real iOS 26 Liquid Glass captures) */
const IPHONE_STORE:Record<string,{headline:string;sub:string;img:string}>={
 '01':{
  headline:'System speed,\nin Liquid Glass.',
  sub:'Overall performance score with headroom breakdown across CPU, RAM, load, and SSD.',
  img:'/@fs/Users/john/Documents/Codex/2026-12-15/i-built-this-ios-app-it/work/native/score.png'
 },
 '02':{
  headline:'Live CPU load\nand peak cores.',
  sub:'Follow real-time sparklines, busiest core usage, and thermal state at a glance.',
  img:'/@fs/Users/john/Documents/Codex/2026-12-15/i-built-this-ios-app-it/work/native/cpu.png'
 },
 '03':{
  headline:'Memory pressure\nmade clear.',
  sub:'Monitor active, wired, compressed memory, and swap without deciphering tables.',
  img:'/@fs/Users/john/Documents/Codex/2026-12-15/i-built-this-ios-app-it/work/native/ram.png'
 },
 '04':{
  headline:'Disk speed and\nfree space together.',
  sub:'See live MB/s throughput, IOPS, and boot SSD capacity in one four-tier rail.',
  img:'/@fs/Users/john/Documents/Codex/2026-12-15/i-built-this-ios-app-it/work/native/disk.png'
 }
};

function IPhoneStoreMockup(){
 const spec=IPHONE_STORE[variant]||IPHONE_STORE['01'];
 return <div className="artboard iphone-store">
  <img src={altitude} alt="" className="ab-bg iphone-bg"/>
  <div className="iphone-scrim"/>
  <div className="iphone-head">
   <div className="store-brand iphone-brand"><img src={icon} alt=""/><span>PeakMaxx</span></div>
   <h1>{spec.headline.split('\n').map((line,i)=><span key={i}>{line}{i===0&&<br/>}</span>)}</h1>
   <p>{spec.sub}</p>
  </div>
  <div className="iphone-frame-wrap">
   <div className="iphone-bezel">
    <img src={spec.img} alt="PeakMaxx iOS 26 Liquid Glass screen"/>
   </div>
  </div>
 </div>;
}

/* 4. BRAND & DESIGN SYSTEM SHEET (2400 x 1500) */
function BrandSheet(){
 const swatches=[
  {name:'Peak',range:'85–100',hex:'#27E2A0',swift:'(0.16, 0.86, 0.56)'},
  {name:'Good',range:'65–84',hex:'#FFDA34',swift:'(0.98, 0.82, 0.18)'},
  {name:'Busy',range:'40–64',hex:'#FF993A',swift:'(0.98, 0.52, 0.16)'},
  {name:'Slow',range:'0–39',hex:'#FF606B',swift:'(0.96, 0.27, 0.32)'}
 ];
 const surfaces=[
  {name:'Midnight Canvas',hex:'#091120',note:'Page & backdrop ground'},
  {name:'Glass Panel Fill',hex:'rgba(10, 23, 43, 0.70)',note:'37px blur · 1.27 saturate'},
  {name:'Dock Capsule',hex:'rgba(18, 36, 66, 0.63)',note:'4-gauge strip container'},
  {name:'Ice Specular Rim',hex:'rgba(206, 223, 255, 0.52)',note:'1px inner bevel hairline'}
 ];
 return <div className="artboard brand-sheet">
  <div className="bs-header">
   <div className="bs-lockup">
    <img src={icon} alt="PeakMaxx Icon" className="bs-icon-lg"/>
    <div>
     <h1>PeakMaxx</h1>
     <p>Brand Identity &amp; Design System Reference · macOS 13+ &amp; iOS 26 Liquid Glass</p>
    </div>
   </div>
   <div className="bs-icon-sizes">
    {[112,72,48,32].map(s=><div key={s} className="bs-size-item">
     <img src={icon} width={s} height={s} alt=""/>
     <span>{s}px</span>
    </div>)}
   </div>
  </div>

  <div className="bs-grid">
   <div className="bs-card">
    <h2>Status Inks (4-Tier Scale)</h2>
    <div className="bs-swatches">
     {swatches.map(sw=><div key={sw.name} className="bs-swatch">
      <div className="bs-chip" style={{background:sw.hex}}/>
      <strong>{sw.name}</strong>
      <span>{sw.hex}</span>
      <small>Score {sw.range} · NSColor {sw.swift}</small>
     </div>)}
    </div>
   </div>

   <div className="bs-card">
    <h2>Glass Materials &amp; Surfaces</h2>
    <div className="bs-surfaces">
     {surfaces.map(sf=><div key={sf.name} className="bs-surface-row">
      <div className="bs-surface-dot" style={{background:sf.hex}}/>
      <div>
       <strong>{sf.name}</strong>
       <span>{sf.hex} · {sf.note}</span>
      </div>
     </div>)}
    </div>
   </div>

   <div className="bs-card">
    <h2>Typography &amp; Numerals</h2>
    <div className="bs-type">
     <div className="bs-type-display">SF Pro Display · 79 / 100</div>
     <div className="bs-type-sub">System font preserved across macOS AppKit, iOS SwiftUI/Expo, and Web. All live telemetry enforces <code>tabular-nums</code> so digits never jitter.</div>
     <div className="bs-weights">
      <span><strong>40%</strong> CPU Headroom</span>
      <span><strong>35%</strong> RAM Headroom</span>
      <span><strong>15%</strong> System Load</span>
      <span><strong>10%</strong> SSD &amp; I/O</span>
     </div>
    </div>
   </div>

   <div className="bs-card bs-preview-card">
    <h2>Component Scale</h2>
    <div className="bs-dock-wrap">
     <HUD dockOnly scenario={0} fixedTick={0}/>
    </div>
   </div>
  </div>
 </div>;
}

/* 3B. IPAD 13" APP STORE CONCEPTS (2064 x 2752 — Apple iPad Pro 13" M4 spec) */
const IPAD_STORE:Record<string,{headline:string;sub:string;mode:Mode;scenario:number;tick:number;bench?:boolean}>={
 '01':{
  headline:'System speed,\nin Liquid Glass.',
  sub:'Overall 1–100 performance score with live headroom across CPU, RAM, load, and storage.',
  mode:'score',scenario:0,tick:0
 },
 '02':{
  headline:'Live CPU load\nand peak cores.',
  sub:'Follow real-time sparklines, busiest core usage, and thermal state at a glance on iPad.',
  mode:'cpu',scenario:0,tick:2
 },
 '03':{
  headline:'Memory pressure\nmade clear.',
  sub:'Monitor App, Wired, and Compressed RAM alongside headroom without deciphering tables.',
  mode:'ram',scenario:0,tick:0
 },
 '04':{
  headline:'Disk speed and\nfree space together.',
  sub:'See live storage headroom, throughput, and on-demand uncached burst benchmarks in one rail.',
  mode:'disk',scenario:0,tick:0
 }
};

function IPadStoreMockup(){
 const spec=IPAD_STORE[variant]||IPAD_STORE['01'];
 return <div className="artboard ipad-store">
  <img src={altitude} alt="" className="ab-bg iphone-bg"/>
  <div className="iphone-scrim"/>
  <div className="ipad-head">
   <div className="store-brand ipad-brand"><img src={icon} alt=""/><span>PeakMaxx</span></div>
   <h1>{spec.headline.split('\n').map((line,i)=><span key={i}>{line}{i===0&&<br/>}</span>)}</h1>
   <p>{spec.sub}</p>
   <div className="store-tiers ipad-tiers">
    {(['Peak','Good','Busy','Slow'] as const).map(t=><span key={t} style={{color:colors[t]}}><i style={{background:colors[t]}}/>{t}</span>)}
   </div>
  </div>
  <div className="ipad-frame-wrap">
   <div className="ipad-bezel">
    <div className="ipad-screen">
     <img src={alpine} alt="" className="ab-bg"/>
     <div className="ipad-statusbar">
      <span>9:41 &nbsp; Tue Dec 15</span>
      <span className="ipad-status-right"><WifiHigh weight="bold"/><BatteryFull weight="fill"/><span>100%</span></span>
     </div>
     <div className="ipad-app-top">
      <div className="ipad-app-brand"><img src={icon} alt=""/><span>PeakMaxx</span></div>
      <div className="ipad-source-pill">iPad Pro · Live telemetry</div>
     </div>
     <div className="ipad-hud-stage">
      <HUD start={spec.mode} scenario={spec.scenario} fixedTick={spec.tick} initialTest={spec.bench}/>
     </div>
    </div>
   </div>
  </div>
 </div>;
}

function Studio(){
 if(kind==='mac-store')return <MacStoreMockup/>;
 if(kind==='iphone-store')return <IPhoneStoreMockup/>;
 if(kind==='ipad-store')return <IPadStoreMockup/>;
 if(kind==='brand-sheet')return <BrandSheet/>;
 return <MacUIRef/>;
}

createRoot(document.getElementById('root')!).render(<Studio/>);
