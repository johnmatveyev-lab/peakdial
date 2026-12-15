import {useEffect,useRef,useState,type CSSProperties,type PointerEvent as ReactPointerEvent} from 'react';
import * as THREE from 'three';
import {arc,colors,polar,type Rating} from './model';

export interface TierStop{
 rating:Rating;
 range:string;
 score:number;
 workload:string;
 headline:string;
 detail:string;
 cpu:string;
 ram:string;
 disk:string;
 thermal:string;
 rotY:number;
 rotX:number;
 camZ:number;
}

export const TIER_STOPS:TierStop[]=[
 {
  rating:'Peak',
  range:'85–100',
  score:100,
  workload:'At rest',
  headline:'Full headroom across every core.',
  detail:'CPU, memory, and storage stay wide open. Peakdial stays quiet in its four-gauge strip until load climbs.',
  cpu:'8% CPU',
  ram:'19.5 GB free',
  disk:'340 GB SSD',
  thermal:'Cool',
  rotY:-0.28,
  rotX:0.12,
  camZ:6.85
 },
 {
  rating:'Good',
  range:'65–84',
  score:79,
  workload:'Everyday',
  headline:'Steady speed with one early warning.',
  detail:'Everyday work feels smooth at 79, while the red disk dial flags a nearly full SSD before it turns into a stall.',
  cpu:'14% CPU',
  ram:'10.3 GB free',
  disk:'41 GB SSD',
  thermal:'Cool',
  rotY:-0.05,
  rotX:0.05,
  camZ:6.65
 },
 {
  rating:'Busy',
  range:'40–64',
  score:45,
  workload:'Video export',
  headline:'Heavy load shifting into amber.',
  detail:'Rendering saturates CPU cores and pushes sustained SSD writes. Open the busiest dial to verify thermals and throughput.',
  cpu:'78% CPU',
  ram:'9.0 GB free',
  disk:'170 MB/s',
  thermal:'Warm',
  rotY:0.18,
  rotX:0.09,
  camZ:6.50
 },
 {
  rating:'Slow',
  range:'0–39',
  score:21,
  workload:'Multitasking',
  headline:'Bottleneck pinpointed immediately.',
  detail:'Memory pressure, high load average, and heat converge. The four bars show which subsystem to relieve first.',
  cpu:'83% CPU',
  ram:'1.2 GB free',
  disk:'108 MB/s',
  thermal:'Hot',
  rotY:0.31,
  rotX:-0.06,
  camZ:6.38
 }
];

const START_DEG=-118;
const SWEEP_DEG=236;
const ZONE_FRACS:[Rating,number,number][]=[
 ['Slow',0,0.40],
 ['Busy',0.40,0.65],
 ['Good',0.65,0.85],
 ['Peak',0.85,1.00]
];

function lerp(a:number,b:number,t:number){return a+(b-a)*t}
function clamp01(v:number){return Math.min(1,Math.max(0,v))}
function scoreToColorHex(score:number):string{
 if(score>=85)return colors.Peak;
 if(score>=65)return colors.Good;
 if(score>=40)return colors.Busy;
 return colors.Slow;
}
function scoreToRating(score:number):Rating{
 if(score>=85)return 'Peak';
 if(score>=65)return 'Good';
 if(score>=40)return 'Busy';
 return 'Slow';
}

function interpolateStops(progress:number){
 const p=clamp01(progress);
 const scaled=p*(TIER_STOPS.length-1);
 const i=Math.min(TIER_STOPS.length-2,Math.floor(scaled));
 const frac=scaled-i;
 const smooth=frac*frac*(3-2*frac);
 const a=TIER_STOPS[i], b=TIER_STOPS[i+1];
 const score=lerp(a.score,b.score,smooth);
 const activeIndex=Math.min(TIER_STOPS.length-1,Math.round(scaled));
 return {
  score,
  rating:scoreToRating(score),
  activeIndex,
  rotY:lerp(a.rotY,b.rotY,smooth),
  rotX:lerp(a.rotX,b.rotX,smooth),
  camZ:lerp(a.camZ,b.camZ,smooth)
 };
}

