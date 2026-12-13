/* ═══════════════════════════════════════════════════════════════════
   AEGIS DRAFT — 参数化工程制图引擎
   以米为用户单位生成 SVG；线宽由 CSS 固定，不随缩放变化。
   ═══════════════════════════════════════════════════════════════════ */
window.DRAFT = (function(){
  'use strict';

  const f = n => Math.round(n*100)/100;
  const fmt = n => Number(n).toLocaleString('en-US');

  /* ─────────── 基本图元 ─────────── */
  const ln = (x1,y1,x2,y2,c='s-line',op) =>
    `<line class="${c}" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}"${op?` opacity="${op}"`:''}/>`;
  const rc = (x,y,w,h,c='s-line') =>
    `<rect class="${c}" x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}"/>`;
  const ci = (cx,cy,r,c='s-line') =>
    `<circle class="${c}" cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}"/>`;
  const pa = (d,c='s-line') => `<path class="${c}" d="${d}"/>`;
  const tx = (x,y,t,size,c='s-text',anchor='start') =>
    `<text class="${c}" x="${f(x)}" y="${f(y)}" font-size="${f(size)}" text-anchor="${anchor}">${t}</text>`;

  /* ─────────── 几何 ─────────── */
  function geo(s){
    const H = s.H;
    const city = ['LSS-01','LSA-15','LSW-16','LSN-17','GX-01'].indexOf(s.id)>=0;
    const trackH = s.hover ? H*0.13 : H*(city?0.17:0.22);
    const gy = H;
    const trackTop = H - trackH;
    const hullH = H*(city?0.29:0.40);
    const hullBot = trackTop;
    const hullTop = trackTop - hullH;
    return {gy, trackH, trackTop, hullH, hullBot, hullTop, city};
  }

  /* ─────────── 图纸构件 ─────────── */
  function hull(s,g,o){
    o = o || {};
    const L=s.L, yT=g.hullTop, yB=g.hullBot, hh=g.hullH;
    const bowL = o.bow!=null ? o.bow : L*0.075;
    const sternW = o.stern!=null ? o.stern : L*0.02;
    const tip = yT + hh*(o.tip!=null?o.tip:0.66);
    const sternTop = L-sternW;
    const sternBot = L-sternW*0.35;
    const bowBot = L*0.012;
    const d = `M0,${f(tip)} L${f(bowL)},${f(yT)} L${f(sternTop)},${f(yT)} L${f(sternTop)},${f(yB)} L${f(sternBot)},${f(yB)} L${f(bowBot)},${f(yB)} Z`;
    let out = pa(d,'s-body');
    if(o.detail!==false){
      // 甲板缘阴影 / 水平分缝
      out += ln(bowL*0.92, yT+hh*0.07, sternTop, yT+hh*0.07, 's-hair');
      out += ln(L*0.018, yT+hh*0.40, sternBot*0.995, yT+hh*0.40, 's-hair');
      out += ln(L*0.018, yT+hh*0.74, sternBot*0.995, yT+hh*0.74, 's-hair');
      // 竖向肋骨
      const n = Math.max(7, Math.min(44, Math.round(L/32)));
      for(let i=1;i<n;i++){
        const x = L*(0.03 + 0.94*i/n);
        if(x>sternTop) break;
        out += ln(x, yT+hh*0.13, x, yB-hh*0.09, 's-hair');
      }
      // 舷窗
      const pn = Math.max(6, Math.min(30, Math.round(L/55)));
      for(let i=0;i<pn;i++){
        const x = L*(0.09 + 0.82*i/(pn-1));
        out += ci(x, yT+hh*0.26, Math.max(hh*0.028, 0.6), 's-hair');
      }
    }
    return out;
  }

  function deckLine(x0,x1,y){ return ln(x0,y,x1,y,'s-line'); }

  function plating(x0,x1,y,step,h){
    let s='';
    for(let x=x0;x<=x1;x+=step) s+=ln(x,y,x,y-h,'s-hair');
    return s;
  }

  function rail(x0,x1,y,step){
    let s=ln(x0,y,x1,y,'s-hair');
    for(let x=x0;x<=x1;x+=step) s+=ln(x,y,x,y-step*0.34,'s-hair');
    return s;
  }

  function windows(x0,x1,y,n,w){
    let s='';
    const gap=(x1-x0)/n;
    for(let i=0;i<n;i++) s+=rc(x0+i*gap,y,w,w*0.5,'s-hair');
    return s;
  }

  function block(x,baseY,w,h,tiers){
    tiers = tiers||1;
    let s='';
    for(let i=0;i<tiers;i++){
      const tw=w*(1-i*0.18), th=h/tiers, tx0=x+(w-tw)/2;
      s+=rc(tx0,baseY-h+th*i,tw,th,'s-line');
    }
    return s;
  }

  function trackBand(x0,x1,top,bot,n,opts){
    const h=bot-top, r=h*0.22;
    let s='';
    s+=ln(x0,top,x1,top,'s-line');
    s+=ln(x0,bot,x1,bot,'s-line');
    s+=ln(x0,bot-h*0.055,x1,bot-h*0.055,'s-hair');
    s+=pa(`M${f(x0)},${f(top)} A${f(h/2)},${f(h/2)} 0 0 0 ${f(x0)},${f(bot)}`,'s-line');
    s+=pa(`M${f(x1)},${f(top)} A${f(h/2)},${f(h/2)} 0 0 1 ${f(x1)},${f(bot)}`,'s-line');
    const pad=h*0.55;
    const step=(x1-x0-pad*2)/(n-1);
    for(let i=0;i<n;i++){
      const cx=x0+pad+i*step, cy=top+h*0.56;
      s+=`<g class="wheel">`;
      s+=ci(cx,cy,r,'s-detail');
      s+=ci(cx,cy,r*0.30,'s-hair');
      s+=ln(cx-r*0.80,cy,cx+r*0.80,cy,'s-hair');
      s+=ln(cx,cy-r*0.80,cx,cy+r*0.80,'s-hair');
      s+=`</g>`;
    }
    for(let i=0;i<5;i++){
      s+=`<circle class="dust" style="--i:${i}" cx="${f(x1-h*0.16-i*step*0.55)}" cy="${f(bot+h*0.16)}" r="${f(h*0.055)}"/>`;
    }
    const rs=h*0.075;
    for(let i=1;i<n;i++){
      const cx=x0+pad+(i-0.5)*step;
      s+=ci(cx,top+h*0.18,rs,'s-hair');
    }
    s+=`<line class="tread" x1="${f(x0+h*0.45)}" y1="${f(bot-h*0.004)}" x2="${f(x1-h*0.45)}" y2="${f(bot-h*0.004)}"/>`;
    if(opts&&opts.suspension){
      for(let i=0;i<n;i++){
        const cx=x0+pad+i*step, cy=top+h*0.56;
        s+=ln(cx,top,cx,cy-r*0.8,'s-hair');
        s+=rc(cx-h*0.07,top-1,h*0.14,h*0.035,'s-hair');
      }
    }
    return s;
  }

  function skirt(x0,x1,top,bot){
    const h=bot-top;
    let s='';
    s+=pa(`M${f(x0)},${f(top)} L${f(x1)},${f(top)} L${f(x1-h*0.6)},${f(bot)} L${f(x0+h*0.6)},${f(bot)} Z`,'s-body');
    for(let x=x0+h;x<x1-h*0.7;x+=h*0.9) s+=ln(x,top+h*0.2,x+h*0.25,bot-h*0.2,'s-hair');
    s+=ln(x0,top,x1,top,'s-hair');
    return s;
  }

  function turret(cx,baseY,r,len,angDeg,barrels){
    barrels=barrels||1;
    const a=angDeg*Math.PI/180, y=baseY-r*0.85;
    let mx=cx+r*0.5, my=y+r*0.30;
    let inner=`<path class="s-body" d="M${f(cx-r)},${f(baseY)} L${f(cx-r*0.80)},${f(y)} L${f(cx+r*0.62)},${f(y)} L${f(cx+r)},${f(baseY)} Z"/>`;
    inner+=ln(cx-r*0.55,y+r*0.28,cx+r*0.5,y+r*0.28,'s-hair');
    for(let i=0;i<barrels;i++){
      const off=(i-(barrels-1)/2)*r*0.36;
      const bx=cx+r*0.5, by=y+r*0.30;
      const ex=bx+off+Math.cos(a)*len, ey=by-Math.sin(a)*len;
      inner+=ln(bx+off,by,ex,ey,'s-line');
      inner+=ci(ex,ey,r*0.07,'s-hair');
      mx=ex; my=ey;
    }
    return `<g class="turret" data-mx="${f(mx)}" data-my="${f(my)}">${inner}</g>`;
  }

  function aaTurret(cx,baseY,r){
    const y=baseY-r*0.2;
    return ci(cx,y,r,'s-detail')+ln(cx,y,cx+r*1.15,y-r*0.7,'s-detail')+ln(cx,y,cx-r*0.9,y-r*0.8,'s-hair');
  }

  function vls(x,baseY,cols,rows,cell){
    let s='';
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++)
      s+=rc(x+i*cell,baseY-(j+1)*cell*0.72,cell*0.72,cell*0.5,'s-hair');
    s+=rc(x-cell*0.2,baseY-(rows)*cell*0.72-cell*0.2,cols*cell+cell*0.1,rows*cell*0.72+cell*0.2,'s-detail');
    return s;
  }

  function dome(cx,baseY,r,cls){
    cls=cls||'s-line';
    let s=`<g class="dome-g">`;
    s+=pa(`M${f(cx-r)},${f(baseY)} A${f(r)},${f(r*0.92)} 0 0 1 ${f(cx+r)},${f(baseY)}`,cls);
    s+=ln(cx-r,baseY,cx+r,baseY,cls);
    for(let i=1;i<4;i++){
      const x=cx-r+i*r*0.5;
      const dy=Math.sqrt(Math.max(0,r*r-(x-cx)*(x-cx)))*0.92;
      s+=ln(x,baseY,x,baseY-dy,'s-hair');
    }
    s+=`<path class="dome-arc" d="M${f(cx-r*0.72)},${f(baseY)} A${f(r*0.72)},${f(r*0.66)} 0 0 1 ${f(cx+r*0.72)},${f(baseY)}"/>`;
    return s+`</g>`;
  }

  function crane(x,baseY,h,reach){
    let s=`<g class="crane" style="--reach:${f(reach)}px">`;
    s+=ln(x,baseY,x,baseY-h,'s-detail');
    s+=ln(x,baseY-h,x+reach,baseY-h,'s-detail');
    s+=ln(x,baseY-h,x+reach*0.55,baseY-h*0.72,'s-hair');
    for(let i=1;i<5;i++){
      const t=i/5;
      s+=ln(x+t*(x+reach-x)*0.55,baseY-h,x+t*reach,baseY-h,'s-hair');
    }
    s+=ln(x+reach,baseY-h,x+reach,baseY-h*0.45,'s-hair');
    s+=rc(x-reach*0.05,baseY-h*0.45,reach*0.1,reach*0.04,'s-hair');
    s+=`<g class="trolley"><rect class="s-hair" x="${f(x+reach*0.58)}" y="${f(baseY-h-h*0.035)}" width="${f(reach*0.10)}" height="${f(h*0.035)}" fill="none"/>`+
       `<line class="s-hair" x1="${f(x+reach*0.63)}" y1="${f(baseY-h)}" x2="${f(x+reach*0.63)}" y2="${f(baseY-h*0.42)}"/>`+
       `<rect class="s-accent-f" x="${f(x+reach*0.615)}" y="${f(baseY-h*0.42)}" width="${f(reach*0.03)}" height="${f(h*0.03)}"/></g>`;
    return s+`</g>`;
  }

  function mast(x,baseY,h,w){
    w=w||h*0.05;
    let s=`<g class="mast">`;
    s+=pa(`M${f(x-w)},${f(baseY)} L${f(x-w*0.35)},${f(baseY-h)} L${f(x+w*0.35)},${f(baseY-h)} L${f(x+w)},${f(baseY)} Z`,'s-detail');
    for(let i=1;i<4;i++){
      const y=baseY-h*i/4;
      s+=ln(x-w*(1-i*0.17),y,x+w*(1-i*0.17),y,'s-hair');
    }
    s+=ln(x,baseY-h,x,baseY-h*1.12,'s-hair');
    s+=`<circle class="beacon" cx="${f(x)}" cy="${f(baseY-h*1.16)}" r="${f(Math.max(w*0.5,baseY*0.004))}"/>`;
    return s+`</g>`;
  }

  function funnel(x,baseY,w,h){
    let s=`<g class="funnel">`;
    s+=rc(x,baseY-h,w,h,'s-line')+ln(x,baseY-h,x+w,baseY-h,'s-line')+ln(x+w*0.15,baseY-h*0.85,x+w*0.85,baseY-h*0.85,'s-hair');
    s+=`<circle class="puff" cx="${f(x+w*0.5)}" cy="${f(baseY-h*1.15)}" r="${f(w*0.26)}"/>`;
    return s+`</g>`;
  }

  function stack(x,baseY,w,h,tiers){
    let s='';
    for(let i=0;i<tiers;i++) s+=rc(x,baseY-h*(i+1),w*(1-i*0.12),h,'s-line');
    return s;
  }

  function tank(x,baseY,w,h){
    let s=rc(x,baseY-h,w,h,'s-body');
    s+=ln(x+w*0.12,baseY-h,x+w*0.12,baseY,'s-hair');
    s+=ln(x+w*0.88,baseY-h,x+w*0.88,baseY,'s-hair');
    s+=pa(`M${f(x)},${f(baseY-h*0.5)} A${f(h*0.5)},${f(h*0.5)} 0 0 1 ${f(x)},${f(baseY+h*0.0)}`,'s-hair');
    return s;
  }

  function dish(cx,baseY,r){
    return `<g class="dish">`
      +pa(`M${f(cx-r)},${f(baseY-r*0.4)} A${f(r)},${f(r)} 0 0 1 ${f(cx+r)},${f(baseY-r*0.4)}`,'s-line')
      +ln(cx,baseY,cx,baseY-r,'s-detail')
      +ln(cx-r*0.2,baseY-r*0.4,cx+r*0.2,baseY-r*1.1,'s-hair')
      +`<circle class="beacon" cx="${f(cx)}" cy="${f(baseY-r*1.05)}" r="${f(r*0.10)}"/></g>`;
  }

  function helipad(x0,x1,y,r){
    return ln(x0,y,x1,y,'s-detail')+ci((x0+x1)/2,y-r*0.1,r,'s-hair')+tx((x0+x1)/2,y+r*0.35,'H',r*0.9,'s-text','middle');
  }

  function stencil(x,y,t,size,op){
    return tx(x,y,t,size,'s-text','start').replace('</text>',`</text>`).replace('class="s-text"',`class="s-text" opacity="${op==null?.45:op}"`);
  }

  function hatchBox(x,y,w,h,angle){
    return rc(x,y,w,h,'s-hair')+ln(x,y,x+w,y+h,'s-hair');
  }

  /* ─────────── 标注 ─────────── */
  function dimH(x1,x2,y,label,size,off){
    off = off==null ? 1 : off;
    const t=size*0.55;
    let s=ln(x1,y,x2,y,'s-dim');
    s+=ln(x1,y-t,x1,y+t,'s-dim');
    s+=ln(x2,y-t,x2,y+t,'s-dim');
    s+=ln(x1,y,x1+t*0.6,y-t*0.6,'s-dim');
    s+=ln(x2,y,x2-t*0.6,y-t*0.6,'s-dim');
    if(label) s+=tx((x1+x2)/2,y-size*(0.55*off+0.35),label,size,'s-text','middle');
    return s;
  }

  function scaleBar(x,y,w,label,size){
    const seg=w/5;
    let s=ln(x,y,x+w,y,'s-dim');
    for(let i=0;i<=5;i++) s+=ln(x+i*seg,y-size*0.22,x+i*seg,y+size*0.22,'s-dim');
    for(let i=0;i<5;i+=2) s+=rc(x+i*seg,y-size*0.18,seg,size*0.36,'s-accent-f');
    s+=tx(x,y+size*1.1,label,size*0.85,'s-text','start');
    return s;
  }

  function ground(x0,x1,y,step){
    let s=ln(x0,y,x1,y,'s-hair');
    for(let x=x0;x<=x1;x+=step) s+=ln(x,y,x-step*0.5,y+step*0.5,'s-hair');
    return s;
  }

  /* ─────────── 收尾层：剖面 / 战术 ─────────── */
  function sectionLayer(s,g,core){
    const L=s.L, o='';
    let a='<g class="sec-only">';
    for(let i=1;i<=3;i++){
      const y=g.hullTop+g.hullH*i/4;
      a+=ln(L*0.02,y,L*0.98,y,'s-hair');
    }
    for(let i=1;i<12;i++){
      const x=L*i/12;
      a+=ln(x,g.hullTop,x,g.hullBot,'s-hair');
    }
    const cx=(core||0.42)*L, cy=g.hullTop+g.hullH*0.58, r=g.hullH*0.24;
    a+=ci(cx,cy,r,'s-accent');
    a+=ci(cx,cy,r*0.5,'s-accent');
    a+=ln(cx-r*1.6,cy,cx+r*1.6,cy,'s-accent');
    a+=ln(cx,cy-r*1.6,cx,cy+r*1.6,'s-accent');
    for(let i=0;i<8;i++){
      const ang=i*Math.PI/4;
      a+=ln(cx+Math.cos(ang)*r*1.25,cy+Math.sin(ang)*r*1.25,cx+Math.cos(ang)*r*1.55,cy+Math.sin(ang)*r*1.55,'s-accent');
    }
    // machinery blocks
    for(let i=0;i<5;i++){
      const x=L*(0.16+i*0.15);
      a+=rc(x,g.hullTop+g.hullH*0.18,L*0.04,g.hullH*0.2,'s-hair');
    }
    a+='</g>';
    return a;
  }

  function tacLayer(s,g,guns,masts){
    let a='<g class="tac-only">';
    (guns||[]).forEach(p=>{
      a+=ci(p.x,p.y,p.r,'s-accent');
      a+=ln(p.x,p.y,p.x,p.y-p.r*2.1,'s-accent');
    });
    (masts||[]).forEach(m=>{
      [0.55,0.85,1.2].forEach(k=>{
        const r=g.hullTop*k*1.1;
        a+=pa(`M${f(m.x)},${f(m.y)} A${f(r)},${f(r)} 0 0 1 ${f(m.x+r)},${f(m.y)}`,'s-accent').replace('class="s-accent"','class="s-accent" opacity=".35"');
      });
    });
    a+='</g>';
    return a;
  }

  /* ═══════════ 舰体构造 ═══════════ */
  const B = {};

  /* 方舟 · 罗德岛级 */
  B['LSS-01'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop,hh=g.hullH;
    const rnd=i=>{const v=Math.sin(i*12.9898)*43758.5453; return v-Math.floor(v);};
    let b=hull(s,g,{bow:L*0.085,stern:L*0.03,tip:0.72,detail:false});
    b+=trackBand(L*0.015,L*0.985,g.trackTop,g.gy,16,{suspension:true});
    // 船体装甲带 / 肋骨 / 舷窗
    const beltA=deck+hh*0.26, beltB=deck+hh*0.58, beltC=deck+hh*0.78;
    b+=ln(L*0.045,beltA,L*0.972,beltA,'s-hair');
    b+=ln(L*0.030,beltB,L*0.972,beltB,'s-hair');
    b+=ln(L*0.030,beltC,L*0.972,beltC,'s-hair');
    for(let i=0;i<22;i++){ const x=L*(0.07+i*0.0405); b+=ln(x,deck+3,x,beltA-1,'s-hair'); }
    for(let i=0;i<13;i++){ const x=L*(0.08+i*0.068); b+=ln(x,beltA+2,x,beltB-2,'s-hair'); }
    for(let i=0;i<26;i++){
      if(i%5===2) continue;
      const x=L*(0.072+i*0.0330);
      b+=ci(x,beltA+hh*0.11,H*0.0068,'s-hair');
    }
    for(let i=0;i<8;i++) b+=rc(L*(0.105+i*0.104),beltA+hh*0.24,L*0.022,hh*0.13,'s-hair');
    // 甲板与栏板
    b+=deckLine(L*0.085,L*0.97,deck);
    b+=rail(L*0.09,L*0.955,deck-H*0.008,L*0.012);
    b+=plating(L*0.09,L*0.95,deck+2,L*0.010,H*0.018);
    // 城市基座平台
    const plat = deck - H*0.042;
    b+=rc(L*0.092,plat,L*0.858,H*0.042,'s-body');
    b+=windows(L*0.10,L*0.93,plat+H*0.011,20,L*0.0045);
    b+=ln(L*0.092,plat,L*0.95,plat,'s-line');
    // 城市天际线
    function skyline(x0,x1,n,base){
      for(let i=0;i<n;i++){
        const t=i/n, x=L*(x0+(x1-x0)*t), w=L*(x1-x0)/n*0.76;
        const h=H*(base+rnd(i*3.7)*0.085);
        const y=plat-h;
        b+=rc(x,y,w,h,'s-line');
        b+=windows(x+w*0.14,x+w*0.86,y+H*0.008,2,Math.max(w*0.16,H*0.0038));
        if(i%3===1) b+=ln(x+w*0.5,y,x+w*0.5,y-H*0.022,'s-hair');
        if(i%4===2) b+=ln(x+w*0.5,y-H*0.022,x+w*0.9,y-H*0.022,'s-hair');
      }
    }
    skyline(0.095,0.360,9,0.070);
    skyline(0.545,0.618,3,0.075);
    skyline(0.690,0.855,7,0.080);
    // 前部舰桥（悬挑）
    b+=block(L*0.130,plat,L*0.052,H*0.24,2);
    b+=rc(L*0.120,plat-H*0.24,L*0.072,H*0.05,'s-line');
    b+=windows(L*0.123,plat-H*0.215,L*0.066,5,L*0.0050);
    b+=mast(L*0.156,plat-H*0.29,H*0.30,L*0.0048);
    b+=dish(L*0.196,plat-H*0.19,H*0.028);
    // 居住塔
    b+=rc(L*0.232,plat-H*0.19,L*0.028,H*0.19,'s-line');
    b+=rc(L*0.268,plat-H*0.24,L*0.024,H*0.24,'s-line');
    b+=windows(L*0.270,plat-H*0.20,L*0.020,3,L*0.0042);
    b+=ln(L*0.232,plat-H*0.19,L*0.296,plat-H*0.19,'s-hair');
    // 生态穹顶
    b+=dome(L*0.470,plat,H*0.092);
    b+=dome(L*0.545,plat,H*0.060);
    b+=dome(L*0.600,plat,H*0.042);
    b+=ln(L*0.440,plat-H*0.016,L*0.625,plat-H*0.016,'s-hair');
    // 中央塔
    b+=block(L*0.645,plat,L*0.022,H*0.35,4);
    b+=windows(L*0.647,plat-H*0.23,L*0.018,3,L*0.0040);
    b+=mast(L*0.656,plat-H*0.35,H*0.19,L*0.0040);
    b+=ci(L*0.656,plat-H*0.54,H*0.008,'s-accent');
    // 温室
    b+=rc(L*0.675,plat-H*0.032,L*0.080,H*0.032,'s-detail');
    for(let i=0;i<7;i++) b+=ln(L*(0.678+i*0.0110),plat,L*(0.678+i*0.0110),plat-H*0.029,'s-hair');
    // 机库与塔台
    b+=rc(L*0.762,plat-H*0.070,L*0.105,H*0.070,'s-line');
    b+=windows(L*0.768,plat-H*0.052,L*0.092,7,L*0.0046);
    b+=block(L*0.885,plat,L*0.038,H*0.20,2);
    b+=mast(L*0.904,plat-H*0.20,H*0.24,L*0.0042);
    b+=crane(L*0.755,plat,H*0.12,L*0.036);
    b+=crane(L*0.875,plat,H*0.09,L*0.024);
    // 尾部机坪 / 救生艇
    b+=ln(L*0.845,plat-H*0.010,L*0.962,plat-H*0.010,'s-detail');
    for(let i=0;i<5;i++) b+=rc(L*(0.852+i*0.018),plat-H*0.026,L*0.011,H*0.012,'s-detail');
    b+=dome(L*0.955,plat,H*0.036);
    // 舷侧气闸
    b+=rc(L*0.408,deck+hh*0.30,L*0.024,hh*0.34,'s-detail');
    b+=ln(L*0.408,deck+hh*0.47,L*0.432,deck+hh*0.47,'s-hair');
    b+=tx(L*0.420,deck+hh*0.56,'BAY 03',H*0.014,'s-text','middle');
    // 舷号
    b+=tx(L*0.045,deck+hh*0.24,'LSS-01',L*0.0080,'s-text');
    return {body:b,guns:[{x:L*0.28,y:deck-H*0.16,r:H*0.016},{x:L*0.78,y:deck-H*0.075,r:H*0.014}],
      masts:[{x:L*0.156,y:deck-H*0.31},{x:L*0.656,y:deck-H*0.38},{x:L*0.904,y:deck-H*0.22}],core:0.44};
  };

  /* 破城者 · 铁卫级 */
  B['LST-07'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.16,stern:L*0.025,tip:0.55});
    b+=trackBand(L*0.02,L*0.98,g.trackTop,g.gy,4,{suspension:true});
    b+=plating(L*0.16,L*0.9,deck+2,L*0.045,H*0.06);
    // 撞角
    b+=pa(`M0,${f(g.hullTop+g.hullH*0.55)} L${f(L*0.06)},${f(g.hullTop+g.hullH*0.30)} L${f(L*0.06)},${f(g.hullTop+g.hullH*0.72)} Z`,'s-accent-f');
    b+=ln(L*0.02,deck,L*0.02,deck-H*0.02,'s-hair');
    // 首部上层
    b+=rc(L*0.16,deck-H*0.10,L*0.14,H*0.10,'s-line');
    b+=windows(L*0.17,deck-H*0.075,L*0.10,5,L*0.012);
    b+=rc(L*0.22,deck-H*0.16,L*0.07,H*0.06,'s-line');
    // 主炮塔
    b+=turret(L*0.28,deck,L*0.058,L*0.22,14,2);
    b+=turret(L*0.40,deck,L*0.042,L*0.17,10,1);
    // 烟囱
    b+=funnel(L*0.62,deck,L*0.035,H*0.13);
    b+=funnel(L*0.68,deck,L*0.03,H*0.10);
    // 尾部设备
    b+=rc(L*0.76,deck-H*0.08,L*0.12,H*0.08,'s-line');
    b+=ln(L*0.78,deck-H*0.08,L*0.82,deck-H*0.02,'s-hair');
    b+=tnk(L*0.90,deck,H*0.05);
    // 装甲裙板
    for(let i=0;i<7;i++){
      const x=L*(0.20+i*0.09);
      b+=ln(x,g.hullTop+H*0.06,x+ (i%2? H*0.05:-H*0.05),g.hullTop+H*0.20,'s-hair');
    }
    b+=tx(L*0.17,g.hullTop+H*0.26,'LST-07',L*0.013,'s-text');
    return {body:b,guns:[{x:L*0.30,y:deck-H*0.075,r:H*0.05},{x:L*0.43,y:deck-H*0.055,r:H*0.04}],
      masts:[{x:L*0.72,y:deck-H*0.16}],core:0.58};
  };
  function tnk(x,y,w){ return rc(x,y-w,w*0.6,w,'s-hair'); }

  /* 疾风 · 信使级 */
  B['LSR-03'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.18,stern:L*0.04,tip:0.46});
    b+=sgkirt(L*0.10,L*0.92,g.trackTop,g.gy);
    b+=plating(L*0.18,L*0.9,deck+1,L*0.03,H*0.04);
    b+=rc(L*0.30,deck-H*0.14,L*0.30,H*0.14,'s-line');
    b+=windows(L*0.32,deck-H*0.10,L*0.26,4,L*0.014);
    b+=pa(`M${f(L*0.30)},${f(deck-H*0.14)} L${f(L*0.36)},${f(deck-H*0.24)} L${f(L*0.44)},${f(deck-H*0.24)} L${f(L*0.48)},${f(deck-H*0.14)}`,'s-line');
    b+=mast(L*0.60,deck,H*0.42,L*0.006);
    // 首部速射炮
    b+=turret(L*0.20,deck,H*0.038,L*0.10,12,1);
    // 相控阵
    b+=rc(L*0.24,deck-H*0.06,L*0.05,H*0.06,'s-detail');
    b+=ln(L*0.255,deck-H*0.06,L*0.275,deck-H*0.10,'s-hair');
    // 尾部推进
    b+=rc(L*0.86,deck-H*0.08,L*0.08,H*0.08,'s-line');
    b+=ci(L*0.94,deck-H*0.06,H*0.022,'s-detail');
    b+=ci(L*0.94,deck-H*0.06,H*0.01,'s-hair');
    b+=tx(L*0.24,g.hullTop+H*0.24,'LSR-03',L*0.014,'s-text');
    return {body:b,guns:[{x:L*0.34,y:deck-H*0.14,r:H*0.05}],masts:[{x:L*0.60,y:deck-H*0.42}],core:0.55};
  };
  function sgkirt(x0,x1,top,bot){
    let s=`<path class="s-body" d="M${f(x0)},${f(top)} L${f(x1)},${f(top)} L${f(x1-((x1-x0)*0.06))},${f(bot)} L${f(x0+((x1-x0)*0.06))},${f(bot)} Z"/>`;
    for(let x=x0;x<x1;x+=(x1-x0)/9) s+=ln(x,top,x,top+(bot-top)*0.5,'s-hair');
    s+=ln(x0,top+(bot-top)*0.5,x1,top+(bot-top)*0.5,'s-hair');
    return s;
  }

  /* 铸星 · 熔炉级 */
  B['LSF-12'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.09,stern:L*0.03,tip:0.62});
    b+=trackBand(L*0.02,L*0.98,g.trackTop,g.gy,8,{suspension:true});
    b+=plating(L*0.1,L*0.95,deck+2,L*0.02,H*0.05);
    // 主厂房
    b+=rc(L*0.14,deck-H*0.22,L*0.40,H*0.22,'s-line');
    b+=windows(L*0.15,deck-H*0.18,L*0.38,14,L*0.008);
    b+=rc(L*0.18,deck-H*0.34,L*0.12,H*0.12,'s-line');
    // 烟囱
    b+=funnel(L*0.20,deck-H*0.34,L*0.035,H*0.22);
    b+=funnel(L*0.26,deck-H*0.34,L*0.028,H*0.16);
    // 料仓
    b+=rc(L*0.56,deck-H*0.18,L*0.07,H*0.18,'s-body');
    b+=rc(L*0.64,deck-H*0.14,L*0.06,H*0.14,'s-body');
    b+=ln(L*0.56,deck-H*0.07,L*0.70,deck-H*0.07,'s-hair');
    // 龙门吊
    b+=crane(L*0.74,deck,H*0.30,L*0.10);
    b+=crane(L*0.86,deck,H*0.24,L*0.07);
    // 尾部坞舱
    b+=rc(L*0.88,deck-H*0.10,L*0.09,H*0.10,'s-detail');
    b+=ln(L*0.88,deck-H*0.05,L*0.97,deck-H*0.05,'s-hair');
    b+=tx(L*0.16,g.hullTop+H*0.26,'LSF-12',L*0.012,'s-text');
    return {body:b,guns:[{x:L*0.50,y:deck-H*0.10,r:H*0.03}],masts:[{x:L*0.48,y:deck-H*0.22}],core:0.36};
  };

  /* 壁垒 · 磐石级 */
  B['LSC-05'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.12,stern:L*0.03,tip:0.58});
    b+=trackBand(L*0.03,L*0.97,g.trackTop,g.gy,4,{suspension:true});
    b+=plating(L*0.12,L*0.92,deck+1,L*0.03,H*0.04);
    b+=rc(L*0.22,deck-H*0.14,L*0.30,H*0.14,'s-line');
    b+=windows(L*0.24,deck-H*0.11,L*0.24,6,L*0.012);
    b+=rc(L*0.28,deck-H*0.22,L*0.08,H*0.08,'s-line');
    b+=mast(L*0.36,deck-H*0.22,H*0.30,L*0.008);
    // 首部双联主炮
    b+=turret(L*0.17,deck,H*0.048,L*0.13,12,2);
    // 八座高炮
    for(let i=0;i<4;i++) b+=aaTurret(L*(0.55+i*0.055),deck,H*0.045);
    for(let i=0;i<4;i++) b+=aaTurret(L*(0.80+i*0.045),deck,H*0.04);
    // 垂发
    b+=vls(L*0.56,deck,8,3,H*0.035);
    // 电子对抗
    b+=rc(L*0.16,deck-H*0.08,L*0.05,H*0.08,'s-detail');
    b+=tx(L*0.20,g.hullTop+H*0.24,'LSC-05',L*0.014,'s-text');
    return {body:b,guns:[{x:L*0.62,y:deck-H*0.05,r:H*0.04},{x:L*0.86,y:deck-H*0.045,r:H*0.035}],
      masts:[{x:L*0.36,y:deck-H*0.22}],core:0.44};
  };

  /* 庇护 · 圣盾级 */
  B['LSG-02'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.11,stern:L*0.04,tip:0.60});
    b+=trackBand(L*0.02,L*0.98,g.trackTop,g.gy,8,{suspension:true});
    b+=plating(L*0.11,L*0.94,deck+1,L*0.025,H*0.05);
    // 主楼
    b+=rc(L*0.30,deck-H*0.20,L*0.24,H*0.20,'s-line');
    b+=windows(L*0.31,deck-H*0.16,L*0.22,8,L*0.009);
    // 红十字
    const cx=L*0.42,cy=deck-H*0.10,sx=H*0.055;
    b+=`<g class="s-accent"><rect x="${f(cx-sx/5)}" y="${f(cy-sx)}" width="${f(sx*0.4)}" height="${f(sx*2)}" fill="currentColor" fill-opacity=".7"/><rect x="${f(cx-sx)}" y="${f(cy-sx*0.2)}" width="${f(sx*2)}" height="${f(sx*0.4)}" fill="currentColor" fill-opacity=".7"/></g>`;
    // 手术舱穹顶
    b+=dome(L*0.62,deck,H*0.05);
    b+=rc(L*0.70,deck-H*0.12,L*0.10,H*0.12,'s-line');
    // 直升机坪
    b+=helipad(L*0.80,L*0.93,deck-H*0.02,H*0.035);
    // 尾部救护跳板
    b+=pa(`M${f(L*0.94)},${f(deck)} L${f(L*0.99)},${f(deck)} L${f(L*0.99)},${f(deck+H*0.10)} L${f(L*0.94)},${f(deck+H*0.04)} Z`,'s-line');
    b+=tx(L*0.13,g.hullTop+H*0.26,'LSG-02',L*0.013,'s-text');
    return {body:b,guns:[],masts:[{x:L*0.56,y:deck-H*0.14}],core:0.36};
  };

  /* 雷鸣 · 铁砧级 */
  B['LSQ-09'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.10,stern:L*0.05,tip:0.66});
    b+=trackBand(L*0.03,L*0.97,g.trackTop,g.gy,4,{suspension:true});
    b+=plating(L*0.1,L*0.9,deck+1,L*0.035,H*0.05);
    // 超大型臼炮（整组可开火）
    b+=`<g class="turret" data-mx="${f(L*0.65)}" data-my="${f(deck-H*0.42)}">`;
    b+=ci(L*0.38,deck-H*0.06,H*0.10,'s-line');
    b+=ci(L*0.38,deck-H*0.06,H*0.05,'s-hair');
    b+=ln(L*0.38,deck-H*0.06,L*0.62,deck-H*0.52,'s-line');
    b+=ln(L*0.39,deck-H*0.02,L*0.63,deck-H*0.48,'s-line');
    b+=ln(L*0.62,deck-H*0.52,L*0.64,deck-H*0.46,'s-detail');
    b+=ln(L*0.63,deck-H*0.48,L*0.65,deck-H*0.42,'s-detail');
    b+=`</g>`;
    // 驻锄
    b+=pa(`M${f(L*0.80)},${f(deck-H*0.10)} L${f(L*0.95)},${f(g.gy-H*0.02)} L${f(L*0.90)},${f(g.gy-H*0.02)} Z`,'s-line');
    b+=ln(L*0.84,deck-H*0.06,L*0.90,g.gy,'s-hair');
    // 装填链
    for(let i=0;i<4;i++) b+=ci(L*(0.24+i*0.03),deck-H*0.10,H*0.028,'s-hair');
    b+=rc(L*0.16,deck-H*0.16,L*0.08,H*0.16,'s-line');
    b+=tx(L*0.16,g.hullTop+H*0.26,'LSQ-09',L*0.014,'s-text');
    return {body:b,guns:[{x:L*0.38,y:deck-H*0.06,r:H*0.10}],masts:[{x:L*0.16,y:deck-H*0.16}],core:0.60};
  };

  /* 潜航者 · 深渊级 */
  B['LSH-14'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.14,stern:L*0.03,tip:0.50});
    b+=trackBand(L*0.02,L*0.98,g.trackTop,g.gy,8,{suspension:true});
    b+=plating(L*0.14,L*0.94,deck+1,L*0.02,H*0.05);
    // 环形钻头
    b+=`<g class="drill">`;
    b+=ci(L*0.075,deck+H*0.05,H*0.22,'s-line');
    b+=ci(L*0.075,deck+H*0.05,H*0.13,'s-detail');
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      b+=ln(L*0.075+Math.cos(a)*H*0.22,deck+H*0.05+Math.sin(a)*H*0.22,
        L*0.075+Math.cos(a)*H*0.27,deck+H*0.05+Math.sin(a)*H*0.27,'s-hair');
    }
    b+=`</g>`;
    // 螺旋输送
    b+=ln(L*0.20,deck-H*0.10,L*0.62,deck-H*0.10,'s-detail');
    for(let i=0;i<12;i++) b+=ln(L*(0.20+i*0.035),deck-H*0.10,L*(0.215+i*0.035),deck-H*0.05,'s-hair');
    // 主厂房
    b+=rc(L*0.30,deck-H*0.24,L*0.30,H*0.24,'s-line');
    b+=windows(L*0.32,deck-H*0.19,L*0.26,10,L*0.008);
    b+=rc(L*0.38,deck-H*0.34,L*0.08,H*0.10,'s-line');
    b+=funnel(L*0.62,deck-H*0.22,L*0.03,H*0.12);
    // 尾部地热机组
    b+=rc(L*0.78,deck-H*0.16,L*0.14,H*0.16,'s-body');
    b+=ln(L*0.80,deck-H*0.08,L*0.90,deck-H*0.08,'s-hair');
    b+=tx(L*0.30,g.hullTop+H*0.30,'LSH-14',L*0.012,'s-text');
    return {body:b,guns:[{x:L*0.075,y:deck+H*0.05,r:H*0.22}],masts:[{x:L*0.44,y:deck-H*0.34}],core:0.46};
  };

  /* 育母 · 蜂巢级 */
  B['LSM-06'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.10,stern:L*0.03,tip:0.58});
    b+=trackBand(L*0.02,L*0.98,g.trackTop,g.gy,6,{suspension:true});
    // 平直甲板
    b+=ln(L*0.08,deck,L*0.98,deck,'s-line');
    b+=plating(L*0.1,L*0.95,deck+2,L*0.018,H*0.03);
    // 舰岛
    b+=block(L*0.72,deck,L*0.12,H*0.26,2);
    b+=windows(L*0.73,deck-H*0.24,L*0.10,5,L*0.008);
    b+=mast(L*0.78,deck-H*0.26,H*0.34,L*0.007);
    // 蜂房发射轨
    for(let i=0;i<4;i++){
      const x=L*(0.14+i*0.13);
      b+=pa(`M${f(x)},${f(deck)} L${f(x+L*0.07)},${f(deck-H*0.09)} L${f(x+L*0.085)},${f(deck-H*0.04)} L${f(x+L*0.015)},${f(deck)} Z`,'s-detail');
    }
    // 甲板无人机
    for(let i=0;i<7;i++){
      const x=L*(0.15+i*0.075), y=deck-H*0.035;
      b+=pa(`M${f(x)},${f(y)} l${f(H*0.02)},${f(-H*0.012)} l${f(H*0.02)},${f(H*0.012)} l${f(-H*0.02)},${f(H*0.008)} Z`,'s-hair')
        .replace('<path class="s-hair"',`<path class="drone s-hair" style="--i:${i}"`);
    }
    b+=tx(L*0.11,g.hullTop+H*0.26,'LSM-06',L*0.013,'s-text');
    return {body:b,guns:[{x:L*0.78,y:deck-H*0.26,r:H*0.03}],masts:[{x:L*0.78,y:deck-H*0.26}],core:0.40};
  };

  /* 巡牧者 · 远航级 */
  B['LSO-04'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.07,stern:L*0.03,tip:0.64});
    b+=trackBand(L*0.02,L*0.98,g.trackTop,g.gy,10,{suspension:true});
    b+=plating(L*0.07,L*0.96,deck+1,L*0.02,H*0.05);
    // 卧式储罐
    b+=tank(L*0.14,deck,L*0.16,H*0.20);
    b+=tank(L*0.32,deck,L*0.14,H*0.18);
    b+=tank(L*0.48,deck,L*0.12,H*0.16);
    b+=ln(L*0.14,deck-H*0.10,L*0.60,deck-H*0.10,'s-hair');
    // 桥楼
    b+=block(L*0.66,deck,L*0.10,H*0.24,2);
    b+=windows(L*0.665,deck-H*0.20,L*0.09,4,L*0.008);
    b+=mast(L*0.70,deck-H*0.24,H*0.24,L*0.007);
    // 尾部补给臂
    b+=ln(L*0.86,deck-H*0.06,L*0.99,deck-H*0.20,'s-line');
    b+=ln(L*0.90,deck-H*0.06,L*0.90,deck-H*0.16,'s-hair');
    b+=tx(L*0.14,g.hullTop+H*0.30,'LSO-04',L*0.012,'s-text');
    return {body:b,guns:[{x:L*0.72,y:deck-H*0.10,r:H*0.02}],masts:[{x:L*0.70,y:deck-H*0.24}],core:0.58};
  };

  /* 惊鸿 · 巡哨级 */
  B['LSP-02'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.20,stern:L*0.04,tip:0.42});
    b+=trackBand(L*0.06,L*0.94,g.trackTop,g.gy,2,{suspension:true});
    b+=plating(L*0.2,L*0.9,deck+1,L*0.04,H*0.04);
    b+=rc(L*0.34,deck-H*0.14,L*0.26,H*0.14,'s-line');
    b+=windows(L*0.36,deck-H*0.10,L*0.22,4,L*0.012);
    b+=pa(`M${f(L*0.80)},${f(deck)} L${f(L*0.90)},${f(deck-H*0.16)} L${f(L*0.94)},${f(deck)} Z`,'s-line');
    b+=mast(L*0.58,deck,H*0.34,L*0.007);
    b+=turret(L*0.28,deck,L*0.050,L*0.12,12,1);
    b+=rc(L*0.64,deck-H*0.05,L*0.06,H*0.05,'s-detail');
    b+=tx(L*0.22,g.hullTop+H*0.22,'LSP-02',L*0.016,'s-text');
    return {body:b,guns:[{x:L*0.28,y:deck-H*0.035,r:H*0.04}],masts:[{x:L*0.58,y:deck-H*0.34}],core:0.46};
  };

  /* 传灯 · 烽燧级 */
  B['LSE-08'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.22,stern:L*0.03,tip:0.40});
    b+=trackBand(L*0.07,L*0.93,g.trackTop,g.gy,4,{suspension:true});
    b+=plating(L*0.2,L*0.9,deck+1,L*0.03,H*0.05);
    b+=rc(L*0.26,deck-H*0.12,L*0.28,H*0.12,'s-line');
    b+=windows(L*0.28,deck-H*0.09,L*0.24,3,L*0.012);
    // 十二组中继天线
    b+=mast(L*0.44,deck,H*0.60,L*0.009);
    for(let i=0;i<6;i++){
      const y=deck-H*(0.18+i*0.075), w=H*(0.14-i*0.014);
      b+=ln(L*0.44-w,y,L*0.44+w,y,'s-detail');
    }
    b+=ln(L*0.44,deck-H*0.60,L*0.44,deck-H*0.66,'s-accent');
    b+=`<g class="relay">`+ci(L*0.44,deck-H*0.66,H*0.016,'s-accent')
      +`<circle class="relay-ring" cx="${f(L*0.44)}" cy="${f(deck-H*0.66)}" r="${f(H*0.05)}"/>`
      +`<circle class="relay-ring" cx="${f(L*0.44)}" cy="${f(deck-H*0.66)}" r="${f(H*0.09)}"/>`+`</g>`;
    // 信标灯
    b+=ci(L*0.70,deck-H*0.03,H*0.03,'s-accent');
    b+=tx(L*0.24,g.hullTop+H*0.26,'LSE-08',L*0.014,'s-text');
    return {body:b,guns:[],masts:[{x:L*0.44,y:deck-H*0.42}],core:0.52};
  };

  /* 镇岳 · 玄武级 */
  B['LSD-13'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.11,stern:L*0.03,tip:0.60});
    b+=trackBand(L*0.02,L*0.98,g.trackTop,g.gy,6,{suspension:true});
    b+=plating(L*0.11,L*0.94,deck+1,L*0.022,H*0.05);
    // 十二模块
    for(let i=0;i<6;i++){
      b+=rc(L*(0.16+i*0.055),deck-H*0.10,L*0.045,H*0.10,'s-line');
      b+=ln(L*(0.16+i*0.055),deck-H*0.05,L*(0.205+i*0.055),deck-H*0.05,'s-hair');
    }
    b+=rc(L*0.50,deck-H*0.18,L*0.22,H*0.08,'s-line');
    b+=windows(L*0.52,deck-H*0.15,L*0.18,5,L*0.008);
    b+=mast(L*0.60,deck-H*0.18,H*0.22,L*0.007);
    b+=turret(L*0.78,deck,L*0.045,L*0.15,4,1);
    b+=vls(L*0.86,deck,6,2,H*0.03);
    b+=tx(L*0.16,g.hullTop+H*0.26,'LSD-13',L*0.013,'s-text');
    return {body:b,guns:[{x:L*0.78,y:deck-H*0.045,r:H*0.045}],masts:[{x:L*0.60,y:deck-H*0.18}],core:0.44};
  };

  /* 穗城 · 青野级 */
  B['LSA-15'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.06,stern:L*0.025,tip:0.60});
    b+=trackBand(L*0.015,L*0.985,g.trackTop,g.gy,12,{suspension:true});
    b+=plating(L*0.06,L*0.97,deck+1,L*0.014,H*0.04);
    // 生态穹顶带
    b+=dome(L*0.20,deck,H*0.13);
    b+=dome(L*0.34,deck,H*0.11);
    b+=dome(L*0.47,deck,H*0.10);
    b+=dome(L*0.59,deck,H*0.12);
    b+=dome(L*0.72,deck,H*0.09);
    // 温室条带
    b+=rc(L*0.14,deck-H*0.05,L*0.70,H*0.05,'s-hair');
    for(let i=0;i<28;i++) b+=ln(L*(0.16+i*0.024),deck,L*(0.16+i*0.024),deck-H*0.045,'s-hair');
    // 粮仓
    b+=rc(L*0.82,deck-H*0.16,L*0.07,H*0.16,'s-body');
    b+=rc(L*0.90,deck-H*0.12,L*0.05,H*0.12,'s-body');
    // 农用机械臂
    b+=ln(L*0.79,deck-H*0.16,L*0.86,deck-H*0.26,'s-detail');
    b+=ln(L*0.86,deck-H*0.26,L*0.86,deck-H*0.18,'s-hair');
    b+=tx(L*0.08,g.hullTop+H*0.28,'LSA-15',L*0.012,'s-text');
    return {body:b,guns:[{x:L*0.86,y:deck-H*0.10,r:H*0.03}],masts:[{x:L*0.80,y:deck-H*0.16}],core:0.40};
  };

  /* 归墟 · 坞城级 */
  B['LSW-16'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.08,stern:L*0.03,tip:0.62});
    b+=trackBand(L*0.015,L*0.985,g.trackTop,g.gy,14,{suspension:true});
    b+=plating(L*0.08,L*0.96,deck+1,L*0.014,H*0.04);
    // 纵向坞道：开口 + 内部结构
    b+=rc(L*0.16,deck-H*0.16,L*0.52,H*0.16,'s-line');
    for(let i=0;i<5;i++) b+=ln(L*(0.18+i*0.10),deck,L*(0.18+i*0.10),deck-H*0.16,'s-hair');
    b+=ln(L*0.16,deck-H*0.08,L*0.68,deck-H*0.08,'s-hair');
    // 四台龙门吊
    b+=crane(L*0.22,deck,H*0.34,L*0.14);
    b+=crane(L*0.40,deck,H*0.30,L*0.12);
    b+=crane(L*0.56,deck,H*0.26,L*0.10);
    b+=crane(L*0.70,deck,H*0.30,L*0.10);
    // 尾部重锻车间
    b+=rc(L*0.76,deck-H*0.18,L*0.18,H*0.18,'s-line');
    b+=windows(L*0.78,deck-H*0.14,L*0.14,6,L*0.008);
    b+=tx(L*0.10,g.hullTop+H*0.26,'LSW-16',L*0.012,'s-text');
    return {body:b,guns:[{x:L*0.84,y:deck-H*0.06,r:H*0.025}],masts:[{x:L*0.64,y:deck-H*0.30}],core:0.72};
  };

  /* 擎苍 · 天阙级 */
  B['LSN-17'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.05,stern:L*0.02,tip:0.66});
    b+=trackBand(L*0.01,L*0.99,g.trackTop,g.gy,20,{suspension:true});
    b+=plating(L*0.05,L*0.98,deck+1,L*0.008,H*0.035);
    // 四层甲板
    for(let i=1;i<4;i++) b+=ln(L*0.06,deck-H*i*0.055,L*0.92,deck-H*i*0.055,'s-hair');
    // 深井熔炉
    b+=rc(L*0.12,deck-H*0.26,L*0.10,H*0.26,'s-line');
    b+=funnel(L*0.14,deck-H*0.26,L*0.025,H*0.16);
    b+=funnel(L*0.18,deck-H*0.26,L*0.02,H*0.12);
    // 居住区
    b+=rc(L*0.28,deck-H*0.18,L*0.20,H*0.18,'s-line');
    b+=windows(L*0.29,deck-H*0.14,L*0.18,14,L*0.006);
    // 龙门吊 ×4
    b+=crane(L*0.52,deck,H*0.40,L*0.16);
    b+=crane(L*0.62,deck,H*0.36,L*0.13);
    b+=crane(L*0.72,deck,H*0.32,L*0.11);
    b+=crane(L*0.82,deck,H*0.28,L*0.09);
    // 浮岛坞道
    b+=rc(L*0.60,deck-H*0.06,L*0.28,H*0.06,'s-detail');
    b+=ln(L*0.60,deck-H*0.03,L*0.88,deck-H*0.03,'s-hair');
    // 塔楼
    b+=block(L*0.90,deck,L*0.07,H*0.28,3);
    b+=mast(L*0.925,deck-H*0.28,H*0.26,L*0.004);
    b+=tx(L*0.07,g.hullTop+H*0.30,'LSN-17',L*0.010,'s-text');
    return {body:b,guns:[{x:L*0.30,y:deck-H*0.06,r:H*0.02},{x:L*0.94,y:deck-H*0.06,r:H*0.02}],
      masts:[{x:L*0.925,y:deck-H*0.28}],core:0.17};
  };

  /* 灰烬 · 轨道裁决 */
  B['LSX-11'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.10,stern:L*0.03,tip:0.56});
    b+=trackBand(L*0.02,L*0.98,g.trackTop,g.gy,6,{suspension:true});
    b+=plating(L*0.1,L*0.94,deck+1,L*0.02,H*0.05);
    // 磁阻发射管
    b+=pa(`M${f(L*0.10)},${f(deck-H*0.055)} L${f(L*0.78)},${f(deck-H*0.085)} L${f(L*0.78)},${f(deck-H*0.025)} L${f(L*0.10)},${f(deck-H*0.005)} Z`,'s-body')
      .replace('<path class="s-body"','<path class="railgun s-body"');
    for(let i=0;i<9;i++) b+=ln(L*(0.13+i*0.07),deck-H*0.058,L*(0.13+i*0.07),deck-H*0.008,'s-hair');
    b+=ci(L*0.79,deck-H*0.055,H*0.045,'s-line');
    b+=rc(L*0.82,deck-H*0.18,L*0.10,H*0.13,'s-line');
    b+=ln(L*0.82,deck-H*0.12,L*0.92,deck-H*0.12,'s-hair');
    b+=mast(L*0.30,deck-H*0.09,H*0.22,L*0.006);
    b+=tx(L*0.58,g.hullTop+H*0.24,'LSX-11',L*0.012,'s-text');
    return {body:b,guns:[{x:L*0.79,y:deck-H*0.055,r:H*0.045}],masts:[{x:L*0.30,y:deck-H*0.09}],core:0.88};
  };

  /* 回响 · 认知阻断 */
  B['LSX-12'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.12,stern:L*0.03,tip:0.54});
    b+=trackBand(L*0.02,L*0.98,g.trackTop,g.gy,6,{suspension:true});
    b+=plating(L*0.12,L*0.94,deck+1,L*0.02,H*0.05);
    // 共鸣环阵
    b+=rc(L*0.26,deck-H*0.10,L*0.34,H*0.10,'s-line');
    for(let i=0;i<5;i++){
      const cx=L*(0.30+i*0.07);
      b+=pa(`M${f(cx-H*0.05)},${f(deck-H*0.13)} A${f(H*0.06)},${f(H*0.06)} 0 0 1 ${f(cx+H*0.05)},${f(deck-H*0.13)}`,'s-accent')
        .replace('<path class="s-accent"',`<path class="ring s-accent" style="--i:${i}"`);
      b+=ln(cx,deck-H*0.13,cx,deck-H*0.19,'s-hair');
    }
    b+=rc(L*0.66,deck-H*0.16,L*0.16,H*0.16,'s-line');
    b+=windows(L*0.68,deck-H*0.12,L*0.12,5,L*0.008);
    // 冷却塔
    b+=funnel(L*0.84,deck-H*0.10,L*0.03,H*0.10);
    b+=tx(L*0.46,g.hullTop+H*0.26,'LSX-12',L*0.012,'s-text');
    return {body:b,guns:[],masts:[{x:L*0.74,y:deck-H*0.16}],core:0.74};
  };

  /* 星幕 · 穹顶屏障 */
  B['LSX-13'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.10,stern:L*0.03,tip:0.58});
    b+=trackBand(L*0.02,L*0.98,g.trackTop,g.gy,8,{suspension:true});
    b+=plating(L*0.1,L*0.94,deck+1,L*0.018,H*0.05);
    // 谐振腔环
    b+=`<g class="coil">`;
    b+=ci(L*0.34,deck-H*0.12,H*0.11,'s-line');
    b+=ci(L*0.34,deck-H*0.12,H*0.065,'s-hair');
    b+=ci(L*0.34,deck-H*0.12,H*0.022,'s-accent');
    b+=`</g>`;
    b+=ln(L*0.34,deck-H*0.23,L*0.34,deck-H*0.34,'s-detail');
    b+=ln(L*0.34,deck-H*0.34,L*0.40,deck-H*0.38,'s-hair');
    // 泄放塔
    b+=rc(L*0.56,deck-H*0.24,L*0.06,H*0.24,'s-line');
    b+=rc(L*0.66,deck-H*0.18,L*0.06,H*0.18,'s-line');
    for(let i=0;i<4;i++) b+=ln(L*0.56,deck-H*(0.06+i*0.045),L*0.62,deck-H*(0.06+i*0.045),'s-hair');
    // 母线
    b+=ln(L*0.16,deck-H*0.03,L*0.56,deck-H*0.03,'s-accent');
    b+=tx(L*0.10,g.hullTop+H*0.26,'LSX-13',L*0.012,'s-text');
    return {body:b,guns:[],masts:[{x:L*0.70,y:deck-H*0.24}],core:0.34};
  };

  /* 时算 · 启示终端 */
  B['LSX-14'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.10,stern:L*0.03,tip:0.60});
    b+=trackBand(L*0.02,L*0.98,g.trackTop,g.gy,6,{suspension:true});
    b+=plating(L*0.1,L*0.94,deck+1,L*0.018,H*0.05);
    // 计算方舱阵列
    for(let i=0;i<4;i++){
      b+=rc(L*(0.20+i*0.11),deck-H*0.13,L*0.085,H*0.13,'s-line');
      for(let j=0;j<5;j++) b+=ln(L*(0.20+i*0.11),deck-H*(0.02+j*0.02),L*(0.285+i*0.11),deck-H*(0.02+j*0.02),'s-hair');
    }
    // 冷却鳍
    b+=rc(L*0.68,deck-H*0.20,L*0.10,H*0.20,'s-body');
    for(let i=0;i<6;i++) b+=ln(L*0.68,deck-H*(0.03+i*0.028),L*0.78,deck-H*(0.03+i*0.028),'s-hair');
    // 监听天线
    b+=mast(L*0.50,deck,H*0.42,L*0.005);
    b+=ln(L*0.50,deck-H*0.42,L*0.54,deck-H*0.48,'s-hair');
    b+=tx(L*0.20,g.hullTop+H*0.26,'LSX-14',L*0.012,'s-text');
    return {body:b,guns:[],masts:[{x:L*0.50,y:deck-H*0.42}],core:0.74};
  };

  /* 盖亚 GX-01 */
  B['GX-01'] = (s,g)=>{
    const L=s.L,H=s.H,deck=g.hullTop;
    let b=hull(s,g,{bow:L*0.035,stern:L*0.015,tip:0.64});
    b+=trackBand(L*0.01,L*0.99,g.trackTop,g.gy,24,{suspension:true});
    b+=plating(L*0.035,L*0.985,deck+1,L*0.006,H*0.03);
    // 九座穹顶
    const dx=[0.09,0.18,0.273,0.372,0.475,0.58,0.688,0.79,0.895];
    dx.forEach((p,i)=> b+=dome(L*p,deck,H*(0.11+(i%3)*0.012)));
    // 城区块
    for(let i=0;i<16;i++){
      const x=L*(0.06+i*0.056), h=H*(0.05+((i*7)%5)*0.012);
      b+=rc(x,deck-h,L*0.036,h,'s-line');
      b+=windows(x+1,deck-h+H*0.012,L*0.036,6,L*0.0035);
    }
    // 中央塔群
    b+=block(L*0.46,deck,L*0.02,H*0.34,4);
    b+=block(L*0.50,deck,L*0.016,H*0.28,3);
    // 工业端
    b+=funnel(L*0.72,deck-H*0.10,L*0.012,H*0.16);
    b+=funnel(L*0.75,deck-H*0.10,L*0.010,H*0.12);
    // 港区
    b+=rc(L*0.88,deck-H*0.06,L*0.06,H*0.06,'s-detail');
    b+=tx(L*0.04,g.hullTop+H*0.24,'GX-01',L*0.006,'s-text');
    return {body:b,guns:[],masts:[{x:L*0.47,y:deck-H*0.34}],core:0.47};
  };

  /* ─────────── 外框与标注 ─────────── */
  function frameOf(s,opts){
    const L=s.L,H=s.H;
    const padX=L*0.055, padTop=H*(opts&&opts.callouts?0.56:0.14), padBot=H*0.66;
    return {x:-padX, y:-padTop, w:L+padX*2, h:H+padTop+padBot, L,H};
  }

  function annotations(s,g){
    const L=s.L, H=s.H, fs=L*0.0105;
    const y = H + H*0.24;
    let o = dimH(0,L,y,('全长 '+fmt(L)+' M'),fs);
    const val = nice(L*0.15);
    o += scaleBar(0,y+H*0.18,val,(fmt(val)+' M'),fs*0.9);
    // 高度标注
    o += ln(-L*0.018,g.hullTop,-L*0.018,H,'s-dim');
    o += ln(-L*0.028,g.hullTop,-L*0.008,g.hullTop,'s-dim');
    o += ln(-L*0.028,H,-L*0.008,H,'s-dim');
    o += `<text class="s-text" font-size="${f(fs*0.9)}" transform="rotate(-90 ${f(-L*0.040)} ${f((g.hullTop+H)/2)})" text-anchor="middle" x="${f(-L*0.040)}" y="${f((g.hullTop+H)/2)}">高 ${fmt(H)} M</text>`;
    // 图号
    o += tx(L, H+H*0.60, s.id+' / SCALE 1:2000', fs*0.8,'s-text','end');
    return o;
  }

  function nice(n){
    const p=Math.pow(10,Math.floor(Math.log10(n)));
    const m=n/p;
    return (m<1.5?1:m<3.5?2:m<7.5?5:10)*p;
  }

  function defs(){ return ''; }

  function callouts(s,g){
    const L=s.L,H=s.H,deck=g.hullTop, y=-H*0.30, fs=L*0.0105;
    const items=[
      [0.156, deck-H*0.31, '舰桥 · BRIDGE'],
      [0.470, deck-H*0.095, '生态穹顶 · BIOSPHERE'],
      [0.656, deck-H*0.585, '中央塔 · SPIRE'],
      [0.800, deck-H*0.075, '机库 · HANGAR']
    ];
    let o='';
    items.forEach(([fx,fy,label])=>{
      const x=L*fx;
      o+=ln(x,y+6,x,fy,'s-detail');
      o+=ci(x,fy,H*0.010,'s-accent');
      o+=ln(x,y,x,y+6,'s-dim');
      o+=tx(x+6,y+3,label,fs,'s-text');
    });
    return o;
  }

  function render(s,opts){
    opts = opts||{};
    const mode = opts.mode||'line';
    const g = geo(s);
    const built = (B[s.id]||B['LSS-01'])(s,g) || {};
    const body = typeof built==='string'?built:built.body;
    const fr = frameOf(s,opts);
    let inner = '';
    if(!opts.plain){
      inner += defs();
      inner += ground(0, s.L, s.H, s.L*0.016);
      inner += annotations(s,g);
    }
    inner += body;
    if(opts.callouts && s.id==='LSS-01') inner += callouts(s,g);
    if(mode==='section') inner += sectionLayer(s,g,built.core || 0.45);
    if(mode==='tactical') inner += tacLayer(s,g,built.guns,built.masts);
    const vb = `${f(fr.x)} ${f(fr.y)} ${f(fr.w)} ${f(fr.h)}`;
    return `<svg class="plate-svg m-${mode}${opts.mini?' is-mini':''}" data-ship="${s.id}" style="--du:${f(Math.max(s.H*0.028,2.2))}" viewBox="${vb}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${s.name} 侧视图纸">${inner}</svg>`;
  }

  function renderGaia(){
    const s = {id:'GX-01', L:8500, H:980, name:'盖亚级 · 生态城塞母舰'};
    return render(s,{});
  }

  function renderMini(s){
    const g = geo(s);
    const built = (B[s.id]||B['LSS-01'])(s,g) || {};
    const body = typeof built==='string'?built:built.body;
    const fr = frameOf(s);
    // 去掉下边距，压扁外框以便并排比较
    const vb = `${f(fr.x)} ${f(-s.H*0.10)} ${f(fr.w)} ${f(s.H*1.12)}`;
    return `<svg class="plate-svg m-line is-mini" viewBox="${vb}" preserveAspectRatio="xMinYMid meet" aria-hidden="true">${body}</svg>`;
  }

  /* ─────────── 横剖面 ─────────── */
  function section(s){
    const C=ci, T=tx;
    const kind = s.bucket==='工业' || s.bucket==='中枢' ? 'city'
      : (s.bucket==='战斗' || s.bucket==='侦察' || s.bucket==='绝密') ? 'combat' : 'support';
    const fs=10, o=[];
    o.push(`<g>`);
    if(kind==='city'){
      // 外壳
      o.push(`<path class="s-body" d="M120,300 L120,120 Q120,66 176,66 L384,66 Q440,66 440,120 L440,300 Z"/>`);
      o.push(`<path class="s-line" d="M132,300 L132,124 Q132,80 178,80 L382,80 Q428,80 428,124 L428,300"/>`);
      // 穹顶
      o.push(`<path class="s-line" d="M206,66 A74,64 0 0 1 354,66"/>`);
      for(let i=1;i<6;i++) o.push(ln(206+i*24.6,66,206+i*24.6,66-56*Math.sin(i/6*Math.PI),'s-hair'));
      // 甲板
      [112,158,204,250].forEach(y=> o.push(ln(132,y,428,y,'s-hair')));
      // 舱室
      for(let i=0;i<6;i++) o.push(rc(146+i*46,206,34,36,'s-hair'));
      for(let i=0;i<4;i++) o.push(rc(150+i*66,120,48,30,'s-hair'));
      // 堆芯
      o.push(C(280,266,20,'s-accent'));
      o.push(C(280,266,10,'s-accent'));
      o.push(ln(280,246,280,232,'s-accent'));
      // 侧舱
      o.push(rc(140,158,34,36,'s-hair'));
      o.push(rc(386,158,34,36,'s-hair'));
      // 履带
      [130,330].forEach(x=>{
        o.push(rc(x,300,100,34,'s-body'));
        for(let i=0;i<4;i++) o.push(C(x+16+i*23,317,8,'s-detail'));
      });
      // 标注
      const lab=(x1,y1,x2,y2,t)=>{
        o.push(ln(x1,y1,x2,y2,'s-dim'));
        o.push(ln(x2,y2,x2+10,y2,'s-dim'));
        o.push(T(x2+14,y2+3,t,fs));
      };
      lab(280,20,280,4,'生态穹顶 · BIOSPHERE');
      lab(170,135,90,108,'指挥甲板');
      lab(170,172,90,172,'居住舱段');
      lab(170,222,90,240,'工业区');
      lab(300,266,470,266,'第四代堆芯');
      lab(180,317,90,330,'履带总成 ×4');
      // 尺寸
      o.push(ln(100,300,100,66,'s-dim'));
      o.push(ln(94,66,106,66,'s-dim'));
      o.push(ln(94,300,106,300,'s-dim'));
      o.push(T(78,186,'H 260 M',9,'s-text','middle').replace('<text','<text transform="rotate(-90 78 186)"'));
    } else if(kind==='combat'){
      o.push(`<path class="s-body" d="M160,300 L172,150 L226,86 L334,86 L388,150 L400,300 Z"/>`);
      o.push(`<path class="s-line" d="M176,300 L186,156 L232,100 L328,100 L374,156 L384,300"/>`);
      // 炮塔基座
      o.push(C(280,86,38,'s-line'));
      o.push(C(280,86,22,'s-hair'));
      o.push(ln(280,48,280,20,'s-accent'));
      // 甲板
      [130,176,222,262].forEach(y=> o.push(ln(150,y,410,y,'s-hair')));
      // 弹药库
      o.push(rc(246,190,68,50,'s-accent-f'));
      for(let i=0;i<4;i++) o.push(ln(250+i*16,194,250+i*16,236,'s-hair'));
      // 动力舱
      o.push(rc(320,196,54,40,'s-hair'));
      o.push(C(347,216,12,'s-hair'));
      // 履带
      [178,312].forEach(x=>{
        o.push(rc(x,300,70,32,'s-body'));
        for(let i=0;i<3;i++) o.push(C(x+12+i*22,316,7,'s-detail'));
      });
      const lab=(x1,y1,x2,y2,t)=>{
        o.push(ln(x1,y1,x2,y2,'s-dim'));
        o.push(ln(x2,y2,x2+10,y2,'s-dim'));
        o.push(T(x2+14,y2+3,t,fs));
      };
      lab(280,48,280,14,'主炮基座 / 380 MM');
      lab(314,215,446,215,'动力舱');
      lab(280,215,446,176,'弹药库 · 装甲隔舱');
      lab(210,150,90,120,'乘员甲板');
      lab(200,318,90,330,'履带总成');
      o.push(ln(140,300,140,86,'s-dim'));
      o.push(ln(134,86,146,86,'s-dim'));
      o.push(ln(134,300,146,300,'s-dim'));
    } else {
      o.push(`<path class="s-body" d="M120,300 L120,140 Q120,90 176,90 L384,90 Q440,90 440,140 L440,300 Z"/>`);
      o.push(`<path class="s-line" d="M134,300 L134,146 Q134,104 180,104 L380,104 Q426,104 426,146 L426,300"/>`);
      [140,184,228,266].forEach(y=> o.push(ln(134,y,426,y,'s-hair')));
      // 货舱格
      for(let i=0;i<5;i++)for(let j=0;j<2;j++) o.push(rc(146+i*56,148+j*40,46,32,'s-hair'));
      // 储罐
      o.push(C(180,258,20,'s-line'));
      o.push(C(232,258,20,'s-line'));
      o.push(C(284,258,20,'s-line'));
      // 履带
      [136,326].forEach(x=>{
        o.push(rc(x,300,98,32,'s-body'));
        for(let i=0;i<4;i++) o.push(C(x+14+i*24,316,7,'s-detail'));
      });
      const lab=(x1,y1,x2,y2,t)=>{
        o.push(ln(x1,y1,x2,y2,'s-dim'));
        o.push(ln(x2,y2,x2+10,y2,'s-dim'));
        o.push(T(x2+14,y2+3,t,fs));
      };
      lab(170,160,90,130,'标准任务舱');
      lab(180,258,90,270,'液氢 / 淡水储罐');
      lab(200,318,90,330,'履带总成');
    }
    o.push(`</g>`);
    // 图框
    o.push(T(24,24,'SECTION A–A · 中部横剖面',9));
    o.push(T(24,360,'CUT SCALE 1:500 · 结构示意，非施工依据',8));
    o.push(T(536,24,s.id,9,'s-text','end'));
    return `<svg class="plate-svg dia section-svg" viewBox="0 0 560 380" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${s.name} 横剖面">${o.join('')}</svg>`;
  }

  return {render, renderGaia, renderMini, section, geo};
})();

