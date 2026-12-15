import {useEffect,useRef,type ReactNode} from 'react';

export function GlassTilt({children,className=''}:{children:ReactNode;className?:string}){
 const ref=useRef<HTMLDivElement>(null);

 useEffect(()=>{
  const el=ref.current;
  if(!el)return;
  if(!matchMedia('(hover: hover) and (pointer: fine)').matches)return;
  const mq=matchMedia('(prefers-reduced-motion: reduce)');
  if(mq.matches)return;

  let tx=0,ty=0,cx=0,cy=0,gx=50,gy=18,op=0,targetOp=0,ang=135,targetAng=135,raf=0;

  const step=()=>{
   cx+=(tx-cx)*0.11;
   cy+=(ty-cy)*0.11;
   op+=(targetOp-op)*0.12;
   // Shortest angular interpolation for smooth specular rim sweep
   let dAng=((targetAng-ang+540)%360)-180;
   ang=(ang+dAng*0.14+360)%360;

   el.style.setProperty('--tilt-x',`${cx.toFixed(3)}deg`);
   el.style.setProperty('--tilt-y',`${cy.toFixed(3)}deg`);
   el.style.setProperty('--glare-x',`${gx.toFixed(1)}%`);
   el.style.setProperty('--glare-y',`${gy.toFixed(1)}%`);
   el.style.setProperty('--glare-op',op.toFixed(3));
   el.style.setProperty('--rim-angle',`${ang.toFixed(1)}deg`);
   el.style.setProperty('--rim-shift',`${(cy*5.5).toFixed(2)}deg`);
   el.style.setProperty('--shadow-x',`${(-cy*1.35).toFixed(2)}px`);
   el.style.setProperty('--shadow-y',`${(cx*1.25).toFixed(2)}px`);

   if(Math.abs(tx-cx)>0.01||Math.abs(ty-cy)>0.01||Math.abs(targetOp-op)>0.005||Math.abs(dAng)>0.25){
    raf=requestAnimationFrame(step);
   }else{
    raf=0;
   }
  };
  const kick=()=>{if(!raf)raf=requestAnimationFrame(step)};

  const onMove=(e:PointerEvent)=>{
   if(mq.matches)return;
   const r=el.getBoundingClientRect();
   const nx=(e.clientX-r.left)/Math.max(1,r.width)-0.5;
   const ny=(e.clientY-r.top)/Math.max(1,r.height)-0.5;
   // Dampen tilt strongly on interactive controls so hovered buttons remain rock-steady
   const onControl=Boolean((e.target as HTMLElement|null)?.closest('button,a'));
   const maxDeg=onControl?0.75:3.25;
   ty=nx*maxDeg*2;
   tx=-ny*maxDeg*2;
   gx=(nx+0.5)*100;
   gy=(ny+0.5)*100;
   targetAng=(Math.atan2(ny,nx)*180/Math.PI+90+360)%360;
   targetOp=onControl?0.24:0.56;
   kick();
  };

  const onLeave=()=>{
   tx=0;ty=0;targetOp=0;
   kick();
  };

  el.addEventListener('pointermove',onMove,{passive:true});
  el.addEventListener('pointerleave',onLeave,{passive:true});
  return ()=>{
   if(raf)cancelAnimationFrame(raf);
   el.removeEventListener('pointermove',onMove);
   el.removeEventListener('pointerleave',onLeave);
  };
 },[]);

 return <div ref={ref} className={'glass-depth'+(className?' '+className:'')}>{children}</div>;
}

export function useHeroScrollDepth(ref:React.RefObject<HTMLElement|null>){
 useEffect(()=>{
  const el=ref.current;
  if(!el)return;
  const mq=matchMedia('(prefers-reduced-motion: reduce)');
  if(mq.matches){
   el.style.setProperty('--hero-progress','0');
   return;
  }
  let raf=0;
  const update=()=>{
   raf=0;
   if(mq.matches){
    el.style.setProperty('--hero-progress','0');
    return;
   }
   const h=Math.max(1,el.offsetHeight);
   const ratio=Math.min(1,Math.max(0,window.scrollY/h));
   el.style.setProperty('--hero-progress',ratio.toFixed(4));
  };
  const onScroll=()=>{if(!raf)raf=requestAnimationFrame(update)};
  update();
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',onScroll,{passive:true});
  mq.addEventListener('change',update);
  return ()=>{
   if(raf)cancelAnimationFrame(raf);
   window.removeEventListener('scroll',onScroll);
   window.removeEventListener('resize',onScroll);
   mq.removeEventListener('change',update);
  };
 },[ref]);
}

export function useScrollDepthArrival(ref:React.RefObject<HTMLElement|null>){
 useEffect(()=>{
  const el=ref.current;
  if(!el)return;
  const mq=matchMedia('(prefers-reduced-motion: reduce)');
  if(mq.matches){
   el.style.setProperty('--arrive','1');
   return;
  }
  let raf=0;
  const update=()=>{
   raf=0;
   if(mq.matches||window.innerWidth<=850){
    el.style.setProperty('--arrive','1');
    return;
   }
   const rect=el.getBoundingClientRect();
   const vh=Math.max(1,window.innerHeight);
   // 0 as section enters bottom of viewport, settles cleanly to 1 by ~28% from top
   const raw=(vh*0.95-rect.top)/(vh*0.67);
   const p=Math.min(1,Math.max(0,raw));
   const eased=1-Math.pow(1-p,3);
   el.style.setProperty('--arrive',eased.toFixed(4));
  };
  const onScroll=()=>{if(!raf)raf=requestAnimationFrame(update)};
  update();
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',onScroll,{passive:true});
  mq.addEventListener('change',update);
  return ()=>{
   if(raf)cancelAnimationFrame(raf);
   window.removeEventListener('scroll',onScroll);
   window.removeEventListener('resize',onScroll);
   mq.removeEventListener('change',update);
  };
 },[ref]);
}

export function useReveal(ref:React.RefObject<HTMLElement|null>){
 useEffect(()=>{
  const el=ref.current;
  if(!el)return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){
   el.dataset.revealed='true';
   return;
  }
  const rect=el.getBoundingClientRect();
  if(rect.top<window.innerHeight*0.94){
   el.dataset.revealed='true';
   return;
  }
  el.dataset.reveal='ready';
  const io=new IntersectionObserver(([entry])=>{
   if(entry.isIntersecting){
    el.dataset.revealed='true';
    io.disconnect();
   }
  },{threshold:0.08,rootMargin:'0px 0px -30px 0px'});
  io.observe(el);
  return ()=>io.disconnect();
 },[ref]);
}