function createStudioEnvironment(renderer:THREE.WebGLRenderer):THREE.Texture{
 const pmrem=new THREE.PMREMGenerator(renderer);
 pmrem.compileEquirectangularShader();
 const envScene=new THREE.Scene();
 envScene.background=new THREE.Color('#061022');

 const skyGeo=new THREE.SphereGeometry(20,32,20);
 const skyCanvas=document.createElement('canvas');
 skyCanvas.width=512;
 skyCanvas.height=256;
 const ctx=skyCanvas.getContext('2d');
 if(ctx){
  const g=ctx.createLinearGradient(0,0,0,256);
  g.addColorStop(0,'#0b1d42');
  g.addColorStop(0.36,'#1f4888');
  g.addColorStop(0.50,'#ffb686');
  g.addColorStop(0.58,'#d1776a');
  g.addColorStop(0.70,'#112445');
  g.addColorStop(1,'#040a16');
  ctx.fillStyle=g;
  ctx.fillRect(0,0,512,256);

  // Soft studio highlight strips for crisp machined bezel reflections
  const spec1=ctx.createRadialGradient(130,68,8,130,68,95);
  spec1.addColorStop(0,'rgba(225,244,255,0.95)');
  spec1.addColorStop(1,'rgba(225,244,255,0)');
  ctx.fillStyle=spec1;
  ctx.fillRect(0,0,512,256);

  const spec2=ctx.createRadialGradient(385,126,6,385,126,88);
  spec2.addColorStop(0,'rgba(255,196,152,0.75)');
  spec2.addColorStop(1,'rgba(255,196,152,0)');
  ctx.fillStyle=spec2;
  ctx.fillRect(0,0,512,256);
 }
 const skyTex=new THREE.CanvasTexture(skyCanvas);
 skyTex.colorSpace=THREE.SRGBColorSpace;
 const skyMat=new THREE.MeshBasicMaterial({map:skyTex,side:THREE.BackSide});
 envScene.add(new THREE.Mesh(skyGeo,skyMat));

 const rt=pmrem.fromScene(envScene,0.035);
 skyGeo.dispose();
 skyMat.dispose();
 skyTex.dispose();
 pmrem.dispose();
 return rt.texture;
}

function createDialFaceTexture():THREE.CanvasTexture{
 const size=1024;
 const c=document.createElement('canvas');
 c.width=size;
 c.height=size;
 const ctx=c.getContext('2d')!;
 const cx=size/2, cy=size/2;

 // Recessed sapphire-slate radial face matching Instrument.tsx
 const bg=ctx.createRadialGradient(cx*0.94,cy*0.74,size*0.03,cx,cy,size*0.5);
 bg.addColorStop(0,'#2b4162');
 bg.addColorStop(0.55,'#0f1c32');
 bg.addColorStop(0.88,'#071224');
 bg.addColorStop(1,'#040a16');
 ctx.fillStyle=bg;
 ctx.fillRect(0,0,size,size);

 // Fine concentric brushed instrument rings
 for(let r=90;r<465;r+=26){
  ctx.beginPath();
  ctx.arc(cx,cy,r,0,Math.PI*2);
  ctx.strokeStyle=r===332||r===425?'rgba(198,224,255,0.12)':'rgba(180,212,255,0.035)';
  ctx.lineWidth=r===332?2:1.2;
  ctx.stroke();
 }

 // Subtle scale numerals along inner track (0, 40, 65, 85, 100)
 const marks:[number,string][]=[[0,'0'],[40,'40'],[65,'65'],[85,'85'],[100,'100']];
 ctx.font='600 32px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
 ctx.textAlign='center';
 ctx.textBaseline='middle';
 ctx.fillStyle='rgba(205,224,250,0.44)';
 for(const [val,label] of marks){
  const deg=START_DEG+SWEEP_DEG*(val/100);
  const rad=(deg-90)*Math.PI/180;
  const rx=cx+Math.cos(rad)*286;
  const ry=cy+Math.sin(rad)*286;
  ctx.fillText(label,rx,ry);
 }

 // Bottom instrument caption
 ctx.font='600 26px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
 ctx.fillStyle='rgba(210,228,255,0.42)';
 ctx.fillText('SYSTEM SCORE',cx,cy+232);

 const tex=new THREE.CanvasTexture(c);
 tex.colorSpace=THREE.SRGBColorSpace;
 tex.anisotropy=8;
 return tex;
}

