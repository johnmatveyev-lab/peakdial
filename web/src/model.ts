// The web and native design previews share sample data. Keep production sampling in AppKit.
export type Mode = 'cpu' | 'ram' | 'disk' | 'score';
export const modes:Mode[]=['cpu','ram','disk','score'];
export const labels={cpu:'CPU',ram:'RAM',disk:'Disk',score:'Score'};
export const titles={cpu:'CPU Load',ram:'Memory (RAM)',disk:'Disk I/O & SSD',score:'System Performance'};
export const ratings=['Peak','Good','Busy','Slow'] as const;
export type Rating=typeof ratings[number];
export const colors={Peak:'#27E2A0',Good:'#FFDA34',Busy:'#FF993A',Slow:'#FF606B'};
export const workloads=[
 {name:'Everyday',cpu:14,mem:21.67,io:0.4,free:41,load:2.55,thermal:'Cool',note:'The SSD has only 41 GB free. CPU and memory still have room.'},
 {name:'At rest',cpu:8,mem:12.5,io:1.2,free:340,load:1.7,thermal:'Cool',note:'With few apps open, every gauge has room to spare.'},
 {name:'Video export',cpu:78,mem:23,io:170,free:227,load:12.4,thermal:'Warm',note:'Encoding video keeps the CPU busy while the SSD writes the export.'},
 {name:'Multitasking',cpu:83,mem:30.8,io:108,free:127,load:16.1,thermal:'Hot',note:'Several demanding apps are open. Memory is nearly full and the CPU is busy.'}
];
export function scoreRating(n:number):Rating{return n>=85?'Peak':n>=65?'Good':n>=40?'Busy':'Slow'}
const clamp=(v:number)=>Math.min(100,Math.max(0,v));
const variation=[0,-.8,-1.8,-1,-.4,.7,1.6,.4,-.7,-1.2,-.4,.3,1.2,.8,.2,-.6];
export function sample(scenario=0,tick=0){
 const s=workloads[scenario], a=variation[tick%16], b=variation[(tick*3)%16];
 const cpu=s.cpu+a, mem=s.mem+b*.07, io=Math.max(0,s.io+b*(s.io>2?3.2:.2)), load=s.load+a*.06;
 const used=100*mem/32, free=s.free, capacity=926;
 // Same weighting, breakpoints and capacity penalty as SystemSpeedometer.swift.
 const c=clamp(100-Math.max(0,cpu-15)*100/85), r=clamp(100-Math.max(0,used-50)*100/45);
 const l=clamp(100-Math.max(0,load/10-.5)*100/1.5);
 const d=Math.max(0,clamp(free/capacity/.15*100)-Math.min(40,Math.max(0,io-80)*.125));
 const score=Math.max(1,Math.round(.4*c+.35*r+.15*l+.1*d));
 const rating:Record<Mode,Rating>={
   cpu:cpu<40?'Peak':cpu<65?'Good':cpu<85?'Busy':'Slow',
   ram:used<55?'Peak':used<75?'Good':used<88?'Busy':'Slow',
   disk:free/capacity<.08||io>=300?'Slow':free/capacity<.15||io>=150?'Busy':io>=50?'Good':'Peak',
   score:scoreRating(score)
 };
 const detail={cpu:cpu.toFixed(1)+'%',ram:mem.toFixed(1)+' GB',disk:io.toFixed(1)+' MB/s',score:score+' / 100'};
 const compact={cpu:Math.round(cpu)+'%',ram:Math.round(mem)+' GB',disk:(io>10?Math.round(io):io.toFixed(1))+' MB/s',score:String(score)};
 const ratio={cpu:cpu/100,ram:used/100,disk:Math.min(io/400,1),score:score/100};
 const rows:[string,number,string][]=[
  ['CPU headroom',c,Math.round(cpu)+'% CPU'],['RAM headroom',r,(32-mem).toFixed(1)+' GB free'],
  ['System load',l,load.toFixed(2)+' load'],['SSD & I/O',d,free+' GB free']
 ];
 const usr=+(cpu*.57).toFixed(1);
 const metrics:Record<Mode,string[][]>={
  cpu:[['User / System',usr.toFixed(1)+'% / '+(cpu-usr).toFixed(1)+'%','10 logical cores'],
   ['Load average',load.toFixed(2)+' · '+(load*.91).toFixed(2),'1 and 5 minutes'],
   ['Busiest core','Core 1 · '+Math.min(99,Math.round(cpu+31))+'%','Full power mode'],
   ['Thermal state',s.thermal,'Uptime 108.8 hr']],
  ram:[['Active / Wired',(mem*.41).toFixed(1)+' / 2.7 GB','32 GB installed'],
   ['Available',(32-mem).toFixed(1)+' GB',(mem*.46).toFixed(1)+' GB compressed'],
   ['Swap / Paging','185,744 swaps','10,056,953 page-ins'],
   ['Memory pressure',used.toFixed(1)+'% used','RAM score '+Math.round(r)+' / 100']],
  disk:[['Live I/O',detail.disk,Math.round(85+io*50).toLocaleString('en-US')+' IOPS'],
   ['Boot SSD',free+' GB free','of 926 GB total'],
   ['Burst read','Not tested','Run a burst test'],['Burst write','Not tested','128 MB sample']],
  score:[['CPU','312.8 MOp/s','Single core'],['RAM copy','36.4 GB/s','Memory bandwidth'],
   ['SSD read','5,420 MB/s','128 MB sample'],['SSD write','4,890 MB/s','128 MB sample']]
 };
 return {scenario,score,rating,detail,compact,ratio,rows,metrics,thermal:s.thermal,load,mem,cpu,io};
}
export type Reading=ReturnType<typeof sample>;
export function details(m:Mode,s:Reading,tested:boolean){
 const rows=s.metrics[m];
 return tested&&m==='disk'?[...rows.slice(0,2),...s.metrics.score.slice(2)]:rows;
}
export function scale(mode:Mode,s:Reading){
 // Disk can be constrained by either throughput or space, so place the marker by the limiting factor.
 const ascending=mode==='score', levels=ascending?[...ratings].reverse():[...ratings];
 const amounts={score:[40,25,20,15],cpu:[40,25,20,15],ram:[55,20,13,12],disk:[16,24,36,24]}[mode];
 const marker=mode==='disk'?[8,28,58,88][ratings.indexOf(s.rating.disk)]:s.ratio[mode]*100;
 return {levels,amounts,marker:Math.min(99,Math.max(1,marker))};
}
// Historied samples give the chart its range. Native integration should replace this fixture with the sampler ring buffer.
const history={
 score:[32,39,37,45,48,61,62,52,46,53,52,68,71,65,67,73,69,61,59,55,49,55,62,61,67,78,81,77,83,92,86,79],
 cpu:[13,12,14,21,11,10,12,18,14,13,12,13,21,20,24,32,29,21,20,15,10,16,19,14,15,20,15,10,13,14,13,14],
 ram:[43,44,43,45,45,46,47,47,48,47,49,50,50,49,55,55,52,56,55,55,56,57,58,58,57,61,62,62,64,66,65,67],
 disk:[3,5,6,4,3,15,25,10,4,2,6,8,5,4,3,2,10,14,9,5,4,4,5,17,15,7,5,3,5,9,4,3]
};
export function series(mode:Mode,tick:number,scenario:number){
 const first=history[mode];
 const values=Array.from({length:32},(_,i)=> {
  const t=tick+i-31;
  if(t<0)return Math.max(0,100*sample(scenario,0).ratio[mode]+(first[i+tick]-first[31])*(mode==='disk'?.05:mode==='score'?.16:.5));
  return 100*sample(scenario,t).ratio[mode];
 });
 const lo=Math.min(...values),hi=Math.max(...values);
 return values.map(n=>.18+.66*(n-lo)/Math.max(.6,hi-lo));
}
export const polar=(r:number,degrees:number)=>[50+r*Math.sin(degrees*Math.PI/180),50-r*Math.cos(degrees*Math.PI/180)];
export function arc(r:number,from:number,to:number){
 return 'M'+polar(r,from).join(' ')+' A'+r+' '+r+' 0 '+(to-from>180?1:0)+' 1 '+polar(r,to).join(' ');
}
