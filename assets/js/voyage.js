/* AEGIS / navigation, local search, exhibition controls and accessible dialogs. */
(function(){
 'use strict';
 const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const go=id=>document.getElementById(id)?.scrollIntoView({behavior:reduce?'auto':'smooth',block:'start'});
 let timer, shotTime=-5000;
 function toast(text){const el=$('#toast');el.textContent=text;el.classList.add('is-on');clearTimeout(timer);timer=setTimeout(()=>el.classList.remove('is-on'),2800);}
 // Curated entry points, using the engineering silhouette as an editorial illustration.
 const featured=[['LSS-01','01 / THE HOME','把一座城，带在身上。'],['LSA-15','02 / THE HARVEST','让春天，随舰队迁徙。'],['LSN-17','03 / THE MAKER','在路上，建造下一艘船。']];
 $('#featuredShips').innerHTML=featured.map(([id,tag,caption])=>{const s=FLEET.ships.find(s=>s.id===id);return `<button class="feature-card" data-feature="${id}" type="button" aria-label="探索${s.alias}"><div class="feature-top"><span>${tag}</span><b>${s.L.toLocaleString()} M</b></div><div class="feature-illustration">${DRAFT.renderMini(s)}</div><div class="feature-info"><div><h3>${s.alias}</h3><p>${caption}</p></div><span aria-hidden="true">↗</span></div></button>`;}).join('');
 $('#featuredShips').addEventListener('click',e=>{const b=e.target.closest('[data-feature]');if(b){AEGIS.selectShip(b.dataset.feature);go('registry');}});
 $$('.weather-switch button').forEach(b=>b.addEventListener('click',()=>{const w=b.dataset.weather;$$('.weather-switch button').forEach(x=>{const on=x===b;x.classList.toggle('is-on',on);x.setAttribute('aria-pressed',String(on));});window.AEGIS_SCENE?.setWeather(w);$('#heroScene').setAttribute('aria-label',`方舟与护航舰穿越盐漠的三维场景，${w==='day'?'日光':w==='storm'?'风暴':'落日'}光照`);}));
 let run=true;
 function toggleRun(){run=!run;const b=$('#runBtn');b.classList.toggle('is-on',run);b.setAttribute('aria-pressed',String(run));b.textContent=run?'Ⅱ 暂停':'▷ 运转';$('#shipDrawing').classList.toggle('is-running',run);window.AEGIS_SCENE?.setRunning(run);}
 $('#runBtn').addEventListener('click',toggleRun);
  function syncFleetZoom(){const out=$('#fleetZoomReadout');const z=window.AEGIS_SCENE?.getFleetZoom?.()||1;if(out)out.textContent=Math.round(100/z)+'%';}
  $('#fleetZoomIn')?.addEventListener('click',()=>{window.AEGIS_SCENE?.zoomFleet?.(.85);syncFleetZoom();toast('zoom in');});
  $('#fleetZoomOut')?.addEventListener('click',()=>{window.AEGIS_SCENE?.zoomFleet?.(1.18);syncFleetZoom();});
  $('#resetView').addEventListener('click',()=>{window.AEGIS_SCENE?.reset();syncFleetZoom();toast('reset');});
 function fire(){
  if(performance.now()-shotTime<1800)return;
  const mode=AEGIS.mode(),btn=$('#fireBtn'),s=FLEET.ships.find(s=>s.id===AEGIS.current());
  if(mode==='section'){toast('切换到实体或侧视图，观察武装演示');return;}
  const armed=mode==='model'?window.AEGIS_SCENE?.fire():!!$('#shipDrawing .turret');
  if(!armed){toast(`${s.alias}未配置可演示的主炮`);return;}
  shotTime=performance.now();btn.disabled=true;btn.textContent='冷却中';
  if(mode!=='model'){
   const turret=$('#shipDrawing .turret'),svg=turret.ownerSVGElement;
   const point=svg.createSVGPoint();point.x=+turret.dataset.mx;point.y=+turret.dataset.my;
   const screen=point.matrixTransform(turret.getScreenCTM()),bounds=$('.stage-frame').getBoundingClientRect();
   const flash=document.createElement('i');flash.className='draft-fire';flash.style.left=(screen.x-bounds.x)+'px';flash.style.top=(screen.y-bounds.y)+'px';$('.stage-frame').appendChild(flash);setTimeout(()=>flash.remove(),550);
   turret.animate([{transform:'translateX(0)'},{transform:'translateX(-5px)',offset:.08},{transform:'translateX(0)'}],{duration:650,easing:'ease-out'});
  }
  $('#stageMsg').textContent='主武装试射 / 演示';$('#stageMsg').classList.add('is-on');setTimeout(()=>$('#stageMsg').classList.remove('is-on'),1050);
  setTimeout(()=>{btn.disabled=false;btn.textContent='试射 ↗';},1800);
 }
 $('#fireBtn').addEventListener('click',fire);
 // The 3D model is rebuilt asynchronously of the spec panel: keep the fire state honest.
document.addEventListener('aegis:model-ready',e=>{const btn=$('#fireBtn');if(!btn||(window.AEGIS&&AEGIS.mode&&AEGIS.mode()!=='model'))return;const ok=!!(e.detail&&e.detail.hasGun);btn.disabled=false;btn.classList.toggle('is-muted',!ok);btn.setAttribute('aria-disabled',String(!ok));btn.title=ok?'主炮齐射演示（F）':'本舰无主炮';});
// Map / simulation selection drives the specimen case, and vice versa.
document.addEventListener('aegis:sim-select',e=>{const id=e.detail&&e.detail.id;if(id&&window.AEGIS&&AEGIS.current()!==id)AEGIS.selectShip(id);});
document.addEventListener('aegis:ship',()=>{shotTime=-5000;$('#fireBtn').disabled=false;$('#fireBtn').textContent='试射 ↗';});
 // Fast local search: no network and no HTML interpolation of the query.
 const chapters=[['experiences','互动体验 黑启动 走进方舟 深海回声'],['registry','舰艇图鉴'],['expedition','远征航路'],['life','舰上生活'],['systems','核心工程'],['doctrine','编成与阵位'],['chronicle','陆行纪年'],['gaia','盖亚计划'],['docs','文献馆']];
 const index=[...FLEET.ships.map(s=>({type:'舰艇',title:s.alias,sub:s.id,text:[s.alias,s.id,s.family,s.bucket,s.type,s.role].join(' '),action(){AEGIS.selectShip(s.id);go('registry');}})),...DOCS.map((d,i)=>({type:'文献',title:d.title,sub:'VOL. '+d.no,text:[d.title,d.en,d.desc].join(' '),action(){AEGIS.openDoc(i);}})),...chapters.map(([id,title])=>({type:'章节',title,sub:'SECTION',text:title+(id==='expedition'?' 北上 盐柱港 烬海 白冠 地图':''),action(){go(id);}}))];
 let matches=[],selected=0,paletteOpen=false,returnFocus=null;
 function renderResults(){
  const q=$('#paletteInput').value.trim().toLowerCase();matches=index.filter(x=>!q||x.text.toLowerCase().includes(q)).slice(0,16);selected=Math.min(selected,Math.max(0,matches.length-1));
  const list=$('#paletteList');list.replaceChildren();
  if(!matches.length){const p=document.createElement('p');p.className='palette-empty';p.textContent='没有找到结果。试试「方舟」「北上」或舰艇编号。';list.appendChild(p);return;}
  matches.forEach((r,i)=>{const b=document.createElement('button');b.type='button';b.className='palette-result'+(i===selected?' is-on':'');b.setAttribute('role','option');b.setAttribute('aria-selected',String(i===selected));b.id='search-result-'+i;const type=document.createElement('span'),title=document.createElement('span'),sub=document.createElement('small');type.textContent=r.type;title.textContent=r.title;sub.textContent=r.sub;b.append(type,title,sub);b.addEventListener('click',()=>choose(i));list.appendChild(b);});
  $('#paletteInput').setAttribute('aria-activedescendant','search-result-'+selected);
 }
 function openPalette(){if(paletteOpen)return;returnFocus=document.activeElement;paletteOpen=true;$('#palette').classList.add('is-open');$('#palette').setAttribute('aria-hidden','false');$('#paletteInput').value='';selected=0;renderResults();document.body.style.overflow='hidden';requestAnimationFrame(()=>$('#paletteInput').focus());}
 function closePalette(){if(!paletteOpen)return;paletteOpen=false;$('#palette').classList.remove('is-open');$('#palette').setAttribute('aria-hidden','true');document.body.style.overflow='';returnFocus?.focus({preventScroll:true});}
 function choose(i){const entry=matches[i];if(!entry)return;closePalette();entry.action();}
 $('#searchBtn').addEventListener('click',openPalette);$('#paletteClose').addEventListener('click',closePalette);
 $('#paletteInput').addEventListener('input',()=>{selected=0;renderResults();});
 $('#palette').addEventListener('click',e=>{if(e.target===$('#palette'))closePalette();});
 // Manage focus for all three dialogs. Background content is inert while one is open.
 let activeDialog=null,previousFocus=null;
 const dialogs=[$('#reader'),$('#compareModal'),$('#palette')];
 const background=[$('#topbar'),$('#top'),$('#colophon')];
 const focusables=el=>Array.from(el.querySelectorAll('button:not(:disabled),a[href],input,[tabindex="0"]')).filter(x=>x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden');
 function syncDialogs(){
  const open=dialogs.filter(d=>d.classList.contains('is-open')).pop()||null;
  background.forEach(el=>el.inert=!!open);
  document.body.style.overflow=open?'hidden':'';
  if(open!==activeDialog){if(open){previousFocus=document.activeElement;activeDialog=open;const target=open===$('#palette')?$('#paletteInput'):open.querySelector('.tbtn-close');requestAnimationFrame(()=>target?.focus({preventScroll:true}));}else{activeDialog=null;previousFocus?.focus({preventScroll:true});previousFocus=null;}}
  dialogs.forEach(d=>{d.inert=!!open&&d!==open;});
 }
 const observer=new MutationObserver(syncDialogs);dialogs.forEach(d=>observer.observe(d,{attributes:true,attributeFilter:['class']}));syncDialogs();
 document.addEventListener('keydown',e=>{
  const editable=e.target.matches('input,textarea,select,[contenteditable="true"]');
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();paletteOpen?closePalette():openPalette();return;}
  if(paletteOpen){
   if(e.key==='Escape'){e.preventDefault();closePalette();return;}
   if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();selected=matches.length?(selected+(e.key==='ArrowDown'?1:matches.length-1))%matches.length:0;renderResults();$('#search-result-'+selected)?.scrollIntoView({block:'nearest'});return;}
   if(e.key==='Enter'&&e.target===$('#paletteInput')){e.preventDefault();choose(selected);return;}
  }
  if(activeDialog&&e.key==='Tab'){const els=focusables(activeDialog);if(!els.length)return;const first=els[0],last=els[els.length-1];if(e.shiftKey&&(document.activeElement===first||!activeDialog.contains(document.activeElement))){e.preventDefault();last.focus();}else if(!e.shiftKey&&(document.activeElement===last||!activeDialog.contains(document.activeElement))){e.preventDefault();first.focus();}}
  if(editable||activeDialog||e.ctrlKey||e.metaKey||e.altKey)return;
  const r=$('#registry').getBoundingClientRect();if(r.bottom<100||r.top>innerHeight-100)return;
  if(e.key.toLowerCase()==='f'){e.preventDefault();fire();}if(e.key.toLowerCase()==='r'){e.preventDefault();toggleRun();}
 });
 // Tab groups retain native button focus and support left/right navigation.
 ['#regChips','.modes','#gaiaStates'].forEach(selector=>{
  $(selector)?.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;const buttons=Array.from($(selector).querySelectorAll('button')),i=buttons.indexOf(document.activeElement);if(i<0)return;e.preventDefault();e.stopPropagation();const next=e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowRight'?1:buttons.length-1))%buttons.length;buttons[next].click();$(selector).querySelectorAll('button')[next]?.focus();});
 });
 const topbar=$('#topbar');addEventListener('scroll',()=>topbar.classList.toggle('is-scrolled',scrollY>40),{passive:true});
 // Deep-linked ship pages open at the actual collection, not above the cover.
 if(/^#\/ship\//.test(location.hash))requestAnimationFrame(()=>go('registry'));
 const q=new URLSearchParams(location.search);if(q.get('palette')==='1')openPalette();if(q.get('fire')==='1')setTimeout(fire,1300);
 window.AEGIS_EXHIBITION={toast,openSearch:openPalette,closeSearch:closePalette};
})();