function buildArcGeometry(radius:number,tubeRadius:number,fromDeg:number,toDeg:number,segments=64):THREE.TubeGeometry{
 const span=Math.max(1.5,toDeg-fromDeg);
 const pts:THREE.Vector3[]=[];
 for(let i=0;i<=segments;i++){
  const deg=fromDeg+(span*i)/segments;
  const rad=(90-deg)*Math.PI/180;
  pts.push(new THREE.Vector3(Math.cos(rad)*radius,Math.sin(rad)*radius,0));
 }
 const curve=new THREE.CatmullRomCurve3(pts);
 return new THREE.TubeGeometry(curve,segments,tubeRadius,16,false);
}

interface DialCanvasProps{
 progressRef:React.MutableRefObject<number>;
 reducedMotion:boolean;
 activeStop:TierStop;
 displayScore:number;
}

function FallbackDial({score,rating}:{score:number;rating:Rating}){
 const ratio=clamp01(score/100);
 const color=colors[rating];
 const ticks=Array.from({length:17},(_,i)=>i*14.75-118);
 return <div className="dial3d-fallback" style={{'--tier-ink':color} as CSSProperties}>
  <svg viewBox="0 0 100 100" aria-hidden="true">
   <defs>
    <radialGradient id="dial3d-fb-face" cx=".45" cy=".34" r=".66">
     <stop stopColor="#3a5275"/><stop offset=".68" stopColor="#101d32"/><stop offset="1" stopColor="#050d1c"/>
    </radialGradient>
    <linearGradient id="dial3d-fb-rim" x1=".2" y1="0" x2=".8" y2="1">
     <stop stopColor="#e3f0ff" stopOpacity=".9"/><stop offset=".45" stopColor="#6884a8" stopOpacity=".5"/>
     <stop offset=".78" stopColor="#0d1b2f"/><stop offset="1" stopColor="#94b5d8" stopOpacity=".65"/>
    </linearGradient>
   </defs>
   <circle cx="50" cy="50" r="48" fill="#071223" stroke="url(#dial3d-fb-rim)" strokeWidth="2.2"/>
   <circle cx="50" cy="50" r="44.8" fill="url(#dial3d-fb-face)" stroke="#cde2ff" strokeOpacity=".22" strokeWidth=".7"/>
   {ZONE_FRACS.map(([r,a,b])=><path key={r} fill="none" d={arc(40.2,START_DEG+SWEEP_DEG*a,START_DEG+SWEEP_DEG*b)} stroke={colors[r]} strokeOpacity=".26" strokeWidth="5.2"/>)}
   {ticks.map((d,i)=><path key={d} d={'M'+polar(31.2+(i%2)*2.4,d).join(' ')+'L'+polar(36.4,d).join(' ')} stroke="white" strokeOpacity={i%2?.45:.9} strokeWidth={i%2?.65:1.1}/>)}
   <path fill="none" d={arc(40.2,START_DEG,START_DEG+SWEEP_DEG*Math.max(.02,ratio))} stroke={color} strokeWidth="5.6" strokeLinecap="round"/>
   <g style={{transformOrigin:'50% 50%',transform:`rotate(${START_DEG+SWEEP_DEG*ratio}deg)`}}>
    <path d="M47.6 52 L50 18.5 L52.4 52 L50 57.5 Z" fill="#fff"/>
   </g>
   <circle cx="50" cy="50" r="5.2" fill={color}/><circle cx="50" cy="50" r="2.2" fill="#0d1c30"/>
  </svg>
 </div>;
}

