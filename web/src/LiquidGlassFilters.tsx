import {useEffect,useState} from 'react';

interface MapSpec{
 width:number;
 height:number;
 radius:number;
 bevel:number;
 strength:number;
}

interface FilterState{
 panel:{w:number;h:number;url:string};
 guide:{w:number;h:number;url:string};
 dock:{w:number;h:number;url:string};
 pill:{w:number;h:number;url:string};
 chip:{w:number;h:number;url:string};
 circle:{w:number;h:number;url:string};
}

function roundedRectSdf(x:number,y:number,hx:number,hy:number,r:number):number{
 const qx=Math.abs(x)-hx+r;
 const qy=Math.abs(y)-hy+r;
 const ox=Math.max(qx,0);
 const oy=Math.max(qy,0);
 return Math.hypot(ox,oy)+Math.min(Math.max(qx,qy),0)-r;
}

/**
 * Generates an optical Snell's-law convex rounded-rectangle displacement map PNG data URL.
 * Uses exact pixel geometry (filterUnits="userSpaceOnUse") so Chromium bends the background
 * cleanly around the outer ~14% rounded perimeter while keeping the optical center flat and crisp.
 */
function buildConvexDisplacementMap({width,height,radius,bevel,strength}:MapSpec):string{
 if(typeof document==='undefined')return '';
 const w=Math.max(24,Math.round(width));
 const h=Math.max(24,Math.round(height));
 const r=Math.min(radius,Math.min(w,h)*0.48);
 const bv=Math.min(bevel,Math.min(w,h)*0.34);

 const canvas=document.createElement('canvas');
 canvas.width=w;
 canvas.height=h;
 const ctx=canvas.getContext('2d');
 if(!ctx)return '';

 const img=ctx.createImageData(w,h);
 const data=img.data;
 const hx=w*0.5;
 const hy=h*0.5;
 const ior=1.52;

 for(let py=0;py<h;py++){
  const y=py+0.5-hy;
  for(let px=0;px<w;px++){
   const x=px+0.5-hx;
   const idx=(py*w+px)*4;
   const sdf=roundedRectSdf(x,y,hx,hy,r);
   const edgeDist=-sdf;

   if(edgeDist<=0||edgeDist>=bv){
    data[idx]=128;
    data[idx+1]=128;
    data[idx+2]=128;
    data[idx+3]=255;
    continue;
   }

   // Smooth C1 outward normal from SDF finite-difference gradient
   const gx=roundedRectSdf(x+1,y,hx,hy,r)-roundedRectSdf(x-1,y,hx,hy,r);
   const gy=roundedRectSdf(x,y+1,hx,hy,r)-roundedRectSdf(x,y-1,hx,hy,r);
   const len=Math.hypot(gx,gy)||1;
   const nx=gx/len;
   const ny=gy/len;

   // Normalized distance from flat interior (0) toward outer curved glass rim (1)
   const u=1-edgeDist/bv;
   // Convex spherical glass bevel refraction (Snell's law)
   const sinI=Math.min(0.96,Math.pow(u,1.3)*0.95);
   const cosI=Math.sqrt(Math.max(0.01,1-sinI*sinI));
   const sinT=sinI/ior;
   const cosT=Math.sqrt(Math.max(0.01,1-sinT*sinT));
   const snell=(sinI*cosT-cosI*sinT)*2.2;
   const rimSoft=edgeDist<1.25?edgeDist/1.25:1;
   const mag=Math.min(1,snell*strength*rimSoft);

   // Convex lens bends peripheral rays smoothly inward around the curved glass rim
   const red=Math.round(128-nx*mag*127);
   const green=Math.round(128-ny*mag*127);
   data[idx]=Math.min(255,Math.max(0,red));
   data[idx+1]=Math.min(255,Math.max(0,green));
   data[idx+2]=128;
   data[idx+3]=255;
  }
 }

 ctx.putImageData(img,0,0);
 return canvas.toDataURL('image/png');
}

function measureBox(selector:string,fbW:number,fbH:number,fbR:number){
 if(typeof document==='undefined')return {w:fbW,h:fbH,r:fbR};
 const el=document.querySelector<HTMLElement>(selector);
 if(!el)return {w:fbW,h:fbH,r:fbR};
 const rect=el.getBoundingClientRect();
 if(rect.width<20||rect.height<20)return {w:fbW,h:fbH,r:fbR};
 const cs=getComputedStyle(el);
 const r=parseFloat(cs.borderTopLeftRadius)||fbR;
 return {w:Math.round(rect.width),h:Math.round(rect.height),r:Math.min(r,Math.min(rect.width,rect.height)*0.5)};
}

function buildAllFilters():FilterState{
 const p=measureBox('.hero .panel',576,416,36);
 const g=measureBox('.guide .panel',508,426,31);
 const d=measureBox('.hero .dock',600,162,42);
 const pill=measureBox('.try',218,62,31);
 const chip=measureBox('header nav span',154,46,23);
 const circ=measureBox('.hero .title-row button',36,36,18);

 return {
  panel:{w:p.w,h:p.h,url:buildConvexDisplacementMap({width:p.w,height:p.h,radius:p.r,bevel:Math.max(24,Math.min(p.w,p.h)*0.135),strength:1.0})},
  guide:{w:g.w,h:g.h,url:buildConvexDisplacementMap({width:g.w,height:g.h,radius:g.r,bevel:Math.max(24,Math.min(g.w,g.h)*0.135),strength:1.0})},
  dock:{w:d.w,h:d.h,url:buildConvexDisplacementMap({width:d.w,height:d.h,radius:d.r,bevel:Math.max(18,d.h*0.18),strength:1.0})},
  pill:{w:pill.w,h:pill.h,url:buildConvexDisplacementMap({width:pill.w,height:pill.h,radius:pill.r,bevel:Math.max(12,pill.h*0.24),strength:0.95})},
  chip:{w:chip.w,h:chip.h,url:buildConvexDisplacementMap({width:chip.w,height:chip.h,radius:chip.r,bevel:Math.max(10,chip.h*0.24),strength:0.9})},
  circle:{w:circ.w,h:circ.h,url:buildConvexDisplacementMap({width:circ.w,height:circ.h,radius:circ.r,bevel:Math.max(8,circ.w*0.28),strength:0.9})}
 };
}

