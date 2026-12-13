/* ═══════════════════════════════════════════════════════════════════
   AEGIS FX — 战术界面行为层
   启动序列 / 粒子场 / 光标 / HUD / 全息图纸 / 解密 / 指令台 / 音效
   ═══════════════════════════════════════════════════════════════════ */
(function(){
  'use strict';
  const $  = (s,r)=> (r||document).querySelector(s);
  const $$ = (s,r)=> Array.from((r||document).querySelectorAll(s));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer:fine)').matches;
  const fmt = n => Number(n).toLocaleString('en-US');
  const root = document.documentElement;
  const isTactical = ()=> root.dataset.theme === 'tactical';

  /* ═══════════ 1. 启动序列 ═══════════ */
  const boot = $('#boot');
  const bootBar = $('#bootBar');
  const bootPct = $('#bootPct');
  const bootStage = $('#bootStage');
  const bootLog = $('#bootLog');
  let booted = false;

  const bootLines = [
    ['源石地脉阵列', 'LINKED'],
    ['量子数据链', 'SYNC 0.70 ms'],
    ['二十舰型图谱', 'LOADED'],
    ['Ω-9 密级校验', 'SEALED'],
    ['战术态势图层', 'READY']
  ];

  function endBoot(){
    if(booted) return;
    booted = true;
    boot.classList.add('is-done');
    document.body.classList.add('booted');
    setTimeout(()=>{ boot.style.display='none'; }, 900);
    document.dispatchEvent(new CustomEvent('aegis:boot'));
  }

  function runBoot(){
    if(/[?&]bootdemo=1/.test(location.search)){
      bootBar.style.width='72%'; bootPct.textContent='072 %'; bootStage.textContent='DECRYPTING REGISTRY';
      bootLog.innerHTML = bootLines.map(function(l){return '<div style="opacity:1;transform:none">&gt; '+l[0]+' <b>'+l[1]+'</b></div>';}).join('');
      return;
    }
    let seen = false;
    try{ seen = sessionStorage.getItem('aegis-booted') === '1'; }catch(e){}
    const skip = /[?&](static|noboot)=1/.test(location.search) || seen || reduce;
    if(skip){ endBoot(); return; }
    let t0 = performance.now(), p = 0, li = 0;
    const dur = 1900;
    function tick(now){
      const k = Math.min(1,(now-t0)/dur);
      p = Math.round((1-Math.pow(1-k,3))*100);
      bootBar.style.width = p+'%';
      bootPct.textContent = String(p).padStart(3,'0')+' %';
      if(k<1){
        const want = Math.min(bootLines.length, Math.floor(k*bootLines.length*1.15));
        while(li<want){
          const [k1,v] = bootLines[li];
          const d = document.createElement('div');
          d.innerHTML = '&gt; '+k1+' <b>'+v+'</b>';
          bootLog.appendChild(d);
          li++;
        }
        if(k>.18) bootStage.textContent='LINK ESTABLISHED';
        if(k>.55) bootStage.textContent='DECRYPTING REGISTRY';
        if(k>.85) bootStage.textContent='HANDOVER TO BRIDGE';
        requestAnimationFrame(tick);
      }else{
        bootStage.textContent='ONLINE';
        setTimeout(()=>{ endBoot(); try{sessionStorage.setItem('aegis-booted','1');}catch(e){} }, 320);
      }
    }
    requestAnimationFrame(tick);
  }

  if(boot){
    const skipBoot = ()=> endBoot();
    boot.addEventListener('click', skipBoot);
    addEventListener('keydown', e=>{ if(!booted && (e.key==='Enter'||e.key===' '||e.key==='Escape')) endBoot(); }, {once:false});
    runBoot();
  }

  /* ═══════════ 2. 粒子场 ═══════════ */
  const cv = $('#fx-field');
  let ctx = cv ? cv.getContext('2d') : null;
  let W=0, H=0, DPR=1, parts=[], mouse={x:-999,y:-999}, rafP=0, running=false;
  const PCOUNT = 86;

  function sizeCanvas(){
    if(!cv) return;
    DPR = Math.min(devicePixelRatio||1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W*DPR; cv.height = H*DPR;
    cv.style.width = W+'px'; cv.style.height = H+'px';
    ctx.setTransform(DPR,0,0,DPR,0,0);
  }

  function initParts(){
    parts = [];
    for(let i=0;i<PCOUNT;i++){
      parts.push({
        x: Math.random()*W, y: Math.random()*H,
        vx:(Math.random()-.5)*.18, vy:(Math.random()-.5)*.18,
        r: Math.random()*1.5+.4, a: Math.random()*.5+.15
      });
    }
  }

  function drawParts(){
    if(!ctx) return;
    ctx.clearRect(0,0,W,H);
    const accent = isTactical() ? '95,228,255' : '168,58,23';
    for(let i=0;i<parts.length;i++){
      const p = parts[i];
      p.x += p.vx; p.y += p.vy;
      if(p.x<-20) p.x=W+20; if(p.x>W+20) p.x=-20;
      if(p.y<-20) p.y=H+20; if(p.y>H+20) p.y=-20;
      const dx = p.x-mouse.x, dy = p.y-mouse.y;
      const d2 = dx*dx+dy*dy;
      if(d2 < 26000 && d2 > 1){
        const f = (1-d2/26000)*0.6;
        p.x += dx/Math.sqrt(d2)*f; p.y += dy/Math.sqrt(d2)*f;
      }
      ctx.beginPath();
      ctx.fillStyle = 'rgba('+accent+','+(p.a*0.5)+')';
      ctx.arc(p.x,p.y,p.r,0,6.283);
      ctx.fill();
    }
    // 连线
    for(let i=0;i<parts.length;i++){
      for(let j=i+1;j<parts.length;j++){
        const a=parts[i], b=parts[j];
        const dx=a.x-b.x, dy=a.y-b.y, d=dx*dx+dy*dy;
        if(d<13000){
          ctx.strokeStyle='rgba('+accent+','+((1-d/13000)*0.10)+')';
          ctx.lineWidth=.6;
          ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke();
        }
      }
    }
    rafP = requestAnimationFrame(drawParts);
  }

  function startParts(){
    if(!ctx || running || reduce) return;
    running = true; drawParts();
  }
  function stopParts(){
    running = false; cancelAnimationFrame(rafP);
    if(ctx) ctx.clearRect(0,0,W,H);
  }

  if(cv){
    sizeCanvas(); initParts();
    addEventListener('resize', ()=>{ sizeCanvas(); initParts(); });
    addEventListener('pointermove', e=>{ mouse.x=e.clientX; mouse.y=e.clientY; }, {passive:true});
    document.addEventListener('visibilitychange', ()=>{ document.hidden ? stopParts() : startParts(); });
    if(isTactical()) startParts();
  }

  /* ═══════════ 3. 光标 ═══════════ */
  const dot = $('#cur-dot'), ring = $('#cur-ring');
  let cx=innerWidth/2, cy=innerHeight/2, rx=cx, ry=cy, curOn=false;

  if(dot && ring && fine && !reduce){
    addEventListener('pointermove', e=>{
      cx=e.clientX; cy=e.clientY;
      if(!curOn){ curOn=true; dot.style.opacity=1; ring.style.opacity=1; }
      dot.style.transform = `translate(${cx}px,${cy}px) translate(-50%,-50%)`;
      const el = e.target.closest('a,button,.rail-item,.doc-card,.chip,.gstate,.stage-frame,[data-cursor]');
      ring.classList.toggle('is-hover', !!el && !e.target.closest('.stage-frame'));
      ring.classList.toggle('is-scan', !!e.target.closest('.stage-frame'));
    }, {passive:true});
    addEventListener('pointerdown', ()=> ring.classList.add('is-down'));
    addEventListener('pointerup', ()=> ring.classList.remove('is-down'));
    addEventListener('pointerleave', ()=>{ dot.style.opacity=0; ring.style.opacity=0; curOn=false; });
    (function loop(){
      rx += (cx-rx)*0.26; ry += (cy-ry)*0.26;
      ring.style.transform = `translate(${rx}px,${ry}px) translate(-50%,-50%)`;
      requestAnimationFrame(loop);
    })();
  }

  /* ═══════════ 4. 磁吸按钮 ═══════════ */
  if(fine && !reduce){
    $$('.btn, .tbtn').forEach(el=>{
      el.addEventListener('pointermove', e=>{
        const r = el.getBoundingClientRect();
        const mx = e.clientX - r.left - r.width/2;
        const my = e.clientY - r.top - r.height/2;
        el.style.transform = `translate(${mx*0.16}px,${my*0.22}px)`;
      });
      el.addEventListener('pointerleave', ()=>{ el.style.transform=''; });
    });
  }

  /* ═══════════ 5. HUD ═══════════ */
  const hudScroll = $('#hudScroll'), hudSec = $('#hudSec'), hudSector = $('#hudSector'), hudClock = $('#hudClock');
  const sectors = [
    ['cover','00','ORBITAL DECK'],['brief','01','PREMISE'],
    ['registry','02','FLEET REGISTRY'],['systems','03','CORE SYSTEMS'],
    ['doctrine','04','FORMATION'],['chronicle','05','CHRONICLE'],
    ['gaia','06','PROJECT 05-01'],['docs','07','THE VOLUMES']
  ];
  let hudRaf = 0;
  function onScrollHUD(){
    if(hudRaf) return;
    hudRaf = requestAnimationFrame(()=>{
      hudRaf = 0;
      const h = document.documentElement;
      const total = h.scrollHeight - h.clientHeight;
      const p = total>0 ? h.scrollTop/total*100 : 0;
      if(hudScroll) hudScroll.textContent = String(Math.round(p)).padStart(3,'0');
      let cur = sectors[0];
      sectors.forEach(([id])=>{
        const el = document.getElementById(id);
        if(el && el.getBoundingClientRect().top <= innerHeight*0.42) cur = sectors.find(s=>s[0]===id) || cur;
      });
      if(hudSec) hudSec.textContent = cur[1];
      if(hudSector) hudSector.textContent = cur[2];
    });
  }
  addEventListener('scroll', onScrollHUD, {passive:true});
  onScrollHUD();
  setInterval(()=>{ if(hudClock) hudClock.textContent = new Date().toLocaleTimeString('en-GB'); }, 1000);

  /* ═══════════ 6. 标题逐字入场 ═══════════ */
  function splitNode(node, state){
    Array.from(node.childNodes).forEach(n=>{
      if(n.nodeType===3){
        const text = n.textContent;
        if(!text.trim()) return;
        const frag = document.createDocumentFragment();
        Array.from(text).forEach(ch=>{
          if(ch===' '){ frag.appendChild(document.createTextNode('\u00a0')); return; }
          const sp = document.createElement('span');
          sp.className='ch'; sp.textContent=ch;
          sp.style.setProperty('--i', state.i++);
          frag.appendChild(sp);
        });
        n.replaceWith(frag);
      }else if(n.nodeType===1 && n.tagName!=='BR'){
        splitNode(n, state);
      }
    });
  }

  function splitTitle(el){
    if(!el || el.dataset.split || reduce) return null;
    const state = {i:0};
    el.classList.add('split');
    splitNode(el, state);
    el.dataset.split = '1';
    return el;
  }

  const titleObserver = 'IntersectionObserver' in window ? new IntersectionObserver(es=>{
    es.forEach(e=>{ if(e.isIntersecting){ e.target.classList.add('in'); titleObserver.unobserve(e.target); } });
  },{threshold:.25}) : null;

  function watchTitle(el){
    if(!el) return;
    if(titleObserver) titleObserver.observe(el); else el.classList.add('in');
  }

  $$('.sec-title').forEach(el=> watchTitle(splitTitle(el)));
  $$('.sys-title h3').forEach(el=> watchTitle(splitTitle(el)));
  const coverTitle = $('.cover-title');
  if(coverTitle){
    splitTitle(coverTitle);
    addEventListener('aegis:boot', ()=> setTimeout(()=> coverTitle.classList.add('in'),120), {once:true});
    if(booted) coverTitle.classList.add('in');
    setTimeout(()=> coverTitle.classList.add('in'), 2600);
  }

  /* 段落级 stagger */
  $$('.reveal').forEach((el,i)=>{ el.style.transitionDelay = ((i%5)*45)+'ms'; });

  /* ═══════════ 7. 数字滚动 ═══════════ */
  function animateNum(el){
    const raw = el.getAttribute('data-value') || el.textContent.replace(/[^\d]/g,'');
    const val = Number(raw) || 0;
    if(!val) return;
    const dur = 1400, t0 = performance.now();
    function step(now){
      const k = Math.min(1,(now-t0)/dur);
      const e = 1-Math.pow(1-k,4);
      el.textContent = fmt(Math.round(val*e));
      if(k<1) requestAnimationFrame(step);
      else el.textContent = fmt(val);
    }
    requestAnimationFrame(step);
  }

  function prepCounters(){
    $$('[data-stat]').forEach(el=>{
      el.dataset.value = el.textContent.replace(/[^\d]/g,'');
      el.dataset.done = '0';
    });
  }
  prepCounters();

  let counterObs = null;
  function startCounters(){
    if(!('IntersectionObserver' in window)){ $$('[data-stat]').forEach(animateNum); return; }
    if(counterObs) return;
    counterObs = new IntersectionObserver(es=>{
      es.forEach(e=>{
        if(e.isIntersecting && e.target.dataset.done!=='1'){
          e.target.dataset.done='1'; animateNum(e.target); counterObs.unobserve(e.target);
        }
      });
    },{threshold:.4});
    $$('[data-stat]').forEach(el=> counterObs.observe(el));
  }
  addEventListener('aegis:boot', startCounters, {once:true});
  setTimeout(()=>{ if(booted) startCounters(); }, 300);

  /* ═══════════ 8. 图纸交互 ═══════════ */
  const stage = $('.stage-frame');
  const drawLayer = $('#shipDrawing');
  const readout = $('#stageReadout');
  let tiltX=0, tiltY=0, panX=0, panY=0, zoom=1, dragging=false, lx=0, ly=0, activePointer=null;
  let rafStage = 0, tTiltX=0, tTiltY=0;

  function applyStage(){
    if(!drawLayer) return;
    drawLayer.style.transform =
      `perspective(1100px) translate3d(${panX}px,${panY}px,0) rotateX(${tiltX}deg) rotateY(${tiltY}deg) scale(${zoom})`;
  }
  function easeStage(){
    if(rafStage) return;
    rafStage = requestAnimationFrame(function loop(){
      tiltX += (tTiltX-tiltX)*0.16;
      tiltY += (tTiltY-tiltY)*0.16;
      applyStage();
      if(Math.abs(tTiltX-tiltX)>0.02 || Math.abs(tTiltY-tiltY)>0.02) rafStage = requestAnimationFrame(loop);
      else rafStage = 0;
    });
  }

  function resetStage(){
    tTiltX=0; tTiltY=0; panX=0; panY=0; zoom=1; easeStage();
  }

  if(stage && drawLayer){
    stage.addEventListener('pointerdown', e=>{
      if(e.button!==0) return;
      if(e.target.closest('.mode')) return;
      dragging = true; activePointer = e.pointerId;
      lx = e.clientX; ly = e.clientY;
      stage.setPointerCapture(e.pointerId);
      stage.classList.add('is-dragging');
    });
    stage.addEventListener('pointermove', e=>{
      const r = stage.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const nx = (x/r.width - .5), ny = (y/r.height - .5);
      if(readout){
        const az = (142 + nx*80).toFixed(1);
        const vel = (42.8 + ny*2.4).toFixed(1);
        readout.innerHTML = `AZM <b>${az}</b> · VEL <b>${vel}</b> · ${zoom.toFixed(2)}× · HULL <b>NOMINAL</b>`;
      }
      if(!dragging){ tTiltX = -ny*7; tTiltY = nx*10; easeStage(); return; }
      const dx = e.clientX-lx, dy = e.clientY-ly;
      lx = e.clientX; ly = e.clientY;
      tTiltY = Math.max(-14,Math.min(14,tTiltY + dx*0.12));
      tTiltX = Math.max(-10,Math.min(10,tTiltX - dy*0.12));
      panX = Math.max(-40,Math.min(40,panX + dx*0.25));
      panY = Math.max(-26,Math.min(26,panY + dy*0.25));
      easeStage();
    });
    stage.addEventListener('pointerup', e=>{
      dragging = false; stage.classList.remove('is-dragging');
      if(activePointer!=null){ try{ stage.releasePointerCapture(activePointer); }catch(err){} activePointer=null; }
    });
    stage.addEventListener('pointerleave', ()=>{ if(!dragging){ tTiltX=0; tTiltY=0; easeStage(); } });
    stage.addEventListener('dblclick', resetStage);
    stage.addEventListener('wheel', e=>{
      if(!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoom = Math.max(.7, Math.min(2.6, zoom - e.deltaY*0.0016));
      easeStage();
    }, {passive:false});
  }

  function lockOn(){
    if(!stage || reduce) return;
    stage.classList.remove('is-locking');
    void stage.offsetWidth;
    stage.classList.add('is-locking');
    setTimeout(()=> stage.classList.remove('is-locking'), 620);
  }

  /* 解密终端 */
  const declass = $('#declass');
  let declassTimer = 0;
  function playDeclass(ship){
    if(!declass || reduce) return;
    const lines = [
      ['&gt; Ω-9 CLEARANCE HANDSHAKE', ''],
      ['&gt; 授权委员 · <b>三人同时解密</b>', 'dim'],
      ['&gt; DECRYPTING ['+ship.id+'] · 摘要级档案', ''],
      ['&gt; 认知危害提示 · <b>已签署</b>', 'dim'],
      ['&gt; ACCESS GRANTED', 'accent']
    ];
    declass.innerHTML = lines.map(([t,cls],i)=>`<div class="dl ${cls==='dim'?'dim':''}" style="--i:${i}">${t}</div>`).join('');
    declass.classList.add('is-on');
    clearTimeout(declassTimer);
    declassTimer = setTimeout(()=> declass.classList.remove('is-on'), 1750);
  }

  document.addEventListener('aegis:ship', e=>{
    resetStage(); lockOn();
    if(e.detail && e.detail.ship && e.detail.ship.secret) playDeclass(e.detail.ship);
    blip(720, .04, .012);
  });

  /* ═══════════ 9. 卡片倾斜与光斑 ═══════════ */
  if(fine && !reduce){
    $$('.doc-card, .index-card, .gstate, .sys-fig').forEach(card=>{
      card.addEventListener('pointermove', e=>{
        const r = card.getBoundingClientRect();
        const x = e.clientX-r.left, y = e.clientY-r.top;
        card.style.setProperty('--mx', x+'px');
        card.style.setProperty('--my', y+'px');
        if(card.classList.contains('doc-card')){
          card.style.transform = `perspective(700px) rotateX(${(.5-y/r.height)*3}deg) rotateY(${(x/r.width-.5)*4}deg)`;
        }
      });
      card.addEventListener('pointerleave', ()=>{ card.style.transform=''; });
    });
  }

  /* ═══════════ 10. 指令台 ═══════════ */
  const palette = $('#palette');
  const pInput = $('#paletteInput');
  const pList = $('#paletteList');
  let pItems = [], pFiltered = [], pIndex = 0, paletteOpen = false;

  function buildPalette(){
    const items = [];
    (window.FLEET ? window.FLEET.ships : []).forEach(s=>{
      items.push({k:'SHIP', t:`${s.alias} · ${s.name}`, s:s.id, act:()=>{ closePalette(); AEGIS.selectShip(s.id); document.getElementById('registry').scrollIntoView({behavior: reduce?'auto':'smooth'}); }});
    });
    (window.DOCS||[]).forEach((d,i)=>{
      items.push({k:'DOC', t:d.title, s:'卷 '+d.no, act:()=>{ closePalette(); AEGIS.openDoc(i); }});
    });
    [['#brief','概要'],['#registry','舰艇名录'],['#systems','工程系统'],['#doctrine','编成与阵位'],['#chronicle','陆行纪年'],['#gaia','盖亚级'],['#docs','七卷文献']].forEach(([h,t])=>{
      items.push({k:'SECTION', t:t, s:h, act:()=>{ closePalette(); document.querySelector(h).scrollIntoView({behavior: reduce?'auto':'smooth'}); }});
    });
    return items;
  }

  function renderPalette(q){
    const query = (q||'').trim().toLowerCase();
    pFiltered = pItems.filter(it=> !query || (it.t+' '+it.k+' '+it.s).toLowerCase().includes(query)).slice(0,12);
    pIndex = 0;
    pList.innerHTML = pFiltered.map((it,i)=>`
      <button class="palette-item${i===0?' is-on':''}" type="button" data-pi="${i}">
        <span class="pi-k">${it.k}</span><span class="pi-t">${it.t}</span><span class="pi-s">${it.s}</span>
      </button>`).join('') || '<div style="padding:18px;color:var(--text-3);font-size:12px">无匹配结果</div>';
  }

  function movePalette(d){
    if(!pFiltered.length) return;
    pIndex = (pIndex + d + pFiltered.length) % pFiltered.length;
    $$('.palette-item', pList).forEach((el,i)=> el.classList.toggle('is-on', i===pIndex));
    const on = $('.palette-item.is-on', pList);
    if(on) on.scrollIntoView({block:'nearest'});
  }

  function openPalette(){
    if(paletteOpen) return;
    pItems = buildPalette();
    renderPalette('');
    palette.classList.add('is-open');
    palette.setAttribute('aria-hidden','false');
    paletteOpen = true;
    setTimeout(()=> pInput.focus(), 40);
  }
  function closePalette(){
    palette.classList.remove('is-open');
    palette.setAttribute('aria-hidden','true');
    paletteOpen = false;
    pInput.value='';
  }

  if(palette){
    addEventListener('keydown', e=>{
      if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='k'){ e.preventDefault(); paletteOpen?closePalette():openPalette(); }
      if(!paletteOpen) return;
      if(e.key==='Escape'){ e.preventDefault(); closePalette(); }
      if(e.key==='ArrowDown'){ e.preventDefault(); movePalette(1); }
      if(e.key==='ArrowUp'){ e.preventDefault(); movePalette(-1); }
      if(e.key==='Enter'){
        e.preventDefault();
        const it = pFiltered[pIndex];
        if(it) it.act();
      }
    });
    pInput.addEventListener('input', ()=> renderPalette(pInput.value));
    pList.addEventListener('click', e=>{
      const b = e.target.closest('[data-pi]');
      if(!b) return;
      const it = pFiltered[Number(b.dataset.pi)];
      if(it) it.act();
    });
    palette.addEventListener('click', e=>{ if(e.target===palette) closePalette(); });
  }

  /* ═══════════ 8b. 开火演示 / 机构运转 ═══════════ */
  const NS = 'http://www.w3.org/2000/svg';
  const fireBtn = $('#fireBtn'), runBtn = $('#runBtn'), stageMsg = $('#stageMsg');
  let reloading = false, msgTimer = 0, fireToken = 0;
  let boomSfx = function(){};

  function stageMsgShow(t, warn){
    if(!stageMsg) return;
    stageMsg.textContent = t;
    stageMsg.classList.toggle('is-warn', !!warn);
    stageMsg.classList.add('is-on');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(()=> stageMsg.classList.remove('is-on'), 1600);
  }

  function duOf(svg){
    const v = parseFloat(getComputedStyle(svg).getPropertyValue('--du'));
    return isFinite(v) && v > 0 ? v : 4;
  }

  function fireDrill(){
    if(reloading) return;
    const svg = drawLayer && drawLayer.querySelector('svg.plate-svg');
    if(!svg) return;
    const turrets = [...svg.querySelectorAll('.turret')];
    if(!turrets.length){ stageMsgShow('本舰无主炮 · NO MAIN GUN', true); return; }
    reloading = true;
    const token = ++fireToken;
    if(fireBtn){ fireBtn.disabled = true; fireBtn.classList.add('is-cooling'); }
    stageMsgShow('主炮齐射 · FIRE');
    const d = duOf(svg);
    const vb = svg.viewBox.baseVal;
    const tx = vb.x + vb.width*0.985, ty = vb.y + vb.height*0.93;
    turrets.forEach((g,i)=>{
      const mx = parseFloat(g.dataset.mx), my = parseFloat(g.dataset.my);
      setTimeout(()=>{
        if(token!==fireToken) return;
        try{
          g.animate([{transform:'translate(0,0)'},{transform:`translate(${-d*1.15}px,0)`},{transform:'translate(0,0)'}],
            {duration:360, easing:'cubic-bezier(.2,.8,.3,1)'});
        }catch(e){}
        muzzleFlash(svg,mx,my,d);
        launchShell(svg,mx,my,tx,ty,d,vb);
        boomSfx();
      }, i*140);
    });
    setTimeout(()=>{
      if(token!==fireToken) return;
      reloading = false;
      if(fireBtn){
        fireBtn.classList.remove('is-cooling');
        const cur = drawLayer && drawLayer.querySelector('svg.plate-svg');
        fireBtn.disabled = !cur || !cur.querySelector('.turret');
      }
      stageMsgShow('装填完成 · READY');
    }, 1500);
  }

  function muzzleFlash(svg,x,y,d){
    const c = document.createElementNS(NS,'circle');
    c.setAttribute('cx',x); c.setAttribute('cy',y); c.setAttribute('r',d*1.3);
    c.setAttribute('class','fx-flash');
    c.style.transformBox = 'fill-box'; c.style.transformOrigin = 'center';
    svg.appendChild(c);
    c.animate([{transform:'scale(.25)',opacity:1},{transform:'scale(2.6)',opacity:0}],
      {duration:280, easing:'ease-out'}).onfinish = ()=> c.remove();
  }

  function launchShell(svg,x,y,tx,ty,d,vb){
    const c = document.createElementNS(NS,'circle');
    c.setAttribute('cx',x); c.setAttribute('cy',y); c.setAttribute('r',d*0.32);
    c.setAttribute('class','fx-shell');
    svg.appendChild(c);
    const dx = tx-x, dy = ty-y, arc = vb.height*0.46;
    const a = c.animate([
      {transform:'translate(0,0)',opacity:1,offset:0},
      {transform:`translate(${dx*0.5}px,${dy*0.5-arc}px)`,opacity:1,offset:.55},
      {transform:`translate(${dx}px,${dy}px)`,opacity:.15,offset:1}
    ], {duration:680, easing:'linear'});
    a.onfinish = ()=>{ c.remove(); impact(svg,tx,ty,d); };
  }

  function impact(svg,x,y,d){
    const ring = document.createElementNS(NS,'circle');
    ring.setAttribute('cx',x); ring.setAttribute('cy',y); ring.setAttribute('r',d*1.4);
    ring.setAttribute('class','fx-blast');
    ring.style.transformBox = 'fill-box'; ring.style.transformOrigin = 'center';
    svg.appendChild(ring);
    ring.animate([{transform:'scale(.35)',opacity:1},{transform:'scale(3.6)',opacity:0}],
      {duration:560, easing:'ease-out'}).onfinish = ()=> ring.remove();

    const smoke = document.createElementNS(NS,'circle');
    smoke.setAttribute('cx',x); smoke.setAttribute('cy',y); smoke.setAttribute('r',d*1.6);
    smoke.setAttribute('class','fx-smoke');
    smoke.style.transformBox = 'fill-box'; smoke.style.transformOrigin = 'center';
    svg.appendChild(smoke);
    smoke.animate([{transform:'translate(0,0) scale(.4)',opacity:.7},{transform:`translate(0,${-d*3}px) scale(2.1)`,opacity:0}],
      {duration:1300, easing:'ease-out'}).onfinish = ()=> smoke.remove();

    for(let i=0;i<6;i++){
      const ang = -Math.PI*0.15 - Math.random()*Math.PI*0.7;
      const dist = d*(3.2+Math.random()*3.4);
      const p = document.createElementNS(NS,'circle');
      p.setAttribute('cx',x); p.setAttribute('cy',y); p.setAttribute('r',d*0.16);
      p.setAttribute('class','fx-flash');
      svg.appendChild(p);
      p.animate([
        {transform:'translate(0,0)',opacity:1},
        {transform:`translate(${Math.cos(ang)*dist}px,${Math.sin(ang)*dist+d*1.2}px)`,opacity:0}
      ], {duration:520+Math.random()*260, easing:'cubic-bezier(.2,.7,.4,1)'}).onfinish = ()=> p.remove();
    }
  }

  if(fireBtn) fireBtn.addEventListener('click', ()=>{ if(!fireBtn.disabled) fireDrill(); });
  if(runBtn) runBtn.addEventListener('click', ()=>{
    const on = !runBtn.classList.contains('is-on');
    runBtn.classList.toggle('is-on', on);
    runBtn.setAttribute('aria-pressed', String(on));
    if(drawLayer) drawLayer.classList.toggle('is-running', on);
    stageMsgShow(on ? '机构运转 · RUN' : '机构静止 · HOLD');
  });

  /* 调试/演示：?fire=1 启动后自动来一轮齐射 */
  if(/[?&]fire=1/.test(location.search)){
    let fired = false;
    const go = ()=>{
      if(fired) return; fired = true;
      setTimeout(()=>{ try{ fireDrill(); }catch(e){} }, 420);
    };
    if(document.documentElement.classList.contains('static')) setTimeout(go, 260);
    else addEventListener('aegis:boot', go, {once:true});
  }

  window.AEGIS_FX = { fire: fireDrill, onStage: ()=>{ if(fireBtn) fireBtn.classList.remove('is-cooling'); } };

  /* ═══════════ 11. 音效 ═══════════ */
  let actx = null, master = null, audioOn = false, drone = null;
  const audioBtn = $('#audioBtn');

  function ensureAudio(){
    if(actx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return;
    actx = new AC();
    master = actx.createGain();
    master.gain.value = 0.5;
    master.connect(actx.destination);
  }

  function startDrone(){
    if(!actx || drone) return;
    const g = actx.createGain(); g.gain.value = 0.0001;
    g.connect(master);
    const o1 = actx.createOscillator(); o1.type='sine'; o1.frequency.value=55;
    const o2 = actx.createOscillator(); o2.type='sine'; o2.frequency.value=55.35;
    const lp = actx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=220;
    o1.connect(lp); o2.connect(lp); lp.connect(g);
    o1.start(); o2.start();
    g.gain.exponentialRampToValueAtTime(0.035, actx.currentTime+3);
    // 噪声风
    const buf = actx.createBuffer(1, actx.sampleRate*2, actx.sampleRate);
    const data = buf.getChannelData(0);
    for(let i=0;i<data.length;i++) data[i] = (Math.random()*2-1)*0.4;
    const src = actx.createBufferSource(); src.buffer=buf; src.loop=true;
    const bp = actx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=420; bp.Q.value=.6;
    const ng = actx.createGain(); ng.gain.value=0.012;
    src.connect(bp); bp.connect(ng); ng.connect(master); src.start();
    drone = {g,o1,o2,src};
  }

  function blip(freq, dur, vol){
    if(!audioOn || !actx) return;
    const t = actx.currentTime;
    const o = actx.createOscillator(); o.type='square'; o.frequency.value=freq||880;
    const g = actx.createGain(); g.gain.value = vol||0.02;
    o.connect(g); g.connect(master);
    o.frequency.exponentialRampToValueAtTime(Math.max(120,(freq||880)*0.5), t+(dur||0.06));
    g.gain.exponentialRampToValueAtTime(0.0001, t+(dur||0.06));
    o.start(t); o.stop(t+(dur||0.06)+0.02);
  }
  window.__aegisBlip = blip;

  /* 炮击：低频轰鸣 + 噪声爆裂 */
  function boom(){
    if(!audioOn || !actx) return;
    const t = actx.currentTime;
    const o = actx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(132, t);
    o.frequency.exponentialRampToValueAtTime(36, t + 0.5);
    const g = actx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.26, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.66);

    const buf = actx.createBuffer(1, Math.floor(actx.sampleRate * 0.34), actx.sampleRate);
    const data = buf.getChannelData(0);
    for(let i = 0; i < data.length; i++){
      const k = 1 - i / data.length;
      data[i] = (Math.random() * 2 - 1) * k * k;
    }
    const src = actx.createBufferSource(); src.buffer = buf;
    const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 820; bp.Q.value = .7;
    const ng = actx.createGain(); ng.gain.value = 0.22;
    src.connect(bp); bp.connect(ng); ng.connect(master); src.start(t);
  }
  boomSfx = boom;

  if(audioBtn){
    audioBtn.addEventListener('click', ()=>{
      audioOn = !audioOn;
      audioBtn.classList.toggle('is-on', audioOn);
      audioBtn.setAttribute('aria-pressed', audioOn?'true':'false');
      if(audioOn){
        ensureAudio();
        if(actx){ actx.resume(); startDrone(); blip(660,.12,.03); }
        if(drone){ try{ drone.g.gain.cancelScheduledValues(actx.currentTime); drone.g.gain.setTargetAtTime(0.035, actx.currentTime, .3); }catch(e){} }
      }else{
        if(drone){ try{ drone.g.gain.cancelScheduledValues(actx.currentTime); drone.g.gain.setTargetAtTime(0.0001, actx.currentTime, .2);}catch(e){} }
      }
    });
  }

  /* hover 音效 */
  if(fine){
    let lastBlip = 0;
    document.addEventListener('pointerover', e=>{
      if(!audioOn) return;
      const el = e.target.closest('button,a,.rail-item,.doc-card,.chip');
      if(!el) return;
      const now = performance.now();
      if(now-lastBlip < 70) return;
      lastBlip = now;
      blip(1180, .035, .008);
    }, {passive:true});
  }

  /* ═══════════ 12. 主题切换联动 ═══════════ */
  document.addEventListener('aegis:theme', e=>{
    const t = e.detail.theme;
    if(t==='tactical'){ startParts(); } else { stopParts(); }
  });

  /* ═══════════ 13. 时间轴点亮 ═══════════ */
  if('IntersectionObserver' in window){
    const tlObs = new IntersectionObserver(es=>{
      es.forEach(e=>{ if(e.isIntersecting){ e.target.classList.add('is-in'); tlObs.unobserve(e.target); } });
    },{threshold:.35});
    $$('.tl-row').forEach(r=> tlObs.observe(r));
  }

  /* ═══════════ 14. 键盘：Esc 复位 / F 开火 / R 运转 ═══════════ */
  addEventListener('keydown', e=>{
    if(e.key==='Escape' && !paletteOpen) resetStage();
    if(paletteOpen) return;
    const rd = document.getElementById('reader');
    if(rd && rd.classList.contains('is-open')) return;
    const cm = document.getElementById('compareModal');
    if(cm && cm.classList.contains('is-open')) return;
    const tag = (e.target && e.target.tagName || '').toLowerCase();
    if(tag==='input' || tag==='textarea' || tag==='select') return;
    const k = (e.key || '').toLowerCase();
    if(k==='f' && fireBtn && !fireBtn.disabled) fireDrill();
    if(k==='r' && runBtn) runBtn.click();
  });

  /* ═══════════ 15. 深链解密 ═══════════ */
  addEventListener('aegis:boot', ()=>{
    let id = new URLSearchParams(location.search).get('ship');
    if(!id){ const m = location.hash.match(/#\/ship\/([\w-]+)/); if(m) id = m[1]; }
    if(!id) return;
    const s = (window.FLEET.ships||[]).find(x=>x.id===id);
    if(s && s.secret) setTimeout(()=> playDeclass(s), 260);
  }, {once:true});

  /* 调试：?palette=1 直接展开指令台 */
  if(/[?&]palette=1/.test(location.search)){
    setTimeout(()=>{ try{ openPalette(); }catch(e){} }, 2200);
  }

  /* ═══════════ 16. 初次提示 ═══════════ */
  addEventListener('aegis:boot', ()=>{
    document.body.classList.add('booted');
    const cover = coverTitle;
    if(cover) cover.classList.add('in');
  }, {once:true});

})();