function Dial3DCanvas({progressRef,reducedMotion,activeStop,displayScore}:DialCanvasProps){
 const hostRef=useRef<HTMLDivElement>(null);
 const pointerRef=useRef({tx:0,ty:0,cx:0,cy:0,down:false});
 const [webglFailed,setWebglFailed]=useState(false);

 useEffect(()=>{
  const host=hostRef.current;
  if(!host)return;

  let renderer:THREE.WebGLRenderer;
  try{
   renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
  }catch{
   setWebglFailed(true);
   return;
  }

  THREE.ColorManagement.enabled=true;
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.18;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
  renderer.domElement.className='dial3d-canvas';
  renderer.domElement.setAttribute('aria-hidden','true');
  host.appendChild(renderer.domElement);

  const scene=new THREE.Scene();
  const envTex=createStudioEnvironment(renderer);
  scene.environment=envTex;

  const camera=new THREE.PerspectiveCamera(32,1,0.1,40);
  camera.position.set(0,0.06,5.55);

  // Lighting: cool alpine key + warm alpenglow rim + dynamic needle-tip accent
  const keyLight=new THREE.DirectionalLight('#d8ebff',2.2);
  keyLight.position.set(-3.2,4.1,5.2);
  scene.add(keyLight);

  const rimLight=new THREE.DirectionalLight('#ff9e72',1.55);
  rimLight.position.set(4.0,1.8,-2.2);
  scene.add(rimLight);

  const fillLight=new THREE.HemisphereLight('#5c8de0','#081222',0.9);
  scene.add(fillLight);

  const needleGlow=new THREE.PointLight('#27E2A0',2.4,4.2,1.6);
  needleGlow.position.set(0.8,0.8,0.65);
  scene.add(needleGlow);

  // Root instrument assembly
  const dialGroup=new THREE.Group();
  scene.add(dialGroup);

  const disposables:{dispose:()=>void}[]=[];
  const track=<T extends {dispose:()=>void}>(x:T):T=>{disposables.push(x);return x};

  // 1. Machined anodized chassis (LatheGeometry around Z -> rotated to face +Z)
  const housingPts=[
   new THREE.Vector2(0.0,-0.34),
   new THREE.Vector2(1.42,-0.34),
   new THREE.Vector2(1.58,-0.22),
   new THREE.Vector2(1.62,0.02),
   new THREE.Vector2(1.60,0.17),
   new THREE.Vector2(1.52,0.24),
   new THREE.Vector2(1.42,0.22),
   new THREE.Vector2(1.37,0.04),
   new THREE.Vector2(1.34,-0.06),
   new THREE.Vector2(0.0,-0.06)
  ];
  const housingGeo=track(new THREE.LatheGeometry(housingPts,96));
  housingGeo.rotateX(Math.PI/2);
  const housingMat=track(new THREE.MeshStandardMaterial({
   color:'#1c2b43',
   metalness:0.86,
   roughness:0.24,
   envMapIntensity:1.35
  }));
  dialGroup.add(new THREE.Mesh(housingGeo,housingMat));

  // 2. Precision chamfered platinum outer rim
  const rimGeo=track(new THREE.TorusGeometry(1.525,0.042,24,108));
  const rimMat=track(new THREE.MeshPhysicalMaterial({
   color:'#a8c7ec',
   metalness:0.9,
   roughness:0.15,
   clearcoat:1,
   clearcoatRoughness:0.08,
   envMapIntensity:1.6
  }));
  const rimMesh=new THREE.Mesh(rimGeo,rimMat);
  rimMesh.position.z=0.22;
  dialGroup.add(rimMesh);

  // 3. Recessed sapphire-slate dial face with concentric graduations
  const faceTex=track(createDialFaceTexture());
  const faceGeo=track(new THREE.CircleGeometry(1.37,96));
  const faceMat=track(new THREE.MeshStandardMaterial({
   map:faceTex,
   metalness:0.25,
   roughness:0.46,
   envMapIntensity:0.75
  }));
  const faceMesh=new THREE.Mesh(faceGeo,faceMat);
  faceMesh.position.z=-0.045;
  dialGroup.add(faceMesh);

  // 4. Four background zone arcs (Slow / Busy / Good / Peak)
  for(const [r,a,b] of ZONE_FRACS){
   const gap=0.008;
   const fromD=START_DEG+SWEEP_DEG*(a+(a>0?gap:0));
   const toD=START_DEG+SWEEP_DEG*(b-(b<1?gap:0));
   const zGeo=track(buildArcGeometry(1.17,0.052,fromD,toD,32));
   const zMat=track(new THREE.MeshStandardMaterial({
    color:colors[r],
    emissive:colors[r],
    emissiveIntensity:0.18,
    metalness:0.2,
    roughness:0.35,
    transparent:true,
    opacity:0.32
   }));
   const zMesh=new THREE.Mesh(zGeo,zMat);
   zMesh.position.z=0.012;
   dialGroup.add(zMesh);
  }

  // 5. Physical 3D metallic tick marks (17 graduations)
  const majorTickGeo=track(new THREE.BoxGeometry(0.022,0.145,0.03));
  const minorTickGeo=track(new THREE.BoxGeometry(0.013,0.082,0.024));
  const majorTickMat=track(new THREE.MeshStandardMaterial({color:'#f2f8ff',metalness:0.75,roughness:0.18,emissive:'#9ec4ff',emissiveIntensity:0.15}));
  const minorTickMat=track(new THREE.MeshStandardMaterial({color:'#9ab5d8',metalness:0.65,roughness:0.28}));
  for(let i=0;i<17;i++){
   const deg=START_DEG+i*(SWEEP_DEG/16);
   const rad=(90-deg)*Math.PI/180;
   const isMajor=i%2===0;
   const tick=new THREE.Mesh(isMajor?majorTickGeo:minorTickGeo,isMajor?majorTickMat:minorTickMat);
   const r=isMajor?0.975:1.005;
   tick.position.set(Math.cos(rad)*r,Math.sin(rad)*r,0.01);
   tick.rotation.z=rad-Math.PI/2;
   dialGroup.add(tick);
  }

  // 6. Active glowing progress arc — built with fixed 96-segment mesh updated via smooth scale/drawRange
  const ACTIVE_SEGS=96;
  const fullActiveGeo=track(buildArcGeometry(1.17,0.058,START_DEG,START_DEG+SWEEP_DEG,ACTIVE_SEGS));
  const activeArcMat=track(new THREE.MeshStandardMaterial({
   color:'#27E2A0',
   emissive:'#27E2A0',
   emissiveIntensity:0.52,
   metalness:0.08,
   roughness:0.28
  }));
  const activeArcMesh=new THREE.Mesh(fullActiveGeo,activeArcMat);
  activeArcMesh.position.z=0.03;
  dialGroup.add(activeArcMesh);

  // Rounded glowing start & tip caps for the active arc
  const capGeo=track(new THREE.SphereGeometry(0.058,18,14));
  const startCap=new THREE.Mesh(capGeo,activeArcMat);
  const startRad=(90-START_DEG)*Math.PI/180;
  startCap.position.set(Math.cos(startRad)*1.17,Math.sin(startRad)*1.17,0.03);
  dialGroup.add(startCap);

  const endCap=new THREE.Mesh(capGeo,activeArcMat);
  dialGroup.add(endCap);

  // 7. Sculpted 3D tapered needle + machined hub
  const needlePivot=new THREE.Group();
  needlePivot.position.z=0.075;
  dialGroup.add(needlePivot);

  const bladeShape=new THREE.Shape();
  bladeShape.moveTo(-0.044,-0.16);
  bladeShape.lineTo(-0.014,0.96);
  bladeShape.lineTo(0,1.03);
  bladeShape.lineTo(0.014,0.96);
  bladeShape.lineTo(0.044,-0.16);
  bladeShape.lineTo(0,-0.22);
  bladeShape.closePath();

  const bladeGeo=track(new THREE.ExtrudeGeometry(bladeShape,{depth:0.032,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:0.008,bevelThickness:0.008}));
  const bladeMat=track(new THREE.MeshPhysicalMaterial({
   color:'#ffffff',
   metalness:0.18,
   roughness:0.14,
   clearcoat:1,
   emissive:'#dceeff',
   emissiveIntensity:0.2
  }));
  const bladeMesh=new THREE.Mesh(bladeGeo,bladeMat);
  bladeMesh.position.z=-0.01;
  needlePivot.add(bladeMesh);

  const hubOuterGeo=track(new THREE.CylinderGeometry(0.155,0.175,0.08,48));
  hubOuterGeo.rotateX(Math.PI/2);
  const hubOuterMat=track(new THREE.MeshStandardMaterial({
   color:'#27E2A0',
   emissive:'#27E2A0',
   emissiveIntensity:0.55,
   metalness:0.4,
   roughness:0.2
  }));
  const hubOuter=new THREE.Mesh(hubOuterGeo,hubOuterMat);
  hubOuter.position.z=0.035;
  needlePivot.add(hubOuter);

  const hubInnerGeo=track(new THREE.CylinderGeometry(0.075,0.075,0.095,36));
  hubInnerGeo.rotateX(Math.PI/2);
  const hubInnerMat=track(new THREE.MeshStandardMaterial({color:'#0d1c30',metalness:0.85,roughness:0.2}));
  const hubInner=new THREE.Mesh(hubInnerGeo,hubInnerMat);
  hubInner.position.z=0.045;
  needlePivot.add(hubInner);

  // 8. Domed optical crystal lens
  const domeGeo=track(new THREE.SphereGeometry(2.65,64,32,0,Math.PI*2,0,0.56));
  domeGeo.rotateX(Math.PI/2);
  const domeMat=track(new THREE.MeshPhysicalMaterial({
   color:'#dceeff',
   transparent:true,
   opacity:0.13,
   roughness:0.04,
   metalness:0.05,
   clearcoat:1,
   clearcoatRoughness:0.04,
   reflectivity:1,
   envMapIntensity:1.8,
   depthWrite:false
  }));
  const domeMesh=new THREE.Mesh(domeGeo,domeMat);
  domeMesh.position.z=-2.08;
  dialGroup.add(domeMesh);

  // 9. Subtle orbiting Liquid Glass accent ring floating behind the housing
  const haloRingGeo=track(new THREE.TorusGeometry(1.86,0.014,16,120));
  const haloRingMat=track(new THREE.MeshPhysicalMaterial({
   color:'#b7d7ff',
   emissive:'#27E2A0',
   emissiveIntensity:0.24,
   transparent:true,
   opacity:0.38,
   roughness:0.12,
   metalness:0.65,
   clearcoat:1
  }));
  const haloRing=new THREE.Mesh(haloRingGeo,haloRingMat);
  haloRing.position.z=-0.26;
  scene.add(haloRing);

  const resize=()=>{
   const w=Math.max(240,host.clientWidth);
   const h=Math.max(240,host.clientHeight);
   camera.aspect=w/h;
   camera.updateProjectionMatrix();
   renderer.setSize(w,h,false);
  };
  resize();
  const ro=new ResizeObserver(resize);
  ro.observe(host);

  let inView=true;
  const io=new IntersectionObserver(([entry])=>{inView=entry.isIntersecting},{threshold:0.02});
  io.observe(host);

  // Smoothed state for cinematic scrubbing
  let curProgress=progressRef.current;
  const curColor=new THREE.Color(colors.Peak);
  const targetColor=new THREE.Color(colors.Peak);
  const totalIndexCount=fullActiveGeo.index?fullActiveGeo.index.count:0;
  const radialSegs=16;
  let raf=0;
  let clockT=0;
  let lastNow=performance.now();

  const renderFrame=(now:number)=>{
   raf=requestAnimationFrame(renderFrame);
   if(!inView||document.hidden){lastNow=now;return}
   const dt=Math.min(0.05,(now-lastNow)/1000);
   lastNow=now;
   clockT+=dt;

   const targetP=progressRef.current;
   const damp=reducedMotion?1:1-Math.exp(-dt*16);
   curProgress=lerp(curProgress,targetP,damp);

   const st=interpolateStops(curProgress);
   const ratio=clamp01(st.score/100);

   // Smooth status color interpolation
   targetColor.set(scoreToColorHex(st.score));
   curColor.lerp(targetColor,reducedMotion?1:1-Math.exp(-dt*18));
   activeArcMat.color.copy(curColor);
   activeArcMat.emissive.copy(curColor);
   hubOuterMat.color.copy(curColor);
   hubOuterMat.emissive.copy(curColor);
   haloRingMat.emissive.copy(curColor);
   needleGlow.color.copy(curColor);

   // Update active arc drawRange to sweep cleanly along the 3D tube
   if(totalIndexCount>0){
    const segCount=Math.max(1,Math.round(ratio*ACTIVE_SEGS));
    fullActiveGeo.setDrawRange(0,segCount*radialSegs*6);
   }
   const tipDeg=START_DEG+SWEEP_DEG*Math.max(0.015,ratio);
   const tipRad=(90-tipDeg)*Math.PI/180;
   endCap.position.set(Math.cos(tipRad)*1.17,Math.sin(tipRad)*1.17,0.03);

   // Rotate 3D needle (Three.js +Z rotation is CCW, our clockwise deg is negative)
   needlePivot.rotation.z=-tipDeg*Math.PI/180;
   needleGlow.position.set(Math.cos(tipRad)*0.95,Math.sin(tipRad)*0.95,0.68);

   // Smooth pointer inspection offset
   const ptr=pointerRef.current;
   const pDamp=reducedMotion?1:1-Math.exp(-dt*11);
   ptr.cx=lerp(ptr.cx,reducedMotion?0:ptr.tx,pDamp);
   ptr.cy=lerp(ptr.cy,reducedMotion?0:ptr.ty,pDamp);

   // Dial orientation: calm hero angle in reduced motion, scroll-choreographed 3D orbit otherwise
   const idleFloat=reducedMotion?0:Math.sin(clockT*1.05)*0.032;
   const idleYaw=reducedMotion?0:Math.cos(clockT*0.7)*0.022;
   dialGroup.rotation.y=(reducedMotion?-0.16:st.rotY)+ptr.cx*0.36+idleYaw;
   dialGroup.rotation.x=(reducedMotion?0.08:st.rotX)+ptr.cy*0.24+idleFloat*0.4;
   dialGroup.position.y=0.22+idleFloat;

   haloRing.position.y=0.22+idleFloat*0.6;
   haloRing.rotation.y=dialGroup.rotation.y*0.62+(reducedMotion?0:curProgress*0.55);
   haloRing.rotation.x=dialGroup.rotation.x*0.62+0.18;
   haloRing.rotation.z=reducedMotion?0:clockT*0.08;

   camera.position.z=reducedMotion?6.62:st.camZ;
   camera.lookAt(0,0.06,0);

   renderer.render(scene,camera);
  };

  raf=requestAnimationFrame(renderFrame);

  return ()=>{
   cancelAnimationFrame(raf);
   ro.disconnect();
   io.disconnect();
   disposables.forEach(d=>d.dispose());
   envTex.dispose();
   renderer.dispose();
   if(renderer.domElement.parentNode===host)host.removeChild(renderer.domElement);
  };
 },[reducedMotion,progressRef]);

 function onPointerMove(e:ReactPointerEvent<HTMLDivElement>){
  if(reducedMotion||e.pointerType!=='mouse')return;
  const r=e.currentTarget.getBoundingClientRect();
  pointerRef.current.tx=((e.clientX-r.left)/r.width-0.5)*2;
  pointerRef.current.ty=((e.clientY-r.top)/r.height-0.5)*2;
 }
 function onPointerLeave(){
  pointerRef.current.tx=0;
  pointerRef.current.ty=0;
 }

 const activeInk=colors[activeStop.rating];
 return <div
  className="dial3d-stage"
  ref={hostRef}
  onPointerMove={onPointerMove}
  onPointerLeave={onPointerLeave}
  style={{'--tier-ink':activeInk} as CSSProperties}
 >
  <div className="dial3d-aura" aria-hidden="true"/>
  {webglFailed&&<FallbackDial score={displayScore} rating={activeStop.rating}/>}
  <div className="dial3d-badge-row" aria-live="polite">
   <span className="dial3d-score">{Math.round(displayScore)}<small>/ 100</small></span>
   <span className="dial3d-pill"><i/>{activeStop.rating}</span>
  </div>
 </div>;
}

