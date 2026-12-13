/* =========================================================
   盖亚级 GX-01 · 三维线框观察器
   纯 Canvas 2D 三维投影：拖动旋转 / 滚轮缩放 / 双击复位
   四态形变：陆行 land / 浮航 sea / 展开 deploy / 升空 star
   ========================================================= */
(function(){
  const canvas = document.getElementById('gaia3d');
  if(!canvas) return;
  const ctx = canvas.getContext('2d');
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  let W = 0, H = 0, DPR = 1;
  let yaw = -0.72, pitch = -0.32, zoom = 1;
  let dragging = false, lastX = 0, lastY = 0, autoDelay = 0;
  let visible = true, lastT = 0, seeded = false;

  const p = { track: 1, float: 0, spread: 0, ring: 0, star: 0 };
  const TGT = {
    land:   { track: 1, float: 0, spread: 0, ring: 0, star: 0 },
    sea:    { track: 0, float: 1, spread: 0, ring: 0, star: 0 },
    deploy: { track: 1, float: 0, spread: 1, ring: 1, star: 0 },
    star:   { track: 0, float: 0, spread: 0, ring: 0, star: 1 }
  };
  let stateId = 'land';

  /* ---------- 尺寸 ---------- */
  function resize(){
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if(!seeded){ seeded = true; }
  }
  if('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
  addEventListener('resize', resize);
  resize();

  /* ---------- 投影 ---------- */
  let scale = 1;
  const PIVOT = 2.05, SCREEN_Y = 0.52, YX = 1.35;
  function proj(x, y, z){
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const x1 = x * cy - z * sy;
    const z1 = x * sy + z * cy;
    const yv = y * YX;
    const y1 = (yv - PIVOT) * cp - z1 * sp;
    const z2 = (yv - PIVOT) * sp + z1 * cp;
    const f = 1 / (1 + z2 * 0.035);
    if(f <= 0.12) return null;
    return [W * 0.5 + x1 * scale * f, H * SCREEN_Y - y1 * scale * f, z2];
  }

  /* ---------- 线段收集 ---------- */
  function Collector(){
    this.hull = []; this.detail = []; this.accent = []; this.track = []; this.ring = []; this.star = [];
  }
  const S = new Collector();
  function push(kind, a, b){ S[kind].push([a[0],a[1],a[2],b[0],b[1],b[2]]); }
  function seg(a, b, kind){ push(kind || 'detail', a, b); }
  function box(x0, x1, y0, y1, z0, z1, kind){
    const c = [
      [x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],
      [x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]
    ];
    const e = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
    for(let i=0;i<e.length;i++) seg(c[e[i][0]], c[e[i][1]], kind||'detail');
  }
  function circleXZ(cx, cz, y, r, n, kind){
    let prev = null, first = null;
    for(let i=0;i<=n;i++){
      const a = i/n*Math.PI*2;
      const q = [cx+Math.cos(a)*r, y, cz+Math.sin(a)*r];
      if(prev) seg(prev, q, kind); else first = q;
      prev = q;
    }
    if(first && prev) seg(prev, first, kind);
  }
  function dome(cx, cy, cz, r, kind){
    const lat = [0.22, 0.48, 0.76];
    lat.forEach(k=>{
      const rr = r * Math.cos(k*Math.PI/2), yy = cy + r*Math.sin(k*Math.PI/2);
      circleXZ(cx, cz, yy, rr, 14, kind);
    });
    for(let i=0;i<6;i++){
      const a = i/6*Math.PI*2;
      let prev = null;
      for(let j=0;j<=7;j++){
        const t = j/7*Math.PI/2;
        const q = [cx+Math.cos(a)*Math.cos(t)*r, cy+Math.sin(t)*r, cz+Math.sin(a)*Math.cos(t)*r];
        if(prev) seg(prev, q, kind);
        prev = q;
      }
    }
  }
  function ringYZ(x, r, tilt, kind){
    let prev = null, first = null;
    for(let i=0;i<=40;i++){
      const a = i/40*Math.PI*2;
      const yy = Math.cos(a)*r, zz = Math.sin(a)*r;
      const q = [x, 1.25 + yy*Math.cos(tilt) - zz*Math.sin(tilt), yy*Math.sin(tilt) + zz*Math.cos(tilt)];
      if(prev) seg(prev, q, kind); else first = q;
      prev = q;
    }
    if(first) seg(prev, first, kind);
  }

  /* ---------- 建模 ---------- */
  const STERN = -6.2, SH = 5.0, TIP = 7.0, DECK = 1.55, KEEL = 0.52, BW = 0.95;

  function build(){
    S.hull.length = 0; S.detail.length = 0; S.accent.length = 0;
    S.track.length = 0; S.ring.length = 0; S.star.length = 0;

    /* 舰体：尾面 + 舷侧 + 舰艏收尖 */
    const st = [STERN, KEEL, -BW], st2 = [STERN, KEEL, BW], st3 = [STERN, DECK, BW], st4 = [STERN, DECK, -BW];
    const sh = [SH, KEEL, -BW], sh2 = [SH, KEEL, BW], sh3 = [SH, DECK, BW], sh4 = [SH, DECK, -BW];
    const tip = [TIP, (KEEL+DECK)/2, 0];
    seg(st, st2, 'hull'); seg(st2, st3, 'hull'); seg(st3, st4, 'hull'); seg(st4, st, 'hull');
    seg(st, sh, 'hull'); seg(st2, sh2, 'hull'); seg(st3, sh3, 'hull'); seg(st4, sh4, 'hull');
    seg(sh, sh2, 'hull'); seg(sh2, sh3, 'hull'); seg(sh3, sh4, 'hull'); seg(sh4, sh, 'hull');
    seg(sh3, tip, 'hull'); seg(sh, tip, 'hull'); seg(sh4, tip, 'hull'); seg(sh2, tip, 'hull');

    /* 甲板中线与舷窗 */
    seg([STERN, DECK, 0], [SH, DECK, 0], 'accent');
    for(let x=STERN+0.7; x<SH-0.4; x+=0.62){
      seg([x, 1.02, -BW], [x+0.26, 1.02, -BW], 'detail');
      seg([x, 1.02, BW], [x+0.26, 1.02, BW], 'detail');
    }
    /* 舷侧肋骨 */
    for(let x=STERN+0.55; x<SH; x+=0.86){
      seg([x, KEEL, -BW], [x, DECK, -BW], 'detail');
      seg([x, KEEL, BW], [x, DECK, BW], 'detail');
    }
    /* 龙骨与甲板边线 */
    seg([STERN, KEEL, 0], [SH+0.8, (KEEL+DECK)/2*0.4, 0], 'detail');

    /* 履带（陆行/展开） */
    if(p.track > 0.02){
      const k = p.track;
      const zA = -1.02, zB = -0.58, zC = 0.58, zD = 1.02;
      box(STERN+0.4, SH+0.2, 0.06, 0.5, zA, zB, 'track');
      box(STERN+0.4, SH+0.2, 0.06, 0.5, zC, zD, 'track');
      const wheelN = 9;
      for(let i=0;i<wheelN;i++){
        const x = STERN + 1.0 + i*(SH - STERN - 1.4)/(wheelN-1);
        circleXZ(x, -0.8, 0.28, 0.16, 8, 'track');
        circleXZ(x, 0.8, 0.28, 0.16, 8, 'track');
      }
      // 履带纹
      for(let x=STERN+1.0; x<SH; x+=0.9){
        seg([x, 0.06, -0.8], [x+0.42, 0.06, -0.8], 'track');
        seg([x, 0.06, 0.8], [x+0.42, 0.06, 0.8], 'track');
      }
      if(k < 1){ S.track.len = S.track.len; }
    }

    /* 浮岛（浮航） */
    if(p.float > 0.02){
      const z = 1.05 + p.float*0.55;
      box(STERN+0.2, SH+0.6, 0.10, 0.46, -z-0.42, -z, 'ring');
      box(STERN+0.2, SH+0.6, 0.10, 0.46, z, z+0.42, 'ring');
      for(let i=0;i<4;i++){
        const y = 0.02 - i*0.055;
        for(let j=0;j<3;j++){
          const zz = -2.4 + j*2.4;
          let prev = null;
          for(let x=STERN; x<=TIP+0.8; x+=0.9){
            const q = [x, y, zz + Math.sin(x*0.9 + i)*0.16];
            if(prev) seg(prev, q, 'detail');
            prev = q;
          }
        }
      }
    }

    /* 城区块（展开时向外摊开） */
    const nB = 12;
    for(let i=0;i<nB;i++){
      const x = -4.6 + i*0.78;
      const h = (0.16 + (Math.sin(i*1.7)*0.5 + 0.5)*0.34) * (1 + p.spread*0.5);
      const zc = (i%2 ? 0.26 : -0.26) * (1 + p.spread*3.2);
      const zz = 0.40 * (1 + p.spread*0.7);
      const y0 = DECK + p.spread*0.18;
      box(x-0.24, x+0.24, y0, y0+h, zc-zz, zc+zz, (i%5===2) ? 'accent' : 'detail');
      if(p.spread > 0.05){
        seg([x, DECK, 0], [x, y0, zc], 'accent');
      }
    }

    /* 生态穹顶 */
    const domes = [[-1.8,0.40],[-0.35,0.52],[1.15,0.44],[2.55,0.36]];
    domes.forEach(([x,r])=> dome(x, DECK, 0, r*(1+p.spread*0.9), 'accent'));

    /* 城区塔与烟囱 */
    box(0.30, 0.72, DECK, DECK+1.35, -0.18, 0.18, 'hull');
    box(0.34, 0.68, DECK+1.35, DECK+1.9, -0.10, 0.10, 'accent');
    box(-4.35, -3.95, DECK, DECK+0.55, -0.22, 0.22, 'detail');
    box(-3.75, -3.40, DECK, DECK+0.42, -0.20, 0.20, 'detail');
    // 舰岛
    box(-5.55, -4.85, DECK, DECK+0.75, -0.34, 0.34, 'hull');
    seg([0.30, DECK+1.9, 0], [0.30, DECK+2.5, 0], 'accent');
    seg([0.30, DECK+2.5, 0], [0.52, DECK+2.62, 0], 'accent');

    /* 升空环 */
    if(p.star > 0.02){
      ringYZ(-2.0, 2.25, 0.22, 'star');
      ringYZ(0.6, 2.55, -0.16, 'star');
      ringYZ(3.0, 2.15, 0.30, 'star');
      circleXZ(0, 0, 0.02, 4.2, 44, 'star');
      circleXZ(0, 0, 0.02, 2.8, 36, 'star');
      for(let i=0;i<5;i++){
        const x = -3.5 + i*1.8;
        seg([x, 0.02, 0], [x, 0.02, 3.2], 'star');
        seg([x, 0.02, 0], [x, 0.02, -3.2], 'star');
      }
      // 星点
      for(let i=0;i<70;i++){
        const rx = Math.sin(i*12.9898)*43758.5453; const a = rx - Math.floor(rx);
        const ry = Math.sin(i*78.233)*12345.6789; const b = ry - Math.floor(ry);
        const rz = Math.sin(i*31.77)*9876.54321; const c = rz - Math.floor(rz);
        const s = [(-9 + a*18), (-0.5 + b*7), (-8 + c*16)];
        seg(s, [s[0]+0.06, s[1]+0.06, s[2]], 'star');
      }
    }

    /* 展开态地面环 */
    if(p.ring > 0.02){
      circleXZ(0, 0, 0.02, 5.6, 48, 'ring');
      circleXZ(0, 0, 0.02, 3.2, 36, 'ring');
      for(let i=0;i<12;i++){
        const a = i/12*Math.PI*2;
        seg([Math.cos(a)*3.2, 0.02, Math.sin(a)*3.2], [Math.cos(a)*5.6, 0.02, Math.sin(a)*5.6], 'ring');
      }
    }
  }

  /* ---------- 绘制 ---------- */
  function strokeList(list, color, width, glow){
    if(!list.length) return;
    ctx.beginPath();
    for(let i=0;i<list.length;i++){
      const s = list[i];
      const a = proj(s[0], s[1], s[2]), b = proj(s[3], s[4], s[5]);
      if(!a || !b) continue;
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.shadowBlur = glow || 0;
    ctx.shadowColor = glow ? color : 'transparent';
    ctx.stroke();
  }

  function draw(t){
    if(!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    scale = Math.min(W / 14.5, H / 7.4) * zoom;

    /* 地面网格 */
    const gridA = 'rgba(95,228,255,.09)', gridB = 'rgba(95,228,255,.16)';
    ctx.beginPath();
    for(let x=-10; x<=10; x+=2){
      const a = proj(x, 0, -7), b = proj(x, 0, 7);
      if(a && b){ ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); }
    }
    for(let z=-6; z<=6; z+=2){
      const a = proj(-10, 0, z), b = proj(10, 0, z);
      if(a && b){ ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); }
    }
    ctx.strokeStyle = gridA; ctx.lineWidth = 1; ctx.shadowBlur = 0; ctx.stroke();
    // 中轴
    ctx.beginPath();
    const c1 = proj(-10,0,0), c2 = proj(10,0,0);
    if(c1&&c2){ ctx.moveTo(c1[0],c1[1]); ctx.lineTo(c2[0],c2[1]); }
    ctx.strokeStyle = gridB; ctx.stroke();

    /* 阴影/发光层 */
    strokeList(S.track, 'rgba(95,228,255,.30)', 1, 0);
    strokeList(S.detail, 'rgba(112,206,245,.45)', 1, 0);
    strokeList(S.ring, `rgba(255,178,87,${0.35 + p.ring*0.3})`, 1.1, 6);
    strokeList(S.accent, 'rgba(120,240,255,.92)', 1.15, 10);
    strokeList(S.hull, 'rgba(180,244,255,.95)', 1.35, 12);
    strokeList(S.star, 'rgba(210,248,255,.65)', 1, 4);

    /* 扫描圈 */
    const sr = 6.0, rot = reduce ? 0 : (t*0.00035);
    ctx.beginPath();
    for(let i=0;i<=54;i++){
      const a = i/54*Math.PI*2;
      const q = proj(Math.cos(a)*sr, 0.02, Math.sin(a)*sr);
      if(!q) continue;
      if(i===0) ctx.moveTo(q[0],q[1]); else ctx.lineTo(q[0],q[1]);
    }
    ctx.strokeStyle = 'rgba(95,228,255,.12)'; ctx.lineWidth = 1; ctx.shadowBlur = 0; ctx.stroke();
    const sa = rot % (Math.PI*2);
    const q1 = proj(0,0.02,0), q2 = proj(Math.cos(sa)*sr, 0.02, Math.sin(sa)*sr);
    if(q1 && q2){
      ctx.beginPath(); ctx.moveTo(q1[0],q1[1]); ctx.lineTo(q2[0],q2[1]);
      ctx.strokeStyle = 'rgba(95,228,255,.22)'; ctx.stroke();
    }
  }

  /* ---------- 循环 ---------- */
  function ease(){
    const t = TGT[stateId] || TGT.land;
    for(const k in p) p[k] += ((t[k]||0) - p[k]) * 0.085;
  }

  function loop(t){
    requestAnimationFrame(loop);
    if(!visible) return;
    const dt = Math.min(64, t - (lastT || t)); lastT = t;
    if(!dragging && !reduce && t > autoDelay){ yaw += dt * 0.00016; }
    ease();
    const key = stateId + '|' + p.track.toFixed(3) + '|' + p.float.toFixed(3) + '|' +
      p.spread.toFixed(3) + '|' + p.ring.toFixed(3) + '|' + p.star.toFixed(3);
    if(key !== lastKey){ lastKey = key; build(); }
    draw(t);
  }
  let lastKey = '';
  requestAnimationFrame(loop);

  /* ---------- 交互 ---------- */
  canvas.addEventListener('pointerdown', e=>{
    dragging = true; lastX = e.clientX; lastY = e.clientY;
    canvas.classList.add('is-drag');
    try{ canvas.setPointerCapture(e.pointerId); }catch(err){}
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', e=>{
    if(!dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    yaw += dx * 0.009;
    pitch = Math.max(-0.75, Math.min(0.42, pitch + dy * 0.006));
  });
  function endDrag(){
    dragging = false; canvas.classList.remove('is-drag');
    autoDelay = performance.now() + 2600;
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('pointerleave', ()=>{ if(dragging) endDrag(); });
  canvas.addEventListener('wheel', e=>{
    e.preventDefault();
    zoom = Math.max(0.65, Math.min(1.9, zoom - e.deltaY * 0.0012));
  }, {passive:false});
  canvas.addEventListener('dblclick', ()=>{
    yaw = -0.72; pitch = -0.32; zoom = 1; autoDelay = performance.now() + 1800;
  });

  if('IntersectionObserver' in window){
    const io = new IntersectionObserver(es=>{ es.forEach(x=>{ visible = x.isIntersecting; }); }, {threshold:.05});
    io.observe(canvas);
  }

  /* ---------- 对外 ---------- */
  function setState(id){
    if(TGT[id]) stateId = id;
    build(); draw(performance.now());
  }
  window.GAIA3D = { setState: setState, state: ()=> stateId };
  setState(window.__gaiaState || 'land');

  document.addEventListener('aegis:gaia', e=>{
    if(e && e.detail && e.detail.state) stateId = TGT[e.detail.state] ? e.detail.state : stateId;
  });

  /* 首帧立即绘一次，避免等待可视为空的画布 */
  resize(); build(); draw(0);
})();
