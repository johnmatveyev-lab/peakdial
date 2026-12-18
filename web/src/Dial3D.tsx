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
  detail:'CPU, memory, and storage stay wide open. PeakMaxx stays quiet in its four-gauge strip until load climbs.',
  cpu:'8% CPU',
  ram:'19.5 GB free',
  disk:'340 GB SSD',
  thermal:'Cool',
  rotY:-0.26,
  rotX:0.11,
  camZ:6.18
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
  camZ:6.02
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
  rotX:0.08,
  camZ:5.90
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
  rotY:0.28,
  rotX:-0.05,
  camZ:5.80
 }
];

const START_DEG=-118;
const SWEEP_DEG=236;
const MAX_DRAG_YAW=Math.PI/4; // ±45 deg
const MAX_DRAG_PITCH=(28*Math.PI)/180; // ±28 deg
const ZONE_FRACS:[Rating,number,number][]=[
 ['Slow',0,0.40],
 ['Busy',0.40,0.65],
 ['Good',0.65,0.85],
 ['Peak',0.85,1.00]
];

function lerp(a:number,b:number,t:number){return a+(b-a)*t}
function clamp(v:number,lo:number,hi:number){return Math.min(hi,Math.max(lo,v))}
function clamp01(v:number){return clamp(v,0,1)}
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
 envScene.background=new THREE.Color('#07142b');

 const skyGeo=new THREE.SphereGeometry(20,36,24);
 const skyCanvas=document.createElement('canvas');
 skyCanvas.width=512;
 skyCanvas.height=256;
 const ctx=skyCanvas.getContext('2d');
 if(ctx){
  const g=ctx.createLinearGradient(0,0,0,256);
  g.addColorStop(0,'#102b5e');
  g.addColorStop(0.28,'#2c62b5');
  g.addColorStop(0.46,'#84beff');
  g.addColorStop(0.52,'#ffc394');
  g.addColorStop(0.60,'#e08572');
  g.addColorStop(0.74,'#16325f');
  g.addColorStop(1,'#050d1c');
  ctx.fillStyle=g;
  ctx.fillRect(0,0,512,256);

  // High-luminance cool overhead studio softbox for crisp Liquid Glass bevels
  const spec1=ctx.createRadialGradient(132,56,10,132,56,112);
  spec1.addColorStop(0,'rgba(255,255,255,1)');
  spec1.addColorStop(0.45,'rgba(218,242,255,0.88)');
  spec1.addColorStop(1,'rgba(218,242,255,0)');
  ctx.fillStyle=spec1;
  ctx.fillRect(0,0,512,256);

  // Warm alpenglow horizon studio bounce on right edge
  const spec2=ctx.createRadialGradient(392,126,10,392,126,105);
  spec2.addColorStop(0,'rgba(255,220,185,0.95)');
  spec2.addColorStop(0.5,'rgba(255,178,136,0.65)');
  spec2.addColorStop(1,'rgba(255,178,136,0)');
  ctx.fillStyle=spec2;
  ctx.fillRect(0,0,512,256);

  // Crisp narrow specular ribbon for sweeping refraction across molten glass rims
  ctx.fillStyle='rgba(240,250,255,0.85)';
  ctx.fillRect(58,28,160,12);
 }
 const skyTex=new THREE.CanvasTexture(skyCanvas);
 skyTex.colorSpace=THREE.SRGBColorSpace;
 const skyMat=new THREE.MeshBasicMaterial({map:skyTex,side:THREE.BackSide});
 envScene.add(new THREE.Mesh(skyGeo,skyMat));

 const rt=pmrem.fromScene(envScene,0.032);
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

 const bg=ctx.createRadialGradient(cx*0.92,cy*0.72,size*0.03,cx,cy,size*0.5);
 bg.addColorStop(0,'#2e476b');
 bg.addColorStop(0.52,'#101f38');
 bg.addColorStop(0.86,'#071225');
 bg.addColorStop(1,'#040a16');
 ctx.fillStyle=bg;
 ctx.fillRect(0,0,size,size);

 for(let r=90;r<465;r+=26){
  ctx.beginPath();
  ctx.arc(cx,cy,r,0,Math.PI*2);
  ctx.strokeStyle=r===332||r===425?'rgba(205,230,255,0.14)':'rgba(184,216,255,0.04)';
  ctx.lineWidth=r===332?2:1.2;
  ctx.stroke();
 }

 const marks:[number,string][]=[[0,'0'],[40,'40'],[65,'65'],[85,'85'],[100,'100']];
 ctx.font='700 36px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
 ctx.textAlign='center';
 ctx.textBaseline='middle';
 ctx.fillStyle='rgba(242,248,255,0.92)';
 for(const [val,label] of marks){
  const deg=START_DEG+SWEEP_DEG*(val/100);
  const rad=(deg-90)*Math.PI/180;
  const rx=cx+Math.cos(rad)*284;
  const ry=cy+Math.sin(rad)*284;
  ctx.fillText(label,rx,ry);
 }

 ctx.font='700 28px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
 ctx.fillStyle='rgba(218,236,255,0.78)';
 ctx.fillText('SYSTEM SCORE',cx,cy+232);

 const tex=new THREE.CanvasTexture(c);
 tex.colorSpace=THREE.SRGBColorSpace;
 tex.anisotropy=8;
 return tex;
}

