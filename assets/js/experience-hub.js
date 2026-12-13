/* Rev.F / local progress summaries and cross-project navigation. */
(function(){
 'use strict';
 function read(key){try{const raw=localStorage.getItem(key);return raw?JSON.parse(raw):null;}catch(_){return null;}}
 function sync(){
  const saved=read('aegis.blackstart.v1');
  if(saved){const state=saved.state||saved;const el=document.querySelector('[data-experience-status="blackstart"]');if(el){const phase=state.status||state.phase;el.textContent=state.outcome||state.ending||['success','won','complete','completed','ended','finished'].includes(phase)?'已留下应急记录 · 再次接管':phase==='running'||phase==='paused'||state.elapsed>0||state.time>0||state.t>0?'已有本地进度 · 进入后继续':'可暂停 · 本地保存进度';}}
  const ark=read('aegis.ark.v1');
  if(ark){const state=ark.state||ark;const records=state.records||state.collected||[];const count=Array.isArray(records)?records.length:typeof records==='object'?Object.values(records).filter(Boolean).length:0;const el=document.querySelector('[data-experience-status="ark"]');if(el)el.textContent=state.complete?'航行手记已完成 · 欢迎再次登舰':count>0?`已收集 ${Math.min(4,count)} / 4 份日常记录`:'已有本地参观进度';}
 }
 sync();addEventListener('pageshow',sync);addEventListener('storage',sync);document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});
 document.querySelectorAll('[data-experience="deep"]').forEach(link=>{if(location.protocol==='file:')link.href='../深海回声/index.html';});
})();
