/* ═══════════════════════════════════════════════════════════════════
   AEGIS ARCHIVE — 交互与应用
   ═══════════════════════════════════════════════════════════════════ */
(function(){
  'use strict';

  const $  = (s,r)=> (r||document).querySelector(s);
  const $$ = (s,r)=> Array.from((r||document).querySelectorAll(s));
  const fmt = n => Number(n).toLocaleString('en-US');
  const clamp = (n,a,b)=> Math.min(b,Math.max(a,n));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const ships = window.FLEET.ships;
  const SYS = window.FLEET.systems;
  const byId = id => ships.find(s=>s.id===id);

  /* ─────────── 派生数据 ─────────── */
  function derived(s){
    let raw, eff;
    if(s.hover){ raw = 8.4; eff = 8.4; }
    else {
      const area = s.track.n*s.track.w*s.track.len; // m²
      raw = s.mass*9.80665/area;                     // kPa
      eff = raw*(1-(s.maglev||0));
    }
    return {
      pressure: eff,
      ptw: s.drive*1000/s.mass,
      density: s.mass*1000/(s.L*s.H*0.42),
      lengthKm: s.L/1000
    };
  }

  const meta = {
    ships: ships.length,
    crew: ships.reduce((a,s)=>a+s.crew,0),
    length: ships.reduce((a,s)=>a+s.L,0),
    power: ships.reduce((a,s)=>a+s.power,0)
  };

  /* ─────────── 页面数字 ─────────── */
  $$('[data-stat]').forEach(el=>{
    const k = el.dataset.stat;
    const v = meta[k];
    el.textContent = k==='power' ? fmt(v) : fmt(v);
  });

  /* ─────────── 卷首图纸 ─────────── */
  if(!$('#coverDrawing').hidden) $('#coverDrawing').innerHTML = DRAFT.render(byId('LSS-01'), {mode:'line', callouts:true});

  /* ─────────── 名录 ─────────── */
  const bucketOrder = ['全部','中枢','战斗','侦察','保障','工业','绝密'];
  const counts = {};
  ships.forEach(s=> counts[s.bucket]=(counts[s.bucket]||0)+1);

  const chipsEl = $('#regChips');
  chipsEl.innerHTML = bucketOrder.map(b=>{
    const n = b==='全部' ? ships.length : (counts[b]||0);
    return `<button class="chip${b==='全部'?' is-on':''}" data-bucket="${b}" type="button" role="tab" aria-selected="${b==='全部'}">${b}<b>${n}</b></button>`;
  }).join('');

  let current = 'LSS-01';
  let currentMode = 'model';
  let search = '';
  let filter = '全部';

  function visibleShips(){
    return ships.filter(s=> (filter==='全部' || s.bucket===filter) && (!search || [s.id,s.alias,s.family,s.role,s.type].join(' ').toLowerCase().includes(search)));
  }

  function renderRail(){
    const list = visibleShips();
    $('#shipRail').innerHTML = list.map(s=>`
      <button class="rail-item${s.id===current?' is-on':''}${s.secret?' is-secret':''}" data-ship="${s.id}" type="button" role="option" aria-selected="${s.id===current}">
        <span class="ri-n">${String(s.order).padStart(2,'0')}</span>
        <span class="ri-name">${s.alias}${s.secret?' <span class="ri-lock">Ω</span>':''}</span>
        <span class="ri-code">${s.id}</span><span class="ri-type">${s.type}</span>
      </button>`).join('') || '<p class="rail-empty">没有找到这艘舰。<br>试试舰名或编号。</p>';
    const count = document.getElementById('railCount');
    if(count) count.textContent=String(list.length).padStart(2,'0')+' SHIPS';
  }

  function renderSpec(s){
    const d = derived(s);
    $('#shipCode').textContent = s.id;
    $('#shipTag').textContent = s.secret ? 'Ω-9 绝密' : '现役';
    $('#shipTag').classList.toggle('is-secret', !!s.secret);
    $('#shipName').innerHTML = `${s.name} <em>${s.id}</em>`;
    $('#shipRole').textContent = s.role;
    if($('#shipSynopsis')) $('#shipSynopsis').textContent=s.lede;
    if($('#shipIndex')) $('#shipIndex').textContent=String(s.order).padStart(2,'0')+' / 20';
    $('#specGroup').textContent = s.secret ? 'Ω-9 战略终端' : (s.bucket+'舰');
    $('#specStamp').textContent = s.secret ? 'CLASSIFIED' : 'DECLASSIFIED';
    $('#specStamp').style.color = s.secret ? 'var(--accent)' : 'var(--text-3)';
    $('#specStamp').style.borderColor = s.secret ? 'var(--accent)' : 'var(--line)';

    const massStr = s.mass >= 10000
      ? (s.mass/10000).toFixed(1)+'<small>万吨</small>'
      : fmt(s.mass)+'<small>t</small>';
    $('#keyNums').innerHTML = `
      <div><span class="kn-v">${fmt(s.L)}<small>M</small></span><span class="kn-k">全长</span></div>
      <div><span class="kn-v">${massStr}</span><span class="kn-k">全重</span></div>
      <div><span class="kn-v">${s.speed}<small>KM/H</small></span><span class="kn-k">极速</span></div>`;

    const bars = [
      ['火力',s.stats.火力,true],['装甲',s.stats.装甲],['机动',s.stats.机动],
      ['工程',s.stats.工程],['自持',s.stats.自持]
    ];
    $('#statBars').innerHTML = bars.map(([k,v,acc])=>`
      <div class="bar${acc?' is-accent':''}"><span>${k}</span>
        <span class="bar-track"><i class="bar-fill" style="width:${v}%"></i></span>
        <em>${v}</em></div>`).join('');

    const rows = [
      ['全重', `${fmt(s.mass)} t`],
      ['乘员', `${fmt(s.crew)} 人${s.pop?` + ${fmt(s.pop)} 民众`:''}`],
      ['总装机', `${fmt(s.power)} MW`],
      ['推进', `${fmt(s.drive)} MW · ${d.ptw.toFixed(2)} kW/t`],
      ['续航', `${fmt(s.range)} km`],
      ['接地压力', s.hover ? `${d.pressure.toFixed(1)} kPa（气垫）` : `${Math.round(d.pressure)} kPa`],
      ['主武装', s.arm],
      ['特种模块', s.modules]
    ];
    $('#specTable').innerHTML = rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    $('#logTitle').textContent = s.log.t;
    $('#logText').textContent = s.log.d;
    $('#specQuote').textContent = '“'+s.quote+'”';
    const traits=window.LANDSHIP_MODELS&&LANDSHIP_MODELS.traits(s.id);
    const featureBox=$('#shipFeatures');
    if(featureBox) featureBox.innerHTML=traits?`<span>${traits.silhouette}</span>${traits.features.slice(0,4).map(x=>`<span>${x}</span>`).join('')}`:'';

    $('#stageScale').textContent = `SCALE 1:${s.L>1000?5000:2000} · ${fmt(s.L)} M`;
    $('#stageOrient').textContent = s.secret ? 'PORT ELEVATION · Ω-9' : 'PORT ELEVATION · 2187';
  }

  function renderStage(){
    const s = byId(current);
    $('.stage-frame').dataset.view = currentMode;
    $$('.modes .mode').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===currentMode)));
    if(currentMode==='section'){
      $('#shipDrawing').innerHTML = DRAFT.section(s);
      $('#stageScale').textContent = 'SECTION A–A · 1:500';
      $('#stageOrient').textContent = 'MIDSHIP TRANSVERSE SECTION';
    }else{
      $('#shipDrawing').innerHTML = DRAFT.render(s,{mode:currentMode});
      $('#stageScale').textContent = `SCALE 1:${s.L>1000?5000:2000} · ${fmt(s.L)} M`;
      $('#stageOrient').textContent = s.secret ? 'PORT ELEVATION · Ω-9' : 'PORT ELEVATION · 2187';
    }
    if(currentMode==='model'){$('#stageScale').textContent='SOLID MODEL · '+fmt(s.L)+' M';$('#stageOrient').textContent='ARTIST STUDY / '+s.id;}
    const run = document.getElementById('runBtn');
    $('#shipDrawing').classList.toggle('is-running', !run || run.classList.contains('is-on'));
    const fire = document.getElementById('fireBtn');
    if(fire){
      const has = currentMode==='model' ? !!(window.AEGIS_SCENE && AEGIS_SCENE.hasGun && AEGIS_SCENE.hasGun()) : !!$('#shipDrawing').querySelector('.turret');
      const ok = has && currentMode!=='section';
      fire.disabled = false;
      fire.classList.toggle('is-muted', !ok);
      fire.setAttribute('aria-disabled', String(!ok));
      fire.title = ok ? '主炮齐射演示（F）' : '本舰无主炮';
    }
    if(window.AEGIS_FX && window.AEGIS_FX.onStage) window.AEGIS_FX.onStage();
    if($('#sceneHint')) $('#sceneHint').textContent = currentMode==='model' ? '拖动旋转 · Ctrl + 滚轮缩放' : (currentMode==='section'?'舰体横向剖面 · SECTION A—A':'侧视工程图 · PORT ELEVATION');
    document.dispatchEvent(new CustomEvent('aegis:mode',{detail:{mode:currentMode}}));
  }

  function selectShip(id, opts){
    const s = byId(id);
    if(!s) return;
    current = id;
    if(search && !visibleShips().some(x=>x.id===id)){ search=''; if($('#shipSearch')) $('#shipSearch').value=''; }
    if(filter!=='全部' && s.bucket!==filter){ filter='全部'; syncChips(); }
    renderRail(); renderSpec(s); renderStage();
    if(!opts || !opts.silent){
      history.replaceState(null,'','#/ship/'+id);
    }
    document.dispatchEvent(new CustomEvent('aegis:ship',{detail:{id:id, ship:s}}));
  }

  function syncChips(){
    $$('#regChips .chip').forEach(c=>{
      const on = c.dataset.bucket===filter;
      c.classList.toggle('is-on',on);
      c.setAttribute('aria-selected',on);
    });
  }

  chipsEl.addEventListener('click', e=>{
    const b = e.target.closest('.chip');
    if(!b) return;
    filter = b.dataset.bucket;
    syncChips();
    renderRail();
    const list = visibleShips();
    if(list.length && !list.some(s=>s.id===current)) selectShip(list[0].id,{silent:true});
  });

  if($('#shipSearch')) $('#shipSearch').addEventListener('input',e=>{ search=e.target.value.trim().toLowerCase(); renderRail(); });

  $('#shipRail').addEventListener('click', e=>{
    const b = e.target.closest('[data-ship]');
    if(b) selectShip(b.dataset.ship);
  });

  $$('.modes .mode').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      $$('.modes .mode').forEach(b=>b.classList.toggle('is-on', b===btn));
      currentMode = btn.dataset.mode;
      renderStage();
    });
  });

  document.addEventListener('keydown', e=>{
    if(readerOpen || compareOpen || e.target.closest('input,textarea,select,[contenteditable],#fleetScene') || $('#palette').classList.contains('is-open')) return;
    if(e.key!=='ArrowUp' && e.key!=='ArrowDown') return;
    const box = $('#registry').getBoundingClientRect();
    if(box.bottom < 60 || box.top > innerHeight - 60) return;
    const list = visibleShips();
    const i = list.findIndex(s=>s.id===current);
    if(i<0) return;
    const next = list[clamp(i+(e.key==='ArrowDown'?1:-1),0,list.length-1)];
    if(next){ selectShip(next.id); e.preventDefault();requestAnimationFrame(()=>{const target=$('#shipRail [data-ship="'+next.id+'"]');if(target){target.scrollIntoView({block:'nearest',inline:'nearest'});target.focus({preventScroll:true});}}); }
  });

  renderRail(); renderSpec(byId(current)); renderStage();

  /* ─────────── 尺度对照 ─────────── */
  const compareModal = $('#compareModal');
  let compareOpen = false;
  const maxL = Math.max(...ships.map(s=>s.L));

  $('#compareBtn').addEventListener('click', ()=>{
    const sorted = ships.slice().sort((a,b)=>b.L-a.L);
    $('#compareBody').innerHTML = sorted.map(s=>`
      <div class="cmp-row">
        <div class="cmp-name"><b>${s.id}</b>${s.alias}</div>
        <div class="cmp-draw"><div style="width:${(s.L/maxL*100).toFixed(2)}%">${DRAFT.renderMini(s)}</div></div>
        <div class="cmp-len">${fmt(s.L)} m</div>
      </div>`).join('') +
      `<p class="cmp-note">同一比例 · 最长为擎苍 2,200 M · 图中长度与高度均按真实比例绘制</p>`;
    compareModal.classList.add('is-open');
    compareModal.setAttribute('aria-hidden','false');
    compareOpen = true;
    document.body.style.overflow='hidden';
  });

  function closeCompare(){
    compareModal.classList.remove('is-open');
    compareModal.setAttribute('aria-hidden','true');
    compareOpen = false;
    document.body.style.overflow='';
  }
  $('#compareClose').addEventListener('click', closeCompare);
  compareModal.addEventListener('click', e=>{ if(e.target===compareModal) closeCompare(); });

  /* ─────────── 工程系统 ─────────── */
  let sysCurrent = 0, sysZoom = 1, docZoom = 1;

  function renderSysList(){
    $('#sysList').innerHTML = SYS.map((s,i)=>`
      <li><button class="sys-item${i===sysCurrent?' is-on':''}" data-sys="${i}" type="button">
        <span class="si-n">${s.no}</span>
        <span class="si-t">${s.cn}</span>
        <span class="si-r">${s.rating}</span>
      </button></li>`).join('');
  }

  function renderSysDetail(){
    const s = SYS[sysCurrent];
    $('#sysDetail').innerHTML = `
      <div class="sys-fig"><div class="sys-fig-inner" style="transform:scale(${sysZoom});">${FIGS[s.fig]()}</div><span class="sys-fig-cap">FIG. ${s.no} · ${s.en}</span><span class="module-zoom sys-zoom" role="group" aria-label="工程图缩放"><button type="button" data-sys-zoom="out" aria-label="缩小工程图">−</button><output data-sys-zoom-readout>${Math.round(sysZoom*100)}%</output><button type="button" data-sys-zoom="in" aria-label="放大工程图">＋</button></span></div>
      <div class="sys-title"><h3>${s.cn}</h3><span class="en">${s.en}</span></div>
      <p class="sys-lede">${s.lede}</p>
      <div class="sys-params">${s.params.map(p=>`<div><span class="sp-v">${p.v}</span><span class="sp-k">${p.k}</span></div>`).join('')}</div>
      <div class="sys-body">
        <div>${s.body.map(p=>`<p>${p}</p>`).join('')}</div>
        <div class="sys-notes"><h4>Engineering Notes</h4><ul>${s.notes.map((n,i)=>`<li><b>0${i+1}</b><span>${n}</span></li>`).join('')}</ul></div>
      </div>`;
  }

  $('#sysList').addEventListener('click', e=>{
    const b = e.target.closest('[data-sys]');
    if(!b) return;
    sysCurrent = Number(b.dataset.sys);
    sysZoom = 1;
    renderSysList(); renderSysDetail();
  });
  $('#sysDetail').addEventListener('click', e=>{const b=e.target.closest('[data-sys-zoom]');if(!b)return;sysZoom=clamp(sysZoom*(b.dataset.sysZoom==='in'?1.18:.85),.75,1.6);renderSysDetail();});

  /* 初始渲染在文件末尾统一调用（FIGS 在下方声明） */

  /* ─────────── 编成序列 ─────────── */
  $('#orbatCols').innerHTML = window.ORBAT.map(g=>`
    <div class="orbat-group">
      <h4>${g.g} · ${g.en}</h4>
      <ul>${g.ids.map(id=>{
        const s = byId(id);
        return `<li><a class="orbat-link" href="#registry" data-jump="${id}"><span>${s.alias}</span><span>${s.id}</span></a></li>`;
      }).join('')}</ul>
    </div>`).join('');

  $('#orbatCols').addEventListener('click', e=>{
    const a = e.target.closest('[data-jump]');
    if(!a) return;
    selectShip(a.dataset.jump);
  });

  /* ─────────── 编成态势图 ─────────── */
  /* 编成态势图在文件末尾绘制 */

  /* ─────────── 编年 ─────────── */
  $('#timeline').innerHTML = window.FLEET.timeline.map(t=>`
    <article class="tl-row${t.key?' is-key':''} reveal">
      <div class="tl-year">${t.y}<small>${t.tag}</small></div>
      <div class="tl-rule"></div>
      <div class="tl-body"><h3>${t.t}</h3><p>${t.d}</p></div>
    </article>`).join('');

  /* ─────────── 盖亚 ─────────── */
  $('#gaiaDrawing').innerHTML = DRAFT.renderGaia();
  let gState = 0;

  function renderGaiaStates(){
    const st = window.FLEET.gaia.states;
    const hadFocus = $('#gaiaStates').contains(document.activeElement);
    $('#gaiaStates').innerHTML = st.map((s,i)=>`
      <button class="gstate${i===gState?' is-on':''}" data-gstate="${i}" type="button" role="tab" aria-selected="${i===gState}">
        <span class="gs-n">${s.n}</span><span class="gs-t">${s.cn}</span>
      </button>`).join('');
    if(hadFocus) $('#gaiaStates [data-gstate="'+gState+'"]').focus({preventScroll:true});
    const c = st[gState];
    const info = document.getElementById('gaiaInfo');
    if(info) info.innerHTML = `
      <h4>${c.cn}</h4><span class="en">${c.en}</span>
      <p>${c.d}</p>
      <div class="gstate-params">${c.params.map(p=>`<div><span>${p.k}</span><b>${p.v}</b></div>`).join('')}</div>`;
    const badge = document.getElementById('g3dState');
    if(badge) badge.textContent = `${c.n} ${c.cn}`;
    window.__gaiaState = c.id;
    document.dispatchEvent(new CustomEvent('aegis:gaia',{detail:{state:c.id,index:gState}}));
    if(window.GAIA3D && window.GAIA3D.setState) window.GAIA3D.setState(c.id);
  }

  $('#gaiaStates').addEventListener('click', e=>{
    const b = e.target.closest('[data-gstate]');
    if(!b) return;
    gState = Number(b.dataset.gstate);
    renderGaiaStates();
  });

  /* 盖亚形态初始渲染在文件末尾调用 */

  $('#gaiaTable').innerHTML = `
    <thead><tr><th>项目</th><th>数值</th><th>备注</th><th>可行性</th></tr></thead>
    <tbody>${window.FLEET.gaia.table.map(r=>`
      <tr><td>${r.k}</td><td class="v-mono">${r.v}</td><td>${r.n}</td><td><span class="grade ${r.g.toLowerCase()}">${r.g}</span></td></tr>`).join('')}
    </tbody>`;

  /* ─────────── 七卷 ─────────── */
  $('#docsGrid').innerHTML = window.DOCS.map(d=>`
    <button class="doc-card reveal" data-doc="${d.id}" type="button">
      <span class="doc-n">卷 ${d.no}</span>
      <span class="doc-t">${d.title}</span>
      <span class="doc-e">${d.en}</span>
      <span class="doc-d">${d.desc}</span>
      <span class="doc-meta"><span>${d.date}</span><span>${d.author}</span><span class="doc-more">阅读 →</span></span>
    </button>`).join('');

  /* ─────────── 阅读器 ─────────── */
  const reader = $('#reader');
  const readerPage = $('#readerPage');
  const readerBody = $('.reader-body');
  let readerOpen = false;
  let docIndex = 0;
  let readerZoom = 1;

  function syncReaderZoom(){
    readerPage.style.setProperty('--reader-zoom',readerZoom);
    const out=$('#readerZoomReadout');if(out)out.textContent=Math.round(readerZoom*100)+'%';
  }
  function changeReaderZoom(factor){readerZoom=clamp(readerZoom*factor,.85,1.35);syncReaderZoom();}

  function openDoc(i){
    docIndex = (i+window.DOCS.length)%window.DOCS.length;
    const d = window.DOCS[docIndex];
    $('#readerTitle').textContent = `卷 ${d.no} · ${d.title}`;
    $('#readerMeta').innerHTML = `<div class="rm-t">${d.code}</div>
      <p>${d.author}<br>${d.date}<br>${d.level} · 约 ${d.mins}</p>`;
    readerPage.innerHTML = `
      <p class="rp-eyebrow">VOL. ${d.no} / ${d.en}</p>
      <h2>${d.title}</h2>
      <p class="rp-sub">${d.subtitle}</p>
      <div class="rp-meta"><span>${d.code}</span><span>${d.date}</span><span>${d.author}</span><span>${d.level}</span></div>
      ${d.body}`;
    // TOC
    const h3 = $$('#readerPage h3');
    $('#readerToc').innerHTML = h3.map((h,i)=>`<li><a href="#rp-${i}" data-toc="${i}">${h.textContent}</a></li>`).join('');
    h3.forEach((h,i)=>{ h.id='rp-'+i; });
    readerBody.scrollTop = 0;
    $('#readerProgress').style.width='0%';
    history.replaceState(null,'','#/doc/'+d.id);
    document.dispatchEvent(new CustomEvent('aegis:doc',{detail:{index:docIndex, doc:d}}));
  }

  function openReader(i){
    openDoc(i);
    reader.classList.add('is-open');
    reader.setAttribute('aria-hidden','false');
    readerOpen = true;
    document.body.style.overflow='hidden';
    setTimeout(()=> readerBody.focus(),50);
  }

  function closeReader(){
    reader.classList.remove('is-open');
    reader.setAttribute('aria-hidden','true');
    readerOpen = false;
    document.body.style.overflow='';
    history.replaceState(null,'','#docs');
    $('#docs').scrollIntoView({behavior: reduce?'auto':'smooth'});
  }

  $$('[data-open-docs]').forEach(b=> b.addEventListener('click', ()=> openReader(0)));
  $('#docsTopBtn').addEventListener('click', ()=> openReader(0));
  $('#docsGrid').addEventListener('click', e=>{
    const c = e.target.closest('[data-doc]');
    if(!c) return;
    openReader(window.DOCS.findIndex(d=>d.id===c.dataset.doc));
  });
  $('#readerClose').addEventListener('click', closeReader);
  $('#readerZoomIn')?.addEventListener('click',()=>changeReaderZoom(1.1));
  $('#readerZoomOut')?.addEventListener('click',()=>changeReaderZoom(.9));
  syncReaderZoom();
  $('#readerPrev').addEventListener('click', ()=>{ openDoc(docIndex-1); });
  $('#readerNext').addEventListener('click', ()=>{ openDoc(docIndex+1); });
  $('#readerToc').addEventListener('click', e=>{
    const a = e.target.closest('[data-toc]');
    if(!a) return;
    e.preventDefault();
    const h = $('#rp-'+a.dataset.toc);
    if(!h) return;
    const top = h.getBoundingClientRect().top - readerBody.getBoundingClientRect().top + readerBody.scrollTop - 16;
    readerBody.scrollTo({top, behavior: reduce?'auto':'smooth'});
  });
  readerBody.addEventListener('scroll', ()=>{
    const max = readerBody.scrollHeight - readerBody.clientHeight;
    const p = max>0 ? readerBody.scrollTop/max*100 : 0;
    $('#readerProgress').style.width = p+'%';
  }, {passive:true});

  /* ─────────── 主题 ─────────── */
  const root = document.documentElement;
  const themeBtn = $('#themeBtn');
  function setTheme(t){
    t = (t==='archive') ? 'archive' : 'tactical';
    root.dataset.theme = t;
    try{ localStorage.setItem('aegis-voyage-theme',t); }catch(e){}
    const m = document.querySelector('meta[name=theme-color]');
    if(m) m.setAttribute('content', t==='archive' ? '#eeebe4' : '#1c2420');
    document.dispatchEvent(new CustomEvent('aegis:theme',{detail:{theme:t}}));
  }
  let saved = 'archive';
  try{ saved = localStorage.getItem('aegis-voyage-theme') || 'archive'; }catch(e){}
  if(saved==='night'||saved==='paper') saved = saved==='paper' ? 'archive' : 'tactical';
  setTheme(saved);
  themeBtn.addEventListener('click', ()=> setTheme(root.dataset.theme==='archive'?'tactical':'archive'));

  /* ─────────── 顶栏与滚动 ─────────── */
  const navLinks = $$('.nav a');
  const sections = navLinks.map(a=> $(a.getAttribute('href'))).filter(Boolean);
  const bar = $('#progressBar');

  function onScroll(){
    const h = document.documentElement;
    const total = h.scrollHeight - h.clientHeight;
    bar.style.width = (total>0 ? h.scrollTop/total*100 : 0) + '%';

    let active = null;
    sections.forEach(sec=>{
      const r = sec.getBoundingClientRect();
      if(r.top <= 140) active = sec.id;
    });
    navLinks.forEach(a=>{
      a.classList.toggle('is-active', !!active && a.getAttribute('href')==='#'+active);
    });
  }
  addEventListener('scroll', onScroll, {passive:true});
  addEventListener('resize', onScroll);
  onScroll();

  /* 手机菜单 */
  const burger = $('#burger');
  const bar2 = $('#topbar');
  burger.addEventListener('click', ()=>{
    const open = bar2.classList.toggle('is-open');
    burger.setAttribute('aria-expanded', open);
  });
  $$('.nav a').forEach(a=> a.addEventListener('click', ()=>{
    bar2.classList.remove('is-open');
    burger.setAttribute('aria-expanded','false');
  }));

  /* 平滑滚动 */
  $$('a[href^="#"]').forEach(a=>{
    a.addEventListener('click', e=>{
      const id = a.getAttribute('href');
      if(id==='#' || id.length<2 || id.startsWith('#/')) return;
      const t = $(id);
      if(!t) return;
      e.preventDefault();
      t.scrollIntoView({behavior: reduce?'auto':'smooth', block:'start'});
    });
  });

  /* 揭示动画 */
  if('IntersectionObserver' in window){
    const io = new IntersectionObserver(entries=>{
      entries.forEach(en=>{
        if(en.isIntersecting){ en.target.classList.add('in'); io.unobserve(en.target); }
      });
    },{rootMargin:'0px 0px -12% 0px', threshold:.08});
    $$('.reveal').forEach(el=> io.observe(el));
  }else{
    $$('.reveal').forEach(el=> el.classList.add('in'));
  }

  /* ─────────── 键盘 ─────────── */
  document.addEventListener('keydown', e=>{
    if($('#palette').classList.contains('is-open')) return;
    if(e.key==='Escape'){
      if(compareOpen) closeCompare();
      else if(readerOpen) closeReader();
    }
    if(readerOpen){
      if(e.key==='ArrowLeft') openDoc(docIndex-1);
      if(e.key==='ArrowRight') openDoc(docIndex+1);
    }
  });

  /* ─────────── 深链 ─────────── */
  function handleHash(){
    const h = location.hash;
    if(h==='#/compare'){ $('#compareBtn').click(); return; }
    let m = h.match(/^#\/ship\/(.+)$/);
    if(m){ selectShip(m[1],{silent:true}); }
    m = h.match(/^#\/doc\/(.+)$/);
    if(m){
      const i = window.DOCS.findIndex(d=>d.id===m[1]);
      if(i>=0) openReader(i);
    }
  }
  addEventListener('hashchange', handleHash);
  handleHash();

  /* 查询参数：?ship=LSS-01&mode=section */
  (function(){
    const q = new URLSearchParams(location.search);
    const th = q.get('theme');
    if(th) setTheme(th==='paper' ? 'archive' : (th==='archive' ? 'archive' : 'tactical'));
    const sid = q.get('ship');
    if(sid && byId(sid)) selectShip(sid,{silent:true});
    const md = q.get('mode');
    if(md && ['model','line','section','tactical'].indexOf(md)>=0){
      currentMode = md;
      $$('.modes .mode').forEach(b=> b.classList.toggle('is-on', b.dataset.mode===md));
      renderStage();
    }
    const sc = q.get('scroll');
    if(sc){
      const el = document.getElementById(sc);
      if(el) requestAnimationFrame(()=> el.scrollIntoView({block:'start', behavior:'instant'}));
    }
  })();

  /* ═══════════════════════════════════════════════════════════════
     图例与图解
     ═══════════════════════════════════════════════════════════════ */
  function svgWrap(w,h,inner,extra){
    let g='';
    for(let x=40;x<w;x+=40) g+=`<line class="s-hair" x1="${x}" y1="12" x2="${x}" y2="${h-12}" opacity=".22"/>`;
    for(let y=40;y<h;y+=40) g+=`<line class="s-hair" x1="12" y1="${y}" x2="${w-12}" y2="${y}" opacity=".22"/>`;
    g+=`<rect class="s-hair" x="12" y="12" width="${w-24}" height="${h-24}"/>`;
    [[12,12,1,1],[w-12,12,-1,1],[12,h-12,1,-1],[w-12,h-12,-1,-1]].forEach(([x,y,dx,dy])=>{
      g+=`<path class="s-detail" d="M${x + dx*14},${y} L${x},${y} L${x},${y + dy*14}"/>`;
    });
    return `<svg class="plate-svg dia" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" ${extra||''}>${g}${inner}</svg>`;
  }
  const L=(x1,y1,x2,y2,c='s-line')=>`<line class="${c}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  const R=(x,y,w,h,c='s-line')=>`<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
  const C=(cx,cy,r,c='s-line')=>`<circle class="${c}" cx="${cx}" cy="${cy}" r="${r}"/>`;
  const P=(d,c='s-line')=>`<path class="${c}" d="${d}"/>`;
  const T=(x,y,t,size,c='s-text',anchor='start')=>`<text class="${c}" x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}">${t}</text>`;

  const FIGS = {
    core(){
      let o='';
      o+=C(210,132,58,'s-line')+C(210,132,44,'s-hair')+C(210,132,30,'s-line')+C(210,132,12,'s-accent');
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        o+=L(210+Math.cos(a)*58,132+Math.sin(a)*58,210+Math.cos(a)*71,132+Math.sin(a)*71,'s-hair');
      }
      // 四联母线：上下各两路
      [[150,58],[270,58],[150,206],[270,206]].forEach(([x,y])=>{
        o+=L(210,132,x,y,'s-accent');
        o+=C(x,y,4,'s-accent-f');
      });
      o+=L(150,58,86,58,'s-accent')+L(270,58,334,58,'s-accent');
      o+=L(150,206,86,206,'s-accent')+L(270,206,334,206,'s-accent');
      o+=T(86,54,'4 × 2,400 MW',8)+T(334,54,'PEAK 9,600 MW',8,'s-text','end');
      o+=T(86,222,'COOLANT 4.1 %',7)+T(334,222,'RAMP 0.8 s',7,'s-text','end');
      o+=T(210,136,'CORE',8,'s-accent','middle');
      o+=T(24,112,'61.4 %',12)+T(24,124,'THERMAL EFF.',7);
      o+=T(396,112,'12 yr',12,'s-text','end')+T(396,124,'REFUEL',7,'s-text','end');
      o+=T(24,40,'GEN-IV ORIGINIUM FUSION · TWELVE-LAYER COIL',7);
      return svgWrap(420,260,o);
    },
    armor(){
      let o='';
      const layers=[
        [0,48,120,'NANO-CERAMIC'],
        [1,72,90,'LIQUID METAL ×18'],
        [2,92,62,'POLYMER GEL'],
        [3,108,90,'TI LOAD BASE']
      ];
      layers.forEach(([i,x,w,label])=>{
        o+=R(x,70+i*22,w,20, i===1?'s-accent-f':'s-body');
        o+=T(x+6,84+i*22,label,7);
      });
      // 弹丸
      o+=P('M330,54 L250,120','s-accent');
      o+=P('M250,120 l-8,-2 l2,8 z','s-accent-f');
      o+=T(336,52,'KE ROUND',7);
      // 厚度标注
      o+=L(360,70,360,160,'s-dim');
      [70,92,114,136,160].forEach(y=> o+=L(354,y,366,y,'s-dim'));
      o+=T(392,120,'532 mm',10,'s-text','end');
      o+=T(24,40,'FOUR LAYERS · EQUIV. 3,200 mm RHA',7);
      o+=T(24,206,'IMPACT ANGLE +7° → PENETRATION ÷ 10',7);
      o+=T(24,222,'SELF-HEAL 45 s · MASS −59 %',7);
      return svgWrap(420,260,o);
    },
    chassis(){
      let o='';
      o+=P('M14,200 L70,200 L96,160 L150,160 L176,200 L240,200 L266,172 L320,172 L348,206 L406,206','s-hair');
      o+=L(14,206,406,206,'s-hair');
      // 车体
      o+=P('M90,96 L330,96 L330,150 L90,150 Z','s-body');
      o+=C(130,164,16,'s-line')+C(126,164,4,'s-hair');
      o+=C(210,164,16,'s-line')+C(206,164,4,'s-hair');
      o+=C(290,164,16,'s-line')+C(286,164,4,'s-hair');
      o+=L(130,150,130,96,'s-hair')+L(210,150,210,96,'s-hair')+L(290,150,290,96,'s-hair');
      // 悬架
      [130,210,290].forEach(x=>{ o+=L(x-14,164,x,190,'s-hair'); o+=L(x+14,164,x,190,'s-hair'); });
      // 包络
      o+=P('M60,196 A170,120 0 0 1 360,196','s-accent');
      o+=T(210,182,'38°',9,'s-accent','middle');
      o+=L(300,206,360,206,'s-dim'); o+=L(300,202,300,210,'s-dim'); o+=L(360,202,360,210,'s-dim');
      o+=T(330,222,'12 m',8,'s-text','middle');
      o+=T(24,40,'64 PARALLEL BOGIES · 1.4 m TRAVEL',7);
      o+=T(24,58,'MILLIMETRE-WAVE TERRAIN SCAN 3.2 km',7);
      return svgWrap(420,260,o);
    },
    datalink(){
      let o='';
      const nodes=[[90,90],[210,60],[330,96],[150,190],[280,196],[210,130]];
      const edges=[[0,5],[1,5],[2,5],[3,5],[4,5],[0,1],[1,2],[3,4]];
      edges.forEach(([a,b])=>{
        o+=L(nodes[a][0],nodes[a][1],nodes[b][0],nodes[b][1],'s-hair');
      });
      nodes.forEach((n,i)=>{
        o+=C(n[0],n[1],i===5?13:8,i===5?'s-accent-f':'s-line');
        if(i===5) o+=T(n[0],n[1]+3,'HUB',6,'s-accent','middle');
      });
      o+=T(210,30,'LAUNCH → HUB',7,'s-text','middle')+T(210,42,'0.21 ms',8,'s-accent','middle');
      o+=T(352,150,'FIRE CONTROL',7)+T(352,162,'0.16 ms',8,'s-accent');
      o+=T(36,224,'END-TO-END 0.70 ms',9)+T(36,236,'SELF-HEAL 300 ms',7);
      o+=T(330,236,'20+ NODES',7,'s-text','end');
      return svgWrap(420,260,o);
    },
    biosphere(){
      let o='';
      o+=P('M110,190 A100,100 0 0 1 310,190','s-line');
      o+=L(100,190,320,190,'s-line');
      o+=L(210,90,210,190,'s-hair');
      o+=P('M150,190 A60,60 0 0 1 270,190','s-hair');
      // 循环箭头
      o+=P('M150,150 A78,78 0 0 1 270,150','s-accent');
      o+=P('M270,150 l-7,-4 l1,9 z','s-accent-f');
      o+=T(210,120,'H₂O · O₂ · C',9,'s-accent','middle');
      o+=T(128,208,'99.99 %',10)+T(128,220,'WATER',7);
      o+=T(292,208,'4.2 t/d',10,'s-text','end')+T(292,220,'OXYGEN',7,'s-text','end');
      o+=T(210,58,'18 MONTHS CLOSED LOOP',8,'s-text','middle');
      o+=T(24,236,'CYCLE EFFICIENCY 99.8 % · DUST SEALED',7);
      return svgWrap(420,260,o);
    },
    swarm(){
      let o='';
      const hub=[210,130];
      o+=C(hub[0],hub[1],14,'s-accent-f');
      const clusters=[[110,84,'RECON',180],[312,86,'INTERCEPT',124],[180,198,'DAMAGE CTRL',96]];
      clusters.forEach(([cx,cy,label,n])=>{
        o+=L(hub[0],hub[1],cx,cy,'s-hair');
        for(let i=0;i<9;i++){
          const a=i*Math.PI*2/9, r=24+(i%3)*9;
          o+=C(cx+Math.cos(a)*r,cy+Math.sin(a)*r,2.6,'s-detail');
        }
        o+=T(cx,cy+48,label,7,'s-text','middle');
        o+=T(cx,cy+60,n+' UAV',9,'s-accent','middle');
      });
      o+=T(hub[0],hub[1]+4,'7',7,'s-accent','middle');
      o+=T(24,40,'DECISION LATENCY 8 ms · REFORM 1.2 s',7);
      o+=T(24,246,'320 UNITS · NO HUMAN PILOT ONBOARD',7);
      return svgWrap(420,260,o);
    },
    maglev(){
      let o='';
      o+=R(76,86,268,44,'s-body');
      o+=L(76,130,344,130,'s-hair');
      for(let i=0;i<6;i++) o+=R(92+i*42,138,26,12,'s-line');
      o+=L(92,160,320,160,'s-hair');
      for(let i=0;i<6;i++){
        const x=105+i*42;
        o+=L(x,152,x,142,'s-accent');
        o+=P(`M${x-4},${146} l4,-6 l4,6`,'s-accent');
      }
      o+=T(210,80,'HULL 2.86 Mt',8,'s-text','middle');
      o+=T(210,168,'42 mm GAP · 64 COILS',7,'s-text','middle');
      // 载荷条
      for(let i=0;i<8;i++){
        const h=16+((i*13)%26);
        o+=R(86+i*32,232-h,16,h,i%3?'s-hair':'s-accent-f');
      }
      o+=T(24,40,'LOAD DISTRIBUTION ACROSS 8 SECTORS',7);
      o+=T(360,60,'−38 dB',12,'s-text','end');
      return svgWrap(420,260,o);
    },
    shield(){
      let o='';
      o+=C(210,140,44,'s-body');
      o+=P('M186,124 L234,124 L222,158 L198,158 Z','s-line');
      [70,96,122].forEach((r,i)=>{
        o+=P(`M${210-r},160 A${r},${r} 0 0 1 ${210+r},160`,'s-accent').replace('class="s-accent"',`class="s-accent" opacity="${0.75-i*0.18}"`);
      });
      // 来袭
      [[60,60,190,118],[350,64,240,128]].forEach(([x1,y1,x2,y2])=>{
        o+=L(x1,y1,x2,y2,'s-hair');
        o+=P(`M${x2},${y2} l-7,-3 l1,8 z`,'s-detail');
      });
      o+=T(210,60,'PHASE 60 Hz',8,'s-accent','middle');
      o+=T(210,196,'RADIUS 480 m · DEPLOY 0.9 s',7,'s-text','middle');
      o+=T(24,40,'INCIDENT KINETIC / ENERGY DECOHERED',7);
      o+=T(24,240,'SHIELD PRIORITY: RESCUE → FIRE CONTROL → HULL',7);
      return svgWrap(420,260,o);
    },
    modular(){
      let o='';
      for(let i=0;i<6;i++)for(let j=0;j<4;j++){
        const x=70+i*42, y=64+j*34;
        const hot=(i===2&&j===1)||(i===4&&j===2)||(i===1&&j===2);
        o+=R(x,y,34,26,hot?'s-accent-f':'s-hair');
      }
      o+=T(210,44,'1,024 STANDARD MODULES · 3 INTERFACES',7,'s-text','middle');
      o+=P('M320,196 L356,196','s-accent');
      o+=P('M356,196 l-6,-4 l0,8 z','s-accent-f');
      o+=T(210,232,'6.0 h FULL RECONFIGURATION · 90 min SECTION SWAP',7,'s-text','middle');
      return svgWrap(420,260,o);
    }
  };

  const GAIA_FIGS = {
    land(){
      let o='';
      o+=P('M80,150 L340,150 L340,178 L80,178 Z','s-body');
      for(let i=0;i<7;i++) o+=C(100+i*36,185,9,'s-hair');
      o+=P('M80,150 A70,40 0 0 1 150,150','s-hair');
      o+=L(80,150,340,150,'s-line');
      o+=T(210,120,'8,500 M',10,'s-text','middle');
      o+=T(210,204,'TRACK 24 × 40 M · 126 kPa',7,'s-text','middle');
      return svgWrap(420,230,o);
    },
    sea(){
      let o='';
      o+=P('M70,150 L350,150 L320,178 L100,178 Z','s-body');
      o+=P('M40,190 Q120,176 210,190 T380,190','s-hair');
      o+=L(70,150,70,132,'s-hair')+L(350,150,350,132,'s-hair');
      o+=P('M70,132 L110,150','s-hair')+P('M350,132 L310,150','s-hair');
      o+=T(210,112,'FLOAT ISLANDS 1 : 6.5',8,'s-text','middle');
      o+=T(210,208,'4,800 m TEST DEPTH · 18 kn',7,'s-text','middle');
      return svgWrap(420,230,o);
    },
    deploy(){
      let o='';
      for(let i=0;i<5;i++) o+=P(`M${70+i*58},150 A29,29 0 0 1 ${70+i*58+58},150`,'s-line');
      o+=L(60,150,360,150,'s-hair');
      for(let i=0;i<12;i++) o+=R(64+i*26,158,16,22,'s-hair');
      o+=T(210,120,'14 × 9 km CITY FOOTPRINT',8,'s-text','middle');
      o+=T(210,206,'9 DOMES · 92 km² · 72 h DEPLOY',7,'s-text','middle');
      return svgWrap(420,230,o);
    },
    star(){
      let o='';
      o+=C(210,120,30,'s-body');
      [52,74,96].forEach((r,i)=>{
        o+=`<ellipse class="s-accent" cx="210" cy="120" rx="${r}" ry="${r*0.34}" transform="rotate(${-18+i*18} 210 120)" fill="none"/>`;
      });
      o+=T(210,60,'JUMP ARRAY · 6 RINGS',8,'s-text','middle');
      o+=T(210,196,'THEORETICAL RADIUS 50 ly',7,'s-text','middle');
      return svgWrap(420,230,o);
    }
  };

  /* 编成态势图 */
  function formationSVG(){
    const cx=360, cy=352;
    const P=(x,y)=>[cx+x,cy+y];
    const ang=(deg,r)=>[Math.cos((deg-90)*Math.PI/180)*r, Math.sin((deg-90)*Math.PI/180)*r];
    let o='';
    // 环
    o+=`<circle cx="${cx}" cy="${cy}" r="280" fill="none" class="s-hair"/>`;
    o+=`<circle cx="${cx}" cy="${cy}" r="196" fill="none" class="s-detail" stroke-dasharray="4 5"/>`;
    o+=`<circle cx="${cx}" cy="${cy}" r="112" fill="none" class="s-hair"/>`;
    o+=`<circle cx="${cx}" cy="${cy}" r="46" fill="none" class="s-accent" opacity=".5"/>`;
    // 方位辐条
    for(let i=0;i<8;i++){
      const [x,y]=ang(i*45,280);
      o+=`<line class="s-hair" x1="${cx}" y1="${cy}" x2="${cx+x}" y2="${cy+y}" opacity=".5"/>`;
    }
    // 外圈刻度
    for(let i=0;i<72;i++){
      const a=i*5, r1=i%9===0?268:274, r2=280;
      const [x1,y1]=ang(a,r1), [x2,y2]=ang(a,r2);
      o+=`<line class="s-hair" x1="${cx+x1}" y1="${cy+y1}" x2="${cx+x2}" y2="${cy+y2}"/>`;
    }
    // 方位字
    [['N',0],['E',90],['S',180],['W',270]].forEach(([t,a])=>{
      const [x,y]=ang(a,300);
      o+=`<text class="s-text" x="${cx+x}" y="${cy+y+4}" font-size="10" text-anchor="middle">${t}</text>`;
    });
    // 环标注
    o+=`<text class="s-text" x="${cx}" y="${cy-286}" font-size="9" text-anchor="middle">雷达感知 200 KM</text>`;
    o+=`<text class="s-text" x="${cx}" y="${cy-202}" font-size="9" text-anchor="middle">防护圈 60 KM</text>`;
    o+=`<text class="s-text" x="${cx}" y="${cy-118}" font-size="9" text-anchor="middle">编队核心 12 KM</text>`;
    // 舰位
    const place=[
      ['LSS-01',0,0,'方舟'],
      ['LST-07',270,86,'破城者'],['LSQ-09',90,86,'雷鸣'],['LSC-05',180,86,'壁垒'],
      ['LSD-13',0,86,'镇岳'],['LSG-02',225,96,'庇护'],['LSO-04',45,96,'巡牧者'],
      ['LSR-03',305,176,'疾风'],['LSP-02',55,176,'惊鸿'],['LSE-08',270,176,'传灯'],
      ['LSM-06',120,176,'育母'],['LSF-12',200,176,'铸星'],['LSH-14',340,176,'潜航者'],
      ['LSW-16',210,240,'归墟'],['LSN-17',90,240,'擎苍'],['LSA-15',145,240,'穗城']
    ];
    place.forEach(([id,a,r,label],i)=>{
      const [dx,dy]= r===0?[0,0]:ang(a,r);
      const x=cx+dx, y=cy+dy;
      const sec=!!byId(id).secret;
      if(i===0){
        o+=`<rect class="s-accent-f" x="${x-13}" y="${y-8}" width="26" height="16"/>`;
        o+=`<rect class="s-accent" x="${x-13}" y="${y-8}" width="26" height="16" fill="none"/>`;
      }else{
        o+=`<rect class="s-body" x="${x-9}" y="${y-5}" width="18" height="10"/>`;
        o+=`<line class="s-detail" x1="${x-9}" y1="${y}" x2="${x+9}" y2="${y}"/>`;
      }
      const lx = dx>=0 ? x+14 : x-14;
      const anchor = dx>=0 ? 'start' : 'end';
      const ly = dy>18 ? y+16 : y-10;
      o+=`<text class="s-text" x="${lx}" y="${ly}" font-size="10.5" text-anchor="${anchor}">${label}</text>`;
    });
    // 绝密终端
    const secret=[['灰烬',318],['回响',42],['星幕',138],['时算',222]];
    secret.forEach(([label,a])=>{
      const [dx,dy]=ang(a,268);
      const x=cx+dx,y=cy+dy;
      o+=`<path class="s-accent" d="M${x},${y-7} L${x+7},${y} L${x},${y+7} L${x-7},${y} Z" fill="none"/>`;
      o+=`<text class="s-text" x="${x}" y="${y+20}" font-size="9" text-anchor="middle">${label}</text>`;
    });
    // 图例
    o+=`<rect class="s-hair" x="24" y="20" width="300" height="52"/>`;
    o+=`<text class="s-text" x="38" y="38" font-size="9">FORMATION · 40 MIN CLOSE-UP</text>`;
    o+=`<text class="s-text" x="38" y="54" font-size="8">□ 现役舰　◇ Ω-9 终端　— 指挥链路</text>`;
    o+=`<text class="s-text" x="696" y="700" font-size="8" text-anchor="end">NORTH ↑ · 2187.09 · 示意非按距离比例</text>`;
    return svgWrap(720,720,o);
  }

  /* ─────────── 对外接口（fx.js） ─────────── */
  window.AEGIS = {
    selectShip: selectShip,
    openDoc: openReader,
    closeReader: closeReader,
    setTheme: setTheme,
    ships: ships,
    docs: window.DOCS,
    current: ()=> current,
    mode: ()=> currentMode
  };

  /* ─────────── 初始渲染（FIGS 已就绪） ─────────── */
  $('#formationFig').innerHTML = formationSVG();
  renderSysList();
  renderSysDetail();
  renderGaiaStates();

})();


