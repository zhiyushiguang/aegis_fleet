/* GAIA / TRANSIT — exhibition shell and locally mastered film */
(()=>{
 'use strict';
 const $=s=>document.querySelector(s),owner=$('#gaiaViewer'),scene=$('#gaiaScene');if(!owner||!scene)return;
 const bar=owner.querySelector('.gx-viewer-bar');
 bar.firstElementChild.innerHTML=`<svg class="gx-sigil" viewBox="0 0 56 48" aria-hidden="true"><path d="M4 36 24 4H34L14 36ZM21 36 34 15 48 36H38L34 29 30 36Z" fill="currentColor"/><path d="M4 43H49" stroke="currentColor" stroke-width="2"/></svg><b>盖亚<span>GAIA</span></b><i>GX–01　 /　 CIVILIZATION CARRIER</i>`;
 bar.insertAdjacentHTML('beforeend',`<button type="button" class="gx-clean" title="隐藏界面 · H" aria-label="隐藏界面" aria-pressed="false"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 9V4h5M16 4h5v5M21 15v5h-5M8 20H3v-5"/><circle cx="12" cy="12" r="3.3"/></svg></button><button type="button" data-gx-film><svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M3 1 15 8 3 15Z" fill="currentColor"/></svg>播放短片</button>`);
 const clean=bar.querySelector('.gx-clean');owner.append(clean);function toggleClean(on){owner.classList.toggle('gx-clean-mode',on);clean.setAttribute('aria-pressed',String(on));clean.setAttribute('aria-label',on?'恢复界面':'隐藏界面');clean.title=(on?'恢复界面':'隐藏界面')+' · H';}
 clean.onclick=()=>toggleClean(!owner.classList.contains('gx-clean-mode'));
 owner.addEventListener('keydown',e=>{if(e.code==='KeyH'&&!e.repeat&&!e.target.closest('select,input,video')&&!document.body.classList.contains('gx-screening')){e.preventDefault();toggleClean(!owner.classList.contains('gx-clean-mode'));clean.focus({preventScroll:true});}});
 const chapters=[['land','01','盐海遗城','SALT WASTES',0],['sea','02','越过潮汐','OPEN WATER',10],['deploy','03','万家灯火','THE HAVEN',19],['star','04','离开地表','HIGH ORBIT',28]];
 const summary=document.createElement('div');summary.className='gx-location';summary.setAttribute('aria-hidden','true');scene.append(summary);
 const ruler=document.createElement('div');ruler.className='gx-ruler';ruler.setAttribute('aria-hidden','true');ruler.innerHTML='<span>GX–01</span><i></i><span>8.5 KM</span>';scene.append(ruler);
 function showPlace(){const current=GAIA_EXHIBIT.getState(),id={desert:'land',ocean:'sea',settlement:'deploy',orbit:'star'}[current.presentation.environment]||current.state;const [,num,name,en]=chapters.find(s=>s[0]===id)||chapters[0];summary.innerHTML=`<small><i></i> ${num}　/　${en}</small><strong>${name}</strong>`;owner.dataset.location=id;}
 showPlace();['aegis:gaia','aegis:gaia-presentation'].forEach(type=>document.addEventListener(type,()=>queueMicrotask(showPlace)));
 owner.querySelectorAll('[data-gx-state-button]').forEach((b,i)=>{b.dataset.ordinal=chapters[i][1];});
 const open=bar.querySelector('[data-gx-film]');
 const wrap=document.createElement('div');wrap.className='gx-screen';wrap.hidden=true;wrap.setAttribute('role','dialog');wrap.setAttribute('aria-modal','true');wrap.setAttribute('aria-label','盖亚 · 迁徙纪');
 wrap.innerHTML=`<header><span>GAIA <i>/</i> 迁徙纪</span><a href="assets/film/gaia-transit.mp4" download="盖亚-迁徙纪.mp4">下载 MP4 ↓</a><button type="button" aria-label="关闭短片">×</button></header><video preload="none" controls playsinline aria-label="盖亚 · 迁徙纪，40 秒无对白器乐短片" src="assets/film/gaia-transit.mp4"></video><nav aria-label="短片章节">${chapters.map(([,num,title,,time])=>`<button type="button" data-seek="${time}"><small>${num}</small>${title}</button>`).join('')}</nav><p hidden>视频暂时无法播放，可下载到本地观看。</p>`;
 const video=wrap.querySelector('video'),close=wrap.querySelector('header button'),jump=[...wrap.querySelectorAll('[data-seek]')];let paused=false,scroll='',others=[];
 function dismiss(){if(wrap.hidden)return;video.pause();wrap.hidden=true;wrap.remove();document.body.classList.remove('gx-screening');document.documentElement.style.overflow=scroll;for(const [el,value]of others)el.inert=value;others=[];window.AEGIS_MUSIC?.setHostPaused(paused);open.focus({preventScroll:true});}
 open.onclick=()=>{
   const parent=owner.classList.contains('is-fullscreen')?owner:document.body;parent.append(wrap);scroll=document.documentElement.style.overflow;document.documentElement.style.overflow='hidden';document.body.classList.add('gx-screening');
   others=[...parent.children].filter(e=>e!==wrap&&e instanceof HTMLElement).map(e=>[e,e.inert]);others.forEach(([e])=>e.inert=true);
   paused=!!window.AEGIS_MUSIC?.getState().pausedByHost;window.AEGIS_MUSIC?.setHostPaused(true);wrap.hidden=false;video.currentTime=0;video.play().catch(()=>{});close.focus({preventScroll:true});
 };
 close.onclick=dismiss;video.addEventListener('error',()=>wrap.querySelector('p').hidden=false);jump.forEach(b=>b.onclick=()=>{video.currentTime=Number(b.dataset.seek);video.play().catch(()=>{});});
 video.addEventListener('timeupdate',()=>jump.forEach((b,i)=>b.setAttribute('aria-current',String(video.currentTime>=Number(b.dataset.seek)&&video.currentTime<Number(jump[i+1]?.dataset.seek||41)))));
 window.addEventListener('keydown',e=>{if(wrap.hidden)return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();dismiss();}if(e.key==='Tab'){const first=wrap.querySelector('a'),last=jump.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}e.stopPropagation();}},true);
 document.addEventListener('fullscreenchange',()=>{if(!wrap.hidden&&wrap.parentElement===owner&&!document.fullscreenElement)dismiss();});
})();
