import {useEffect,useId,useRef,useState,type CSSProperties} from 'react';
import {createPortal} from 'react-dom';
import {CaretDown,Stack,Play,ThermometerSimple,X,ArrowsInSimple,ArrowCounterClockwise,Check} from '@phosphor-icons/react';
import {area,curveBasis,line} from 'd3-shape';
import {arc,colors,details,labels,modes,polar,sample,scale,scoreRating,series,titles,type Mode,type Reading} from './model';
import './instrument.css';

const css=(obj:Record<string,string|number>)=>obj as CSSProperties;
export function useTick(running:boolean) {
 const [tick,setTick]=useState(0);
 useEffect(()=>{
  if(!running)return;
  const t=window.setInterval(()=>{if(!document.hidden)setTick(v=>v+1)},1500);
  return ()=>clearInterval(t);
 },[running]);
 return tick;
}
function Spark({mode,tick,scenario}:{mode:Mode,tick:number,scenario:number}){
 const id=useId(), data=series(mode,tick,scenario);
 const x=(_:number,i:number)=>i*6, y=(n:number)=>40*(1-n);
 return <svg className="spark" viewBox="0 0 190 42" preserveAspectRatio="none" aria-hidden="true">
  <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
   <stop stopColor="currentColor" stopOpacity=".35"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/>
  </linearGradient></defs>
  <path fill={'url(#'+id+')'} d={area<number>().x(x).y0(42).y1(y).curve(curveBasis)(data)!}/>
  <path fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.65" d={line<number>().x(x).y(y).curve(curveBasis)(data)!}/>
  <circle cx="186" cy={y(data[31])} r="2.9" fill="currentColor"/>
 </svg>
}
function Dial({mode,state,active,select}:{mode:Mode,state:Reading,active:boolean,select:()=>void}){
 const ratio=state.ratio[mode], color=colors[state.rating[mode]], id=useId();
 const level=scale(mode,state), ticks=Array.from({length:17},(_,i)=>i*14.75-118);
 return <button type="button" aria-label={titles[mode]+', '+state.compact[mode]+', '+state.rating[mode]} aria-pressed={active} onClick={select} className="dial" style={css({'--ink':color})}>
  <svg viewBox="0 0 100 100" aria-hidden="true">
   <defs><radialGradient id={id} cx=".47" cy=".36" r=".65"><stop stopColor="#384d6b"/><stop offset=".71" stopColor="#101c30"/><stop offset="1" stopColor="#050e1d"/></radialGradient>
   <linearGradient id={id+'rim'} x1=".3" x2=".7" y1="0" y2="1"><stop stopColor="#d0e4ff" stopOpacity=".83"/><stop offset=".47" stopColor="#6783a5" stopOpacity=".46"/><stop offset=".75" stopColor="#0d1b2d"/><stop offset="1" stopColor="#8aaacb" stopOpacity=".55"/></linearGradient></defs>
   <circle cx="50" cy="50" r="47.8" fill="#071324" stroke={'url(#'+id+'rim)'} strokeWidth="1.4"/>
   <circle cx="50" cy="50" r="45.7" fill={'url(#'+id+')'} stroke="#bedafa" strokeOpacity=".21" strokeWidth=".8"/>
   {level.levels.map((r,i)=>{
    const start=-118+level.amounts.slice(0,i).reduce((a,b)=>a+b,0)*2.36;
    return <path key={r} fill="none" d={arc(41.7,start,start+level.amounts[i]*2.36)} stroke={colors[r]} strokeOpacity=".24" strokeWidth="5.5"/>;
   })}
   {ticks.map((d,i)=><path key={d} d={'M'+polar(32.6+(i%2)*2.6,d).join(' ')+'L'+polar(38,d).join(' ')} stroke="white" strokeOpacity={i%2?.48:.9} strokeWidth={i%2?.65:1.12}/>)}
   <path className="value-arc" fill="none" d={arc(41.7,-118,-118+236*Math.max(.018,ratio))} stroke={color} strokeWidth="5.9" strokeLinecap="round"/>
   <g className="needle" style={{transform:'rotate('+(-118+236*ratio)+'deg)'}}><path d="M47.7 51 L50 20 L52.3 51 L50 56 Z" fill="#fff"/></g>
   <circle cx="50" cy="50" r="4.8" fill={color}/><circle cx="50" cy="50" r="2.1" fill="#102032"/>
  </svg>
  <span className={'dial-value '+mode}>{state.compact[mode]}</span><span className="dial-name"><i/>{labels[mode]}</span>
 </button>
}
export function Dock({mode,state,select}:{mode:Mode|null,state:Reading,select:(m:Mode)=>void}){
 return <div className="dock" role="group" aria-label="Performance gauges"><div className="dock-glass glass" aria-hidden="true"/>{modes.map(m=><Dial key={m} mode={m} state={state} select={()=>select(m)} active={m===mode}/>)}</div>
}
function Rail({mode,state}:{mode:Mode,state:Reading}){
 const {marker,amounts,levels}=scale(mode,state);
 return <div className="rail" aria-hidden="true">{levels.map((r,i)=><span key={r} style={{color:colors[r],flex:amounts[i]}} className={state.rating[mode]===r?'bright':''}><b/>{r}</span>)}<i style={{left:marker+'%'}}/></div>
}
function Scores({state}:{state:Reading}){
 return <div className="scores">{state.rows.map(([name,n,value])=><div className="reading" key={name} style={css({'--ink':colors[scoreRating(n)]})}>
  <span><i/>{name}</span>
  <div className="meter" role="meter" aria-label={name+' score'} aria-valuenow={Math.round(n)} aria-valuemin={0} aria-valuemax={100}><div style={{width:Math.max(2,n)+'%'}}/></div>
  <span>{value}</span>
 </div>)}</div>
}
type PanelProps={mode:Mode,state:Reading,tick:number,collapse:()=>void,close:()=>void,pin:()=>void,pinned:boolean,bench?:boolean,windowChrome?:boolean};
export function Panel({mode,state,tick,collapse,close,pin,pinned,bench=false,windowChrome=false}:PanelProps) {
 const [test,setTest]=useState<'idle'|'running'|'results'>(bench?'results':'idle');
 const [tested,markTested]=useState(bench);
 const last=useRef(mode);
 useEffect(()=>{
  if(bench){setTest('results');markTested(true);return}
  if(mode!==last.current){setTest('idle');last.current=mode}
  else{setTest('idle')}
 },[mode,bench]);
 useEffect(()=>{
  if(test!=='running')return;
  const timer=setTimeout(()=>{markTested(true);setTest('results')},1350);
  return ()=>clearTimeout(timer);
 },[test]);
 const result=test==='results', name=result?'Burst test':titles[mode], status=state.rating[mode];
 return <section className={'panel glass'+(windowChrome?' has-chrome':'')} style={css({'--tone':result?colors.Peak:colors[status]})} aria-label={name}>
  {windowChrome&&<div className="win-lights" aria-hidden="true"><i className="wl-red"/><i className="wl-yellow"/><i className="wl-green"/></div>}
  <div className="title-row">
   <strong><i/>{name}</strong><span className="rating">{result?'Done':status}</span>
   <button type="button" aria-label="Collapse to gauges" onClick={collapse}><CaretDown weight="bold"/></button>
   <button type="button" aria-label="Close monitor" onClick={close}><X weight="bold"/></button>
  </div>
  <div className={'big-row '+mode}>
   <strong>{result?'128 MB':state.detail[mode]}</strong>
   {result?<span className="testDone"><Check weight="bold"/> Sample results</span>:<Spark mode={mode} tick={tick} scenario={state.scenario}/>}
  </div>
  {result?<div className="benchInfo">Simulated test · No files written</div>:<Rail mode={mode} state={state}/>}
  {mode==='score'&&!result?<Scores state={state}/>:<div className="metrics">
   {(result?details('score',state):tested&&mode==='disk'?[...details('disk',state).slice(0,2),...details('score',state).slice(2)]:details(mode,state)).map(([k,v,sub])=><div key={k}><span>{k}</span><strong>{v}</strong><small>{sub}</small></div>)}
  </div>}
  <div className="bottom-row">
   <button type="button" className="pin" onClick={pin} aria-pressed={pinned} title={pinned?'Return to original position':'Keep gauges visible as you scroll'}>{pinned?<ArrowsInSimple/>:<Stack/>}{pinned?'Dock':'Float Mode'}</button>
   <button type="button" className={'test'+(test==='running'?' is-running':'')} onClick={()=>setTest(test==='idle'?'running':'idle')}>{test==='idle'?<Play weight="bold"/>:<ArrowCounterClockwise/>}{test==='idle'?'Run Stress Test':result?'Back':'Cancel'}</button>
   <span role="status" className={test==='running'?'is-running':''}>{test==='running'?<>Testing sample…</>:<><ThermometerSimple/>Thermal: {state.thermal}</>}</span>
  </div>
 </section>
}
type HUDProps={start?:Mode,scenario?:number,live?:boolean,fixedTick?:number,dockOnly?:boolean,initialTest?:boolean,onExit?:()=>void,guide?:boolean,guideMode?:Mode,windowChrome?:boolean};
export function HUD({start='score',scenario=0,live=false,fixedTick=0,dockOnly=false,initialTest=false,onExit,guide=false,guideMode,windowChrome=false}:HUDProps){
 const [mode,setMode]=useState<Mode|null>(dockOnly?null:start), [closed,hide]=useState(false), [pinned,pin]=useState(false);
 const tick=useTick(live&&!closed)+fixedTick, state=sample(scenario,tick);
 useEffect(()=>{if(guideMode){setMode(guideMode);hide(false)}},[guideMode]);
 function close(){if(onExit)return onExit();hide(true);pin(false)}
 function choose(m:Mode){setMode(m===mode?null:m)}
 const hudNode=<div className={'hud'+(pinned?' pinned':'')+(guide&&!pinned?' guide-hud':'')}>
  {windowChrome&&mode&&!pinned&&<div className="hud-float-chip" aria-hidden="true">
   <span>Available: <strong>{(32-state.mem).toFixed(1)} GB</strong></span>
   <span>CPU Load: <strong>{Math.round(state.cpu)}% · {state.thermal}</strong></span>
  </div>}
  {mode&&<Panel mode={mode} state={state} tick={tick} close={close} collapse={()=>setMode(null)} pin={()=>pin(!pinned)} pinned={pinned} bench={initialTest} windowChrome={windowChrome}/>}
  {(!guide||!mode||pinned)&&<Dock mode={mode} state={state} select={choose}/>}
  {pinned&&!mode&&<button type="button" className="return" onClick={()=>pin(false)}>Return to page</button>}
 </div>;
 return <div className={'hud-slot'+(guide?' guide-slot':'')}>
  {closed?<button type="button" className="restore" onClick={()=>{hide(false);setMode(guideMode||start)}}><ArrowCounterClockwise/>Reopen Peakmaxx</button>:
   (pinned&&typeof document!=='undefined'?createPortal(hudNode,document.body):hudNode)}
 </div>
}
