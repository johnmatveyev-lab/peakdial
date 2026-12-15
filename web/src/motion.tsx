import {useEffect,useRef,type ReactNode} from 'react';

export function GlassTilt({children,className=''}:{children:ReactNode;className?:string}){
 const ref=useRef<HTMLDivElement>(null);

 useEffect(()=>{
  const el=ref.current;
  if(!el)return;
  if(!matchMedia('(hover: hover) and (pointer: fine)').matches)return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;

  let tx=0,ty=0,cx=0,cy=0,gx=50,gy=20,op=0,targetOp=0,raf=0;

  const step=()=>{
   cx+=(tx-cx)*0.11;
   cy+=(ty-cy)*0.11;
   op+=(targetOp-op)*0.12;
   el.style.setProperty('--tilt-x',`${cx.toFixed(3)}deg`);
   el.style.setProperty('--tilt-y',`${cy.toFixed(3)}deg`);
   el.style.setProperty('--glare-x',`${gx.toFixed(1)}%`);
   el.style.setProperty('--glare-y',`${gy.toFixed(1)}%`);
   el.style.setProperty('--glare-op',op.toFixed(3));
   if(Math.abs(tx-cx)>0.01||Math.abs(ty-cy)>0.01||Math.abs(targetOp-op)>0.005){
    raf=requestAnimationFrame(step);
   }else{
    raf=0;
   }
  };
  const kick=()=>{if(!raf)raf=requestAnimationFrame(step)};

  const onMove=(e:PointerEvent)=>{
   const r=el.getBoundingClientRect();
   const nx=(e.clientX-r.left)/r.width-0.5;
   const ny=(e.clientY-r.top)/r.height-0.5;
   // Dampen tilt while hovering interactive buttons so controls stay rock-steady
   const onControl=Boolean((e.target as HTMLElement|null)?.closest('button,a'));
   const maxDeg=onControl?1.05:2.9;
   ty=nx*maxDeg*2;
   tx=-ny*maxDeg*2;
   gx=(nx+0.5)*100;
   gy=(ny+0.5)*100;
   targetOp=onControl?0.2:0.48;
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

 return <div ref={ref} className={'glass-depth '+className}>{children}</div>;
}

export function useHeroScrollDepth(ref:React.RefObject<HTMLElement|null>){
 useEffect(()=>{
  const el=ref.current;
  if(!el)return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  let raf=0;
  const update=()=>{
   raf=0;
   const h=Math.max(1,el.offsetHeight);
   const ratio=Math.min(1,Math.max(0,window.scrollY/(h*0.58)));
   el.style.setProperty('--hero-progress',ratio.toFixed(4));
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
  if(rect.top<window.innerHeight*0.92){
   el.dataset.revealed='true';
   return;
  }
  el.dataset.reveal='ready';
  const io=new IntersectionObserver(([entry])=>{
   if(entry.isIntersecting){
    el.dataset.revealed='true';
    io.disconnect();
   }
  },{threshold:0.06,rootMargin:'0px 0px -15px 0px'});
  io.observe(el);
  return ()=>io.disconnect();
 },[ref]);
}