function createCrystalGlareTexture():THREE.CanvasTexture{
 const size=512;
 const c=document.createElement('canvas');
 c.width=size;
 c.height=size;
 const ctx=c.getContext('2d')!;

 ctx.save();
 ctx.translate(size/2,size/2);
 ctx.rotate(-0.56);
 // Primary broad liquid crystal glare sweep
 const band=ctx.createLinearGradient(-size*0.5,0,size*0.5,0);
 band.addColorStop(0,'rgba(255,255,255,0)');
 band.addColorStop(0.32,'rgba(205,236,255,0.06)');
 band.addColorStop(0.45,'rgba(248,252,255,0.48)');
 band.addColorStop(0.50,'rgba(255,255,255,0.72)');
 band.addColorStop(0.56,'rgba(200,234,255,0.18)');
 band.addColorStop(0.68,'rgba(255,198,162,0.12)');
 band.addColorStop(0.76,'rgba(255,255,255,0)');
 band.addColorStop(1,'rgba(255,255,255,0)');
 ctx.fillStyle=band;
 ctx.fillRect(-size,-size,size*2,size*2);

 // Thin secondary optical caustic streak
 const streak=ctx.createLinearGradient(-size*0.5,0,size*0.5,0);
 streak.addColorStop(0,'rgba(255,255,255,0)');
 streak.addColorStop(0.62,'rgba(255,255,255,0)');
 streak.addColorStop(0.65,'rgba(235,248,255,0.34)');
 streak.addColorStop(0.68,'rgba(255,255,255,0)');
 streak.addColorStop(1,'rgba(255,255,255,0)');
 ctx.fillStyle=streak;
 ctx.fillRect(-size,-size,size*2,size*2);
 ctx.restore();

 // Radial mask so glare tapers gently toward the crystal rim
 const mask=ctx.createRadialGradient(size/2,size/2,size*0.08,size/2,size/2,size*0.49);
 mask.addColorStop(0,'rgba(255,255,255,1)');
 mask.addColorStop(0.78,'rgba(255,255,255,0.85)');
 mask.addColorStop(1,'rgba(255,255,255,0)');
 ctx.globalCompositeOperation='destination-in';
 ctx.fillStyle=mask;
 ctx.fillRect(0,0,size,size);

 const tex=new THREE.CanvasTexture(c);
 tex.colorSpace=THREE.SRGBColorSpace;
 tex.wrapS=THREE.ClampToEdgeWrapping;
 tex.wrapT=THREE.ClampToEdgeWrapping;
 return tex;
}