export function ScrollDialShowcase(){
 const sectionRef=useRef<HTMLElement>(null);
 const progressRef=useRef(0);
 const [reducedMotion,setReduced]=useState(()=>typeof window!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
 const [selectedIndex,setSelectedIndex]=useState(0);
 const [displayScore,setDisplayScore]=useState(TIER_STOPS[0].score);
 const [scrollPct,setScrollPct]=useState(0);

 useEffect(()=>{
  const mq=matchMedia('(prefers-reduced-motion: reduce)');
  const onChange=()=>setReduced(mq.matches);
  mq.addEventListener('change',onChange);
  return ()=>mq.removeEventListener('change',onChange);
 },[]);

 useEffect(()=>{
  if(reducedMotion)return;
  let raf=0;
  const update=()=>{
   raf=0;
   const el=sectionRef.current;
   if(!el)return;
   // Only scrub continuously on desktop where the sticky runway is active
   if(window.innerWidth<=850)return;
   const rect=el.getBoundingClientRect();
   const scrollable=Math.max(1,el.offsetHeight-window.innerHeight);
   const p=clamp01(-rect.top/scrollable);
   progressRef.current=p;
   const st=interpolateStops(p);
   setSelectedIndex(st.activeIndex);
   setDisplayScore(Math.round(st.score));
   setScrollPct(p);
  };
  const onScroll=()=>{if(!raf)raf=requestAnimationFrame(update)};
  update();
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',onScroll,{passive:true});
  return ()=>{
   if(raf)cancelAnimationFrame(raf);
   window.removeEventListener('scroll',onScroll);
   window.removeEventListener('resize',onScroll);
  };
 },[reducedMotion]);

 function jumpToTier(idx:number){
  const targetP=idx/(TIER_STOPS.length-1);
  progressRef.current=targetP;
  setSelectedIndex(idx);
  setDisplayScore(TIER_STOPS[idx].score);
  setScrollPct(targetP);
  const el=sectionRef.current;
  if(!reducedMotion&&el&&window.innerWidth>850){
   const scrollable=Math.max(0,el.offsetHeight-window.innerHeight);
   const targetTop=el.offsetTop+scrollable*targetP;
   window.scrollTo({top:targetTop,behavior:'smooth'});
  }
 }

 const stop=TIER_STOPS[selectedIndex];
 const ink=colors[stop.rating];

 return <section
  id="ratings"
  ref={sectionRef}
  className={'dial-section'+(reducedMotion?' static-mode':'')}
  style={{'--tier-ink':ink} as CSSProperties}
 >
  <div className="dial-sticky">
   <div className="dial-grid wrap">
    <div className="dial-visual">
     <Dial3DCanvas
      progressRef={progressRef}
      reducedMotion={reducedMotion}
      activeStop={stop}
      displayScore={displayScore}
     />
     <div className="dial-telemetry" aria-label="Sample workload readings">
      <span>{stop.cpu}</span>
      <span>{stop.ram}</span>
      <span>{stop.disk}</span>
      <span>{stop.thermal}</span>
     </div>
    </div>

    <div className="dial-story">
     <div className="section-pill"><i style={{background:ink}}/>Four-tier rating scale</div>
     <h2>Four tiers.<br/>Instant read.</h2>
     <p className="dial-lead">Every reading maps onto the same four-tier scale, so you can tell at a glance whether your Mac has headroom or a bottleneck.</p>

     <div className="tier-card pd-glass">
      <div className="tier-track" aria-hidden="true">
       <div className="tier-track-fill" style={{width:`${Math.max(8,scrollPct*100)}%`}}/>
      </div>

      <div className="tier-list" role="tablist" aria-label="Performance score tiers">
       {TIER_STOPS.map((tier,idx)=>{
        const active=idx===selectedIndex;
        return <button
         key={tier.rating}
         type="button"
         role="tab"
         aria-selected={active}
         className={'tier-btn'+(active?' active':'')}
         style={{'--btn-ink':colors[tier.rating]} as CSSProperties}
         onClick={()=>jumpToTier(idx)}
        >
         <div className="tier-head">
          <span className="tier-name"><i/>{tier.rating}</span>
          <span className="tier-meta">{tier.workload} · {tier.range}</span>
         </div>
         {active&&<p className="tier-detail"><strong>{tier.headline}</strong> {tier.detail}</p>}
        </button>;
       })}
      </div>
     </div>
    </div>
   </div>
  </div>
 </section>;
}