export function LiquidGlassFilters(){
 const [filters,setFilters]=useState<FilterState|null>(null);

 useEffect(()=>{
  let timer=0;
  const sync=()=>{setFilters(buildAllFilters())};
  // Measure immediately after initial layout paints so pixel dimensions match rendered boxes 1:1
  const raf=requestAnimationFrame(sync);
  const onResize=()=>{
   window.clearTimeout(timer);
   timer=window.setTimeout(sync,140);
  };
  window.addEventListener('resize',onResize,{passive:true});
  return ()=>{
   cancelAnimationFrame(raf);
   window.clearTimeout(timer);
   window.removeEventListener('resize',onResize);
  };
 },[]);

 if(!filters)return null;

 return <svg
  className="liquid-glass-svg"
  width="0"
  height="0"
  aria-hidden="true"
  focusable="false"
  style={{position:'fixed',width:0,height:0,pointerEvents:'none',overflow:'hidden'}}
 >
  <defs>
   <filter id="liquid-glass-lens" x="0" y="0" width={filters.panel.w} height={filters.panel.h} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
    <feImage href={filters.panel.url} x="0" y="0" width={filters.panel.w} height={filters.panel.h} preserveAspectRatio="none" result="dispMap"/>
    <feGaussianBlur in="SourceGraphic" stdDeviation="1.45" result="softBg"/>
    <feDisplacementMap in="softBg" in2="dispMap" scale="34" xChannelSelector="R" yChannelSelector="G" result="refracted"/>
    <feColorMatrix in="refracted" type="saturate" values="1.42"/>
   </filter>

   <filter id="liquid-glass-guide" x="0" y="0" width={filters.guide.w} height={filters.guide.h} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
    <feImage href={filters.guide.url} x="0" y="0" width={filters.guide.w} height={filters.guide.h} preserveAspectRatio="none" result="dispMap"/>
    <feGaussianBlur in="SourceGraphic" stdDeviation="1.4" result="softBg"/>
    <feDisplacementMap in="softBg" in2="dispMap" scale="34" xChannelSelector="R" yChannelSelector="G" result="refracted"/>
    <feColorMatrix in="refracted" type="saturate" values="1.42"/>
   </filter>

   <filter id="liquid-glass-dock" x="0" y="0" width={filters.dock.w} height={filters.dock.h} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
    <feImage href={filters.dock.url} x="0" y="0" width={filters.dock.w} height={filters.dock.h} preserveAspectRatio="none" result="dispMap"/>
    <feGaussianBlur in="SourceGraphic" stdDeviation="1.25" result="softBg"/>
    <feDisplacementMap in="softBg" in2="dispMap" scale="28" xChannelSelector="R" yChannelSelector="G" result="refracted"/>
    <feColorMatrix in="refracted" type="saturate" values="1.44"/>
   </filter>

   <filter id="liquid-glass-pill" x="0" y="0" width={filters.pill.w} height={filters.pill.h} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
    <feImage href={filters.pill.url} x="0" y="0" width={filters.pill.w} height={filters.pill.h} preserveAspectRatio="none" result="dispMap"/>
    <feGaussianBlur in="SourceGraphic" stdDeviation="1.05" result="softBg"/>
    <feDisplacementMap in="softBg" in2="dispMap" scale="22" xChannelSelector="R" yChannelSelector="G" result="refracted"/>
    <feColorMatrix in="refracted" type="saturate" values="1.45"/>
   </filter>

   <filter id="liquid-glass-chip" x="0" y="0" width={filters.chip.w} height={filters.chip.h} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
    <feImage href={filters.chip.url} x="0" y="0" width={filters.chip.w} height={filters.chip.h} preserveAspectRatio="none" result="dispMap"/>
    <feGaussianBlur in="SourceGraphic" stdDeviation="0.95" result="softBg"/>
    <feDisplacementMap in="softBg" in2="dispMap" scale="18" xChannelSelector="R" yChannelSelector="G" result="refracted"/>
    <feColorMatrix in="refracted" type="saturate" values="1.45"/>
   </filter>

   <filter id="liquid-glass-circle" x="0" y="0" width={filters.circle.w} height={filters.circle.h} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
    <feImage href={filters.circle.url} x="0" y="0" width={filters.circle.w} height={filters.circle.h} preserveAspectRatio="none" result="dispMap"/>
    <feGaussianBlur in="SourceGraphic" stdDeviation="0.8" result="softBg"/>
    <feDisplacementMap in="softBg" in2="dispMap" scale="14" xChannelSelector="R" yChannelSelector="G" result="refracted"/>
    <feColorMatrix in="refracted" type="saturate" values="1.45"/>
   </filter>
  </defs>
 </svg>;
}