function createBeveledDepthRingGeo(
 innerR:number,
 outerR:number,
 thickness:number,
 bevel:number,
 radialSegs=128
):THREE.LatheGeometry{
 const half=thickness*0.5;
 const b=Math.min(bevel,half*0.46,(outerR-innerR)*0.42);
 const pts=[
  new THREE.Vector2(innerR,-half+b),
  new THREE.Vector2(innerR+b,-half),
  new THREE.Vector2(outerR-b,-half),
  new THREE.Vector2(outerR,-half+b),
  new THREE.Vector2(outerR,half-b),
  new THREE.Vector2(outerR-b,half),
  new THREE.Vector2(innerR+b,half),
  new THREE.Vector2(innerR,half-b),
  new THREE.Vector2(innerR,-half+b)
 ];
 const geo=new THREE.LatheGeometry(pts,radialSegs);
 geo.rotateX(Math.PI/2);
 geo.computeVertexNormals();
 return geo;
}

function createDomedDiscGeometry(radius:number,sphereR:number,radialSegs=64,ringSegs=20):THREE.BufferGeometry{
 const geo=new THREE.BufferGeometry();
 const positions:number[]=[];
 const uvs:number[]=[];
 const indices:number[]=[];
 const baseZ=Math.sqrt(Math.max(0.01,sphereR*sphereR-radius*radius));

 // Center vertex
 positions.push(0,0,sphereR-baseZ);
 uvs.push(0.5,0.5);

 for(let rIdx=1;rIdx<=ringSegs;rIdx++){
  const r=(radius*rIdx)/ringSegs;
  const z=Math.sqrt(Math.max(0.01,sphereR*sphereR-r*r))-baseZ;
  for(let aIdx=0;aIdx<=radialSegs;aIdx++){
   const a=(aIdx/radialSegs)*Math.PI*2;
   const x=Math.cos(a)*r;
   const y=Math.sin(a)*r;
   positions.push(x,y,z);
   // Clean planar UVs -> zero polar swirl on diagonal optical reflections
   uvs.push(0.5+(x/(radius*2)),0.5+(y/(radius*2)));
  }
 }

 const stride=radialSegs+1;
 for(let aIdx=0;aIdx<radialSegs;aIdx++){
  indices.push(0,1+aIdx,1+aIdx+1);
 }
 for(let rIdx=1;rIdx<ringSegs;rIdx++){
  const row0=1+(rIdx-1)*stride;
  const row1=1+rIdx*stride;
  for(let aIdx=0;aIdx<radialSegs;aIdx++){
   const a=row0+aIdx;
   const b=row1+aIdx;
   const c=row1+aIdx+1;
   const d=row0+aIdx+1;
   indices.push(a,b,c,a,c,d);
  }
 }

 geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
 geo.setIndex(indices);
 geo.computeVertexNormals();
 return geo;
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
 enterRef:React.MutableRefObject<number>;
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
     <stop stopColor="#f2f9ff" stopOpacity=".95"/><stop offset=".45" stopColor="#88b4e2" stopOpacity=".58"/>
     <stop offset=".78" stopColor="#142946"/><stop offset="1" stopColor="#a4c9ee" stopOpacity=".72"/>
    </linearGradient>
   </defs>
   <circle cx="50" cy="50" r="48" fill="#071223" stroke="url(#dial3d-fb-rim)" strokeWidth="2.4"/>
   <circle cx="50" cy="50" r="44.8" fill="url(#dial3d-fb-face)" stroke="#d8ebff" strokeOpacity=".34" strokeWidth=".8"/>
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

function Dial3DCanvas({progressRef,enterRef,reducedMotion,activeStop,displayScore}:DialCanvasProps){
 const hostRef=useRef<HTMLDivElement>(null);
 const interactRef=useRef({
  hoverTx:0,
  hoverTy:0,
  hoverCx:0,
  hoverCy:0,
  dragging:false,
  pointerId:-1,
  startX:0,
  startY:0,
  dragBaseX:0,
  dragBaseY:0,
  dragTargetX:0,
  dragTargetY:0,
  dragX:0,
  dragY:0,
  velX:0,
  velY:0
 });
 const [draggingUI,setDraggingUI]=useState(false);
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
  renderer.toneMappingExposure=1.38;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
  renderer.domElement.className='dial3d-canvas';
  renderer.domElement.setAttribute('aria-hidden','true');
  host.appendChild(renderer.domElement);

  const scene=new THREE.Scene();
  const envTex=createStudioEnvironment(renderer);
  scene.environment=envTex;

  const camera=new THREE.PerspectiveCamera(34,1,0.1,40);
  camera.position.set(0,0.04,7.1);

  // Alpine twilight key + warm alpenglow caustic rim + orbit-coupled specular highlight + needle-tip accent
  const keyLight=new THREE.DirectionalLight('#e3f2ff',2.4);
  keyLight.position.set(-3.4,4.4,5.4);
  scene.add(keyLight);

  const rimLight=new THREE.DirectionalLight('#ffab78',1.85);
  rimLight.position.set(4.4,1.9,-2.0);
  scene.add(rimLight);

  const causticLight=new THREE.PointLight('#d8f0ff',2.8,7.5,1.4);
  causticLight.position.set(-1.6,2.1,2.6);
  scene.add(causticLight);

  const fillLight=new THREE.HemisphereLight('#78aeff','#081428',1.05);
  scene.add(fillLight);

  const needleGlow=new THREE.PointLight('#27E2A0',2.5,4.4,1.5);
  needleGlow.position.set(0.8,0.8,0.68);
  scene.add(needleGlow);

  // Root instrument assembly
  const dialGroup=new THREE.Group();
  scene.add(dialGroup);

  const disposables:{dispose:()=>void}[]=[];
  const track=<T extends {dispose:()=>void}>(x:T):T=>{disposables.push(x);return x};

  // 1. Machined anodized sapphire-graphite inner chassis (opaque so crystal transmission refracts cleanly)
  const housingPts=[
   new THREE.Vector2(0.0,-0.34),
   new THREE.Vector2(1.40,-0.34),
   new THREE.Vector2(1.56,-0.22),
   new THREE.Vector2(1.60,0.02),
   new THREE.Vector2(1.58,0.16),
   new THREE.Vector2(1.50,0.23),
   new THREE.Vector2(1.40,0.21),
   new THREE.Vector2(1.36,0.04),
   new THREE.Vector2(1.34,-0.06),
   new THREE.Vector2(0.0,-0.06)
  ];
  const housingGeo=track(new THREE.LatheGeometry(housingPts,96));
  housingGeo.rotateX(Math.PI/2);
  const housingMat=track(new THREE.MeshStandardMaterial({
   color:'#192c49',
   metalness:0.84,
   roughness:0.20,
   envMapIntensity:1.55
  }));
  dialGroup.add(new THREE.Mesh(housingGeo,housingMat));

  // 2. Sculpted molten Liquid Glass outer bezel collar (refractive + iridescent double-bevel)
  const glassBezelGeo=track(new THREE.TorusGeometry(1.54,0.088,32,128));
  const glassBezelMat=track(new THREE.MeshPhysicalMaterial({
   color:'#e8f5ff',
   metalness:0.06,
   roughness:0.035,
   transmission:0.86,
   thickness:0.52,
   ior:1.52,
   reflectivity:1,
   specularIntensity:1.9,
   specularColor:new THREE.Color('#ffffff'),
   clearcoat:1,
   clearcoatRoughness:0.02,
   iridescence:0.48,
   iridescenceIOR:1.38,
   iridescenceThicknessRange:[140,450],
   attenuationColor:new THREE.Color('#7dc2ff'),
   attenuationDistance:2.2,
   envMapIntensity:2.35
  }));
  const glassBezel=new THREE.Mesh(glassBezelGeo,glassBezelMat);
  glassBezel.position.z=0.19;
  dialGroup.add(glassBezel);

  // Fine bright brushed-silver metallic bezel fillet catching crisp rim highlights
  const rimFilletGeo=track(new THREE.TorusGeometry(1.52,0.024,24,128));
  const rimFilletMat=track(new THREE.MeshPhysicalMaterial({
   color:'#f4f8fc',
   emissive:'#c6d8ec',
   emissiveIntensity:0.16,
   metalness:0.94,
   roughness:0.05,
   clearcoat:1,
   clearcoatRoughness:0.02,
   iridescence:0.22,
   envMapIntensity:2.6
  }));
  const rimFillet=new THREE.Mesh(rimFilletGeo,rimFilletMat);
  rimFillet.position.z=0.255;
  dialGroup.add(rimFillet);

  // 3. Recessed sapphire-slate dial face with concentric graduations (opaque for optical transmission)
  const faceTex=track(createDialFaceTexture());
  const faceGeo=track(new THREE.CircleGeometry(1.37,96));
  const faceMat=track(new THREE.MeshStandardMaterial({
   map:faceTex,
   metalness:0.24,
   roughness:0.44,
   envMapIntensity:0.85
  }));
  const faceMesh=new THREE.Mesh(faceGeo,faceMat);
  faceMesh.position.z=-0.045;
  dialGroup.add(faceMesh);

  // 4. Four vibrant background zone arcs
  const baseWellColor=new THREE.Color('#0c1a30');
  for(const [r,a,b] of ZONE_FRACS){
   const gap=0.008;
   const fromD=START_DEG+SWEEP_DEG*(a+(a>0?gap:0));
   const toD=START_DEG+SWEEP_DEG*(b-(b<1?gap:0));
   const zGeo=track(buildArcGeometry(1.17,0.056,fromD,toD,32));
   const vividZone=baseWellColor.clone().lerp(new THREE.Color(colors[r]),0.62);
   const zMat=track(new THREE.MeshStandardMaterial({
    color:vividZone,
    emissive:colors[r],
    emissiveIntensity:0.42,
    metalness:0.12,
    roughness:0.26
   }));
   const zMesh=new THREE.Mesh(zGeo,zMat);
   zMesh.position.z=0.014;
   dialGroup.add(zMesh);
  }

  // 5. Physical 3D metallic tick marks (17 crisp luminous graduations)
  const majorTickGeo=track(new THREE.BoxGeometry(0.025,0.155,0.036));
  const minorTickGeo=track(new THREE.BoxGeometry(0.014,0.086,0.026));
  const majorTickMat=track(new THREE.MeshStandardMaterial({color:'#ffffff',metalness:0.72,roughness:0.12,emissive:'#d8ecff',emissiveIntensity:0.52}));
  const minorTickMat=track(new THREE.MeshStandardMaterial({color:'#c8def8',metalness:0.60,roughness:0.20,emissive:'#8cb8ec',emissiveIntensity:0.24}));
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

  // 6. Active glowing progress arc
  const ACTIVE_SEGS=96;
  const fullActiveGeo=track(buildArcGeometry(1.17,0.058,START_DEG,START_DEG+SWEEP_DEG,ACTIVE_SEGS));
  const activeArcMat=track(new THREE.MeshStandardMaterial({
   color:'#27E2A0',
   emissive:'#27E2A0',
   emissiveIntensity:1.25,
   metalness:0.05,
   roughness:0.14
  }));
  const activeArcMesh=new THREE.Mesh(fullActiveGeo,activeArcMat);
  activeArcMesh.position.z=0.032;
  dialGroup.add(activeArcMesh);

  const capGeo=track(new THREE.SphereGeometry(0.058,18,14));
  const startCap=new THREE.Mesh(capGeo,activeArcMat);
  const startRad=(90-START_DEG)*Math.PI/180;
  startCap.position.set(Math.cos(startRad)*1.17,Math.sin(startRad)*1.17,0.032);
  dialGroup.add(startCap);

  const endCap=new THREE.Mesh(capGeo,activeArcMat);
  dialGroup.add(endCap);

  // 7. Sculpted 3D tapered needle + machined hub
  const needlePivot=new THREE.Group();
  needlePivot.position.z=0.078;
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
   metalness:0.12,
   roughness:0.08,
   clearcoat:1,
   emissive:'#f2f9ff',
   emissiveIntensity:0.65
  }));
  const bladeMesh=new THREE.Mesh(bladeGeo,bladeMat);
  bladeMesh.position.z=-0.01;
  needlePivot.add(bladeMesh);

  const hubOuterGeo=track(new THREE.CylinderGeometry(0.155,0.175,0.08,48));
  hubOuterGeo.rotateX(Math.PI/2);
  const hubOuterMat=track(new THREE.MeshStandardMaterial({
   color:'#27E2A0',
   emissive:'#27E2A0',
   emissiveIntensity:0.58,
   metalness:0.36,
   roughness:0.18
  }));
  const hubOuter=new THREE.Mesh(hubOuterGeo,hubOuterMat);
  hubOuter.position.z=0.035;
  needlePivot.add(hubOuter);

  const hubInnerGeo=track(new THREE.CylinderGeometry(0.075,0.075,0.095,36));
  hubInnerGeo.rotateX(Math.PI/2);
  const hubInnerMat=track(new THREE.MeshStandardMaterial({color:'#0c1c32',metalness:0.86,roughness:0.18}));
  const hubInner=new THREE.Mesh(hubInnerGeo,hubInnerMat);
  hubInner.position.z=0.045;
  needlePivot.add(hubInner);

  // 8. Crystal-clear AR-coated sapphire dome (transparent specular glaze so dial stays native 2x razor-sharp)
  const domeGeo=track(new THREE.SphereGeometry(2.62,64,32,0,Math.PI*2,0,0.55));
  domeGeo.rotateX(Math.PI/2);
  const domeMat=track(new THREE.MeshPhysicalMaterial({
   color:'#ffffff',
   transparent:true,
   opacity:0.12,
   roughness:0.02,
   metalness:0.05,
   clearcoat:1.0,
   clearcoatRoughness:0.02,
   reflectivity:1.0,
   envMapIntensity:1.8,
   depthWrite:false
  }));
  const domeMesh=new THREE.Mesh(domeGeo,domeMat);
  domeMesh.position.z=-2.03;
  dialGroup.add(domeMesh);

  // 8b. Planar-UV curved sapphire crystal glare sweep (clean optical reflection streak, zero polar swirl)
  const glareTex=track(createCrystalGlareTexture());
  glareTex.center.set(0.5,0.5);
  const glareGeo=track(createDomedDiscGeometry(1.38,2.68,64,18));
  const glareMat=track(new THREE.MeshBasicMaterial({
   map:glareTex,
   transparent:true,
   opacity:0.20,
   blending:THREE.AdditiveBlending,
   depthWrite:false
  }));
  const glareMesh=new THREE.Mesh(glareGeo,glareMat);
  glareMesh.position.z=0.205;
  dialGroup.add(glareMesh);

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

  // Smoothed state for cinematic scrubbing + 3D entrance settle + spring-damped drag orbit
  let curProgress=progressRef.current;
  let curEnter=reducedMotion?1:enterRef.current;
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
   const damp=reducedMotion?1:1-Math.exp(-dt*15);
   curProgress=lerp(curProgress,targetP,damp);

   const targetEnter=reducedMotion?1:enterRef.current;
   curEnter=lerp(curEnter,targetEnter,reducedMotion?1:1-Math.exp(-dt*12));
   const enterEase=1-Math.pow(1-clamp01(curEnter),3);

   const st=interpolateStops(curProgress);
   const ratio=clamp01(st.score/100);

   // Smooth status color interpolation
   targetColor.set(scoreToColorHex(st.score));
   curColor.lerp(targetColor,reducedMotion?1:1-Math.exp(-dt*16));
   activeArcMat.color.copy(curColor);
   activeArcMat.emissive.copy(curColor);
   hubOuterMat.color.copy(curColor);
   hubOuterMat.emissive.copy(curColor);
   needleGlow.color.copy(curColor);

   // Update active arc drawRange cleanly
   if(totalIndexCount>0){
    const segCount=Math.max(1,Math.round(ratio*ACTIVE_SEGS));
    fullActiveGeo.setDrawRange(0,segCount*radialSegs*6);
   }
   const tipDeg=START_DEG+SWEEP_DEG*Math.max(0.015,ratio);
   const tipRad=(90-tipDeg)*Math.PI/180;
   endCap.position.set(Math.cos(tipRad)*1.17,Math.sin(tipRad)*1.17,0.032);

   needlePivot.rotation.z=-tipDeg*Math.PI/180;
   needleGlow.position.set(Math.cos(tipRad)*0.95,Math.sin(tipRad)*0.95,0.72);

   // Hover parallax + drag-to-orbit (±45° H / ±28° V) with smooth spring-damped return on release
   const it=interactRef.current;
   if(reducedMotion){
    it.hoverCx=0;it.hoverCy=0;it.dragX=0;it.dragY=0;it.velX=0;it.velY=0;
   }else{
    const hDamp=1-Math.exp(-dt*6.5);
    it.hoverCx=lerp(it.hoverCx,it.dragging?0:it.hoverTx,hDamp);
    it.hoverCy=lerp(it.hoverCy,it.dragging?0:it.hoverTy,hDamp);

    if(it.dragging){
     const dFollow=1-Math.exp(-dt*18);
     const nextX=lerp(it.dragX,it.dragTargetX,dFollow);
     const nextY=lerp(it.dragY,it.dragTargetY,dFollow);
     it.velX=(nextX-it.dragX)/Math.max(0.008,dt);
     it.velY=(nextY-it.dragY)/Math.max(0.008,dt);
     it.dragX=nextX;
     it.dragY=nextY;
    }else{
     // Spring-damper return to rest
     const stiffness=68;
     const damping=11.8;
     const ax=-stiffness*it.dragX-damping*it.velX;
     const ay=-stiffness*it.dragY-damping*it.velY;
     it.velX+=ax*dt;
     it.velY+=ay*dt;
     it.dragX+=it.velX*dt;
     it.dragY+=it.velY*dt;
     if(Math.abs(it.dragX)<0.0005&&Math.abs(it.velX)<0.0005){it.dragX=0;it.velX=0}
     if(Math.abs(it.dragY)<0.0005&&Math.abs(it.velY)<0.0005){it.dragY=0;it.velY=0}
    }
   }

   // Smooth 3D entrance settle (scale + rotateX + Z glide)
   const entranceScale=lerp(0.90,1.0,enterEase);
   const entrancePitch=lerp(0.24,0.0,enterEase);
   const entranceZ=lerp(-0.36,0.0,enterEase);

   const idleFloat=reducedMotion?0:Math.sin(clockT*1.02)*0.028;
   const idleYaw=reducedMotion?0:Math.cos(clockT*0.68)*0.020;

   const totalYaw=(reducedMotion?-0.16:st.rotY)+it.hoverCx*0.20+it.dragX+idleYaw;
   const totalPitch=(reducedMotion?0.08:st.rotX)+it.hoverCy*0.14+it.dragY+entrancePitch+idleFloat*0.35;

   dialGroup.rotation.y=totalYaw;
   dialGroup.rotation.x=totalPitch;
   dialGroup.position.set(0,0.16+idleFloat,entranceZ);
   dialGroup.scale.setScalar(entranceScale);

   // Sweeping specular glare reflection across the sapphire crystal dome coupled to scroll & orbit angle
   const glareOffsetX=reducedMotion?0.05:clamp(-totalYaw*0.36+(curProgress-0.5)*0.24,-0.44,0.44);
   const glareOffsetY=reducedMotion?-0.04:clamp(totalPitch*0.30,-0.32,0.32);
   glareTex.offset.set(glareOffsetX,glareOffsetY);
   glareTex.rotation=reducedMotion?0:totalYaw*0.22;
   glareMat.opacity=reducedMotion?0.15:0.17+Math.min(0.11,Math.abs(totalYaw)*0.11+Math.abs(totalPitch)*0.08);

   // Orbit-coupled grazing caustic light across the Liquid Glass bezel
   causticLight.position.set(-1.6+totalYaw*2.4,2.1-totalPitch*1.8,2.6);

   camera.position.z=reducedMotion?6.0:st.camZ;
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
 },[reducedMotion,progressRef,enterRef]);

 function onPointerDown(e:ReactPointerEvent<HTMLDivElement>){
  if(reducedMotion)return;
  if(e.pointerType==='mouse'&&e.button!==0)return;
  const it=interactRef.current;
  it.dragging=true;
  it.pointerId=e.pointerId;
  it.startX=e.clientX;
  it.startY=e.clientY;
  it.dragBaseX=it.dragX;
  it.dragBaseY=it.dragY;
  it.dragTargetX=it.dragX;
  it.dragTargetY=it.dragY;
  setDraggingUI(true);
  try{e.currentTarget.setPointerCapture(e.pointerId)}catch{}
 }

 function onPointerMove(e:ReactPointerEvent<HTMLDivElement>){
  if(reducedMotion)return;
  const it=interactRef.current;
  const r=e.currentTarget.getBoundingClientRect();
  if(it.dragging&&e.pointerId===it.pointerId){
   const dx=(e.clientX-it.startX)/Math.max(120,r.width*0.44);
   const dy=(e.clientY-it.startY)/Math.max(120,r.height*0.44);
   it.dragTargetX=clamp(it.dragBaseX+dx*MAX_DRAG_YAW,-MAX_DRAG_YAW,MAX_DRAG_YAW);
   it.dragTargetY=clamp(it.dragBaseY+dy*MAX_DRAG_PITCH,-MAX_DRAG_PITCH,MAX_DRAG_PITCH);
   return;
  }
  if(e.pointerType!=='mouse')return;
  it.hoverTx=((e.clientX-r.left)/Math.max(1,r.width)-0.5)*2;
  it.hoverTy=((e.clientY-r.top)/Math.max(1,r.height)-0.5)*2;
 }

 function endDrag(e?:ReactPointerEvent<HTMLDivElement>){
  const it=interactRef.current;
  if(it.dragging){
   it.dragging=false;
   it.pointerId=-1;
   setDraggingUI(false);
   if(e){try{e.currentTarget.releasePointerCapture(e.pointerId)}catch{}}
  }
 }

 function onPointerLeave(){
  const it=interactRef.current;
  if(!it.dragging){
   it.hoverTx=0;
   it.hoverTy=0;
  }
 }

 const activeInk=colors[activeStop.rating];
 return <div
  className={'dial3d-stage'+(draggingUI?' is-dragging':'')}
  ref={hostRef}
  onPointerDown={onPointerDown}
  onPointerMove={onPointerMove}
  onPointerUp={endDrag}
  onPointerCancel={endDrag}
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
 const enterRef=useRef(1);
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
  if(reducedMotion){
   enterRef.current=1;
   return;
  }
  let raf=0;
  const update=()=>{
   raf=0;
   const el=sectionRef.current;
   if(!el)return;
   const rect=el.getBoundingClientRect();
   const vh=Math.max(1,window.innerHeight);

   if(window.innerWidth<=850){
    enterRef.current=1;
    return;
   }

   // Smooth 3D entrance progress (0 as section arrives from bottom -> 1 as sticky stage locks in)
   enterRef.current=clamp01((vh*0.92-rect.top)/(vh*0.76));

   const scrollable=Math.max(1,el.offsetHeight-vh);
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
  enterRef.current=1;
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
      enterRef={enterRef}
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
     <span className="section-eyebrow"><i style={{background:ink}}/>Performance Scale</span>
     <h2>Four tiers.<br/><span className="hero-title-accent">Instant read.</span></h2>
     <p className="dial-lead">Every reading maps onto the same four-tier scale, so you can tell at a glance whether your Mac has headroom or a bottleneck.</p>

     <div className="tier-card glass-surface">
      <div className="tier-track" aria-hidden="true">
       <div className="tier-track-fill" style={{width:`${Math.max(6,scrollPct*100)}%`}}/>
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
