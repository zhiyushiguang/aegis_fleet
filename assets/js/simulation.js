/* AEGIS / deterministic shared expedition simulation. No network or fabricated telemetry. */
(function(){
 'use strict';
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)), TAU=Math.PI*2;
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches,staticMode=new URLSearchParams(location.search).get('static')==='1';
 const route=[
  {id:'salt',name:'盐柱港',km:0,x:166,y:420,terrain:'盐壳平原',temperature:34},
  {id:'ridge',name:'断脊走廊',km:340,x:310,y:340,terrain:'玄武岩断层',temperature:27},
  {id:'ember',name:'烬海北缘',km:770,x:458,y:270,terrain:'火山碎屑台地',temperature:19},
  {id:'echo',name:'回声驿站',km:1190,x:576,y:166,terrain:'冻融砾石坡',temperature:3},
  {id:'crown',name:'白冠前哨',km:1800,x:690,y:86,terrain:'永冻苔原',temperature:-12}
 ];
 route[0].wx=0;route[0].wz=0;
 for(let i=1;i<route.length;i++){const a=route[i-1],b=route[i],dx=b.x-a.x,dz=b.y-a.y,scale=(b.km-a.km)*10/Math.hypot(dx,dz);b.wx=a.wx+dx*scale;b.wz=a.wz+dz*scale;}
 function point(km){
  const k=clamp(Number(km)||0,0,1800);let i=route.findIndex((s,j)=>j<4&&k<=route[j+1].km);if(i<0)i=3;
  const a=route[i],b=route[i+1],f=(k-a.km)/(b.km-a.km),dx=b.wx-a.wx,dz=b.wz-a.wz;
  return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,wx:a.wx+dx*f,wz:a.wz+dz*f,heading:Math.atan2(dz,dx),leg:i,ratio:f,km:k};
 }
 const initial={km:790,speed:14,rate:120,formation:'march',weather:'dusk',running:!reduce&&!staticMode,selected:'LSS-01'};
 const state={...initial,seconds:0,revision:0,event:0};
 // Slots are metres relative to the flagship: [fore/aft, port/starboard]. All hulls retain their actual relative length.
 const march={
 'LSS-01':[0,0],'LST-07':[2300,-900],'LSR-03':[4100,900],'LSC-05':[1300,1250],'LSG-02':[-900,1000],
 'LSQ-09':[1800,-1600],'LSF-12':[-1700,-850],'LSH-14':[3000,0],'LSM-06':[650,-1400],'LSO-04':[-1600,1000],
 'LSP-02':[3600,-1000],'LSE-08':[3200,1800],'LSD-13':[1000,400],'LSA-15':[-2400,-50],'LSW-16':[-3800,1000],
 'LSN-17':[-5700,-650],'LSX-11':[-3200,-1500],'LSX-12':[-150,2100],'LSX-13':[200,1000],'LSX-14':[-750,-1900]
 };
 const screen={};FLEET.ships.forEach((s,i)=>{screen[s.id]=s.id==='LSS-01'?[0,0]:[Math.cos((i-1)/19*TAU)*(s.L>700?3400:2500),Math.sin((i-1)/19*TAU)*(s.L>700?2600:1850)];});
 screen['LSN-17']=[-4700,0];screen['LSA-15']=[-1200,-1500];screen['LSW-16']=[-2600,1700];screen['LSR-03']=[3400,0];
 const column={};let tail=2800;FLEET.ships.forEach((s,i)=>{column[s.id]=[tail,((i%3)-1)*600];tail-=s.L+360;});
 const slots={march,screen,column};let blended=Object.fromEntries(Object.entries(march).map(([k,v])=>[k,[...v]]));
 const events=[{at:790.04,title:'前卫报告',text:'疾风完成前方盐壳测绘，走廊承载正常。',kind:'recon'}, {at:790.3,title:'编队通联',text:'传灯接入北境中继频段，全舰队完成时间同步。',kind:'signal'},{at:791,title:'保障巡检',text:'巡牧者补给臂锁定检查完毕，伴随补给待命。',kind:'supply'},{at:792,title:'气象更新',text:'远端地脉低鸣增强，防尘隔舱进入预备状态。',kind:'weather'}];
 const log=[{title:'北上远征已接管',text:'烬海北缘以北，二十型舰同步行进。',kind:'system',time:0}];
 let listeners=new Set(),last=performance.now(),dirty=true,elapsed=0,transition=false;
 function shipPositions(){
  const centre=point(state.km);
  return FLEET.ships.map((s,i)=>{
   const off=blended[s.id],p=point(state.km+off[0]/1000),cos=Math.cos(p.heading),sin=Math.sin(p.heading);
   const wx=p.wx-sin*off[1]/100,wz=p.wz+cos*off[1]/100;
   return {id:s.id,alias:s.alias,bucket:s.bucket,L:s.L,fore:off[0],side:off[1],wx,wz,x:wx-centre.wx,z:wz-centre.wz,heading:p.heading,speed:state.km>=1800?0:state.speed,phase:i*.91};
  });
 }
 function get(){const p=point(state.km),next=route[p.leg+1],date=new Date(Date.UTC(2187,8,30,6)+state.seconds*1000);return {...state,timestamp:performance.now(),point:p,ships:shipPositions(),route,next,remaining:Math.max(0,next.km-state.km),totalRemaining:1800-state.km,eta:state.speed>0?(1800-state.km)/state.speed:null,clock:date.toISOString().slice(11,19),date:date.toISOString().slice(0,10).replaceAll('-','.'),log:log.slice(0,6),transition,reduced:reduce};}
 function emit(){state.revision++;const snap=get();listeners.forEach(fn=>{try{fn(snap);}catch(e){console.error('Simulation subscriber:',e);}});document.dispatchEvent(new CustomEvent('aegis:simulation',{detail:snap}));dirty=false;}
 function note(title,text,kind='command'){log.unshift({title,text,kind,time:state.seconds});if(log.length>12)log.pop();}
 function setRunning(v){state.running=!!v&&state.km<1800;note(state.running?'舰队继续前进':'舰队原地待命',state.running?'共享航行时钟已启动。':'舰位与模拟时间同时暂停。');dirty=true;emit();}
 function setRate(v){if(![1,30,120,600].includes(+v))return;state.rate=+v;dirty=true;emit();}
 function setSpeed(v){state.speed=clamp(+v||0,0,16);dirty=true;emit();}
 function setWeather(v){if(!['day','dusk','night','storm'].includes(v))return;state.weather=v;note('气象场景已切换',{day:'晴日，远端能见度良好。',dusk:'日落，进入昏光航行。',night:'夜航，航路灯与舰体照明开启。',storm:'尘暴，收拢舱门并保持安全间距。'}[v],'weather');dirty=true;emit();document.dispatchEvent(new CustomEvent('aegis:weather',{detail:{weather:v}}));}
 function setFormation(v){if(!slots[v])return;state.formation=v;transition=true;note('编队重组',{march:'展开为多列护航队形。',screen:'收拢为环形护航阵位。',column:'转入纵列，依次通过狭窄航路。'}[v]);dirty=true;emit();}
 function select(id){if(!FLEET.ships.some(s=>s.id===id))return;state.selected=id;dirty=true;emit();document.dispatchEvent(new CustomEvent('aegis:sim-select',{detail:{id}}));}
 function seek(km){const k=clamp(+km||0,7,1792);state.km=k;state.seconds=Math.max(0,(k-770)/14*3600);state.event=events.filter(e=>e.at<=k).length;note('航路定位',`模拟航路定位至 ${k.toFixed(1)} km。`);dirty=true;emit();}
 function reset(){Object.assign(state,initial,{seconds:0,event:0});blended=Object.fromEntries(Object.entries(march).map(([k,v])=>[k,[...v]]));transition=false;log.length=0;note('远征已重置','恢复烬海北缘以北的出发状态。');dirty=true;emit();}
 function tick(){
  const now=performance.now(),dt=Math.min((now-last)/1000,.25);last=now;
  if(document.hidden)return;
  if(state.running){const simdt=dt*state.rate;state.seconds+=simdt;state.km=Math.min(1800,state.km+state.speed*simdt/3600);dirty=true;
   if(state.km>=1800){state.running=false;note('抵达白冠前哨','舰队完成北上航程，等待下一份远征命令。');}
   while(state.event<events.length&&state.km>=events[state.event].at){const e=events[state.event++];note(e.title,e.text,e.kind);}
  }
  if(transition){let error=0;Object.keys(blended).forEach(id=>{for(let j=0;j<2;j++){const d=slots[state.formation][id][j]-blended[id][j];error=Math.max(error,Math.abs(d));blended[id][j]+=d*Math.min(1,dt*(reduce||staticMode?50:1.4));}});if(error<1){blended=Object.fromEntries(Object.entries(slots[state.formation]).map(([k,v])=>[k,[...v]]));transition=false;}dirty=true;}
  elapsed+=dt;if(dirty&&(state.running||transition)){elapsed=0;emit();}else if(dirty&&elapsed>=1/60){elapsed%=1/60;emit();}
 }
 window.FLEET_SIM={get,subscribe(fn){listeners.add(fn);fn(get());return()=>listeners.delete(fn);},route,point,setRunning,setRate,setSpeed,setWeather,setFormation,select,seek,reset};
 document.addEventListener('visibilitychange',()=>{last=performance.now();dirty=true;});
 document.addEventListener('aegis:ship',e=>{if(e.detail.id!==state.selected)select(e.detail.id);});
 setInterval(tick,16);
})();
