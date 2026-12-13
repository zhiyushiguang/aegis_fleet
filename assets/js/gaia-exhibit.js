/* GX-01 / Exhibit interface. The app owns #gaiaStates; this module owns the interpretive layer. */
(function(){
  'use strict';
  const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
  const environments={auto:'随形态',desert:'废墟沙漠',ocean:'远洋浮航',settlement:'绿洲基地',orbit:'宇宙星辰'};
  const cameras={overall:'总览',bow:'舰艏',side:'舷侧',top:'俯瞰',stern:'舰艉'};
  const presentationDefaults={environment:'auto',animation:true,autoRotate:false,hotspots:true,exposure:1,quality:'balanced'};
  const root=window.GAIA_EXHIBIT_STATE={state:window.__gaiaState||'land',exploded:false,cutaway:false,focus:null,presentation:{...presentationDefaults}};
  const modes={land:'陆行态',sea:'浮航态',deploy:'展开态',star:'升空态'};
  const modeDescriptions={land:'在废墟与沙漠之间，观察承重底盘、层叠城域与各具地貌的生态分区。',sea:'来到开放海面，从舷侧观察浮航构型与舰体上方的城市轮廓。',deploy:'在绿洲基地展开母舰，观察居住、生态与工业区域如何沿舰体组织。',star:'以星空为背景，观察升空构型、推进总成与完整的城市天际线。'};
  const cards=[
    {id:'biosphere',no:'01',title:'九域生态',en:'BIOSPHERE DISTRICTS',tag:'生态',body:'森林、水域、湿地与农业景观共同构成生态分区。沿舰体观察各区的地貌、植被和采光结构：它们以不同的空间性格，组成一座可携带的故乡。',facts:['九大主生态区（设想）','92 km² 生态面积（设想）','900,000 人承载（设想）'],color:'moss'},
    {id:'habitat',no:'02',title:'层叠城域',en:'CIVIC ARCOLOGY',tag:'居住',body:'高层城域、低层街区与公共台地沿中央脊柱铺开。建筑群以密度、高度和轮廓区分彼此，桥梁与留白将居住空间连接到生态景观。',facts:['7 个独立城域','45 座主建筑 · 8 类轮廓','分层居住与公共空间'],color:'ivory'},
    {id:'core',no:'03',title:'双脊能源',en:'TWIN-SPINE POWER',tag:'动力',body:'能源脊柱串联主堆、冷却与分区配电的概念布局。分解与剖切视图用于阅读它们和城市层的空间关系，双路冗余仍属于世界观中的工程设想。',facts:['200 组第四代堆芯（设想）','双冗余配电脊（设想）','480,000 MW 装机（设想）'],color:'copper'},
    {id:'water',no:'04',title:'水与粮食',en:'WATER & FOOD CYCLE',tag:'循环',body:'水域、农田与储水结构连接生态区和居住区。开阔水面与种植纹理提示着这座城市的日常：饮水、食物，以及漫长迁徙中对循环利用的依赖。',facts:['12 组储水舱（设想）','多层种植系统（设想）','99.9% 循环效率（目标）'],color:'water'},
    {id:'mobility',no:'05',title:'分布式行走',en:'DISTRIBUTED MOBILITY',tag:'承重',body:'分布在舰体两侧的承重单元构成陆行底盘。切换形态，观察这些机械结构与整座城市的比例，以及底部空间在不同构型中的变化。',facts:['32 组履带单元（设想）','85% 磁悬浮载荷分担（设想）','12 km/h 陆行速度（设想）'],color:'steel'},
    {id:'harbour',no:'06',title:'舰内港与工业坞',en:'INTERNAL HARBOUR',tag:'连接',body:'港口与工业区域构成城市面向外界的边缘。舰艉视角更适合阅读坞口、结构框架与物流空间，想象物资、人员和小型舰艇在此交汇。',facts:['4 个内港（设想）','方舟级货运接口（规划）','舰队换装与维修（规划）'],color:'rust'},
    {id:'archive',no:'07',title:'文明档案库',en:'CIVILISATION VAULT',tag:'记忆',body:'装甲之内的档案区代表母舰携带的另一种尺度：种质、语言、图纸与迁徙记录。它保存的不是一座完美城市，而是让不同城市得以重新开始的材料。',facts:['12 万基因档案（规划）','4,500 年设计寿命（设想）','文明与种源保存（设想）'],color:'amber'},
    {id:'ascent',no:'08',title:'升空总成',en:'ASCENT ASSEMBLY',tag:'理论',body:'环形结构与推进总成构成升空态的视觉骨架。它们表达世界观中的远行愿景；星空场景呈现构型与尺度，不代表已经完成推进或跃迁的工程验证。',facts:['50 光年活动半径（设想）','6 组跃迁环（概念）','可行性等级 D（世界观）'],color:'violet'}
  ];
  const ui={info:false,help:false,presentation:false,camera:null,capturing:false,fullscreen:null,pending:false,saved:null,inert:[],placeholder:null};
  function dispatch(detail){document.dispatchEvent(new CustomEvent('aegis:gaia-view',{detail}));}
  function acceptPresentation(value){
    if(!value||typeof value!=='object')return;
    const p=root.presentation;
    if(Object.hasOwn(environments,value.environment))p.environment=value.environment;
    for(const key of ['animation','autoRotate','hotspots'])if(typeof value[key]==='boolean')p[key]=value[key];
    if(typeof value.exposure==='number'&&Number.isFinite(value.exposure))p.exposure=Math.max(.65,Math.min(1.6,value.exposure));
    if(['balanced','high'].includes(value.quality))p.quality=value.quality;
  }
  function readPresentation(){acceptPresentation(window.AEGIS_SCENE?.getGaiaPresentation?.());}
  function setPresentation(patch){
    const scene=window.AEGIS_SCENE;if(typeof scene?.setGaiaPresentation!=='function')return;
    const next={...root.presentation,...patch};
    if(Object.keys(presentationDefaults).every(key=>next[key]===root.presentation[key]))return;
    // Only direct user actions write to the scene. Event handlers below only read.
    const result=scene.setGaiaPresentation(next);acceptPresentation(next);acceptPresentation(result);readPresentation();updatePresentation();
  }
  function updatePresentation(){
    const el=$('#gaiaExhibitControls');if(!el?.firstElementChild)return;
    const p=root.presentation,available=!!window.AEGIS_SCENE?.isGaiaAvailable?.();
    el.querySelectorAll('[data-gx-presentation]').forEach(control=>{
      const key=control.dataset.gxPresentation;
      control.disabled=!available||typeof window.AEGIS_SCENE?.setGaiaPresentation!=='function';
      if(control.tagName==='BUTTON'){
        const active=p[key];control.classList.toggle('is-on',active);control.setAttribute('aria-pressed',String(active));
        if(key==='animation')control.querySelector('b').textContent=active?'动画播放中':'动画已暂停';
      }else control.value=String(p[key]);
    });
    el.querySelector('[data-gx-exposure-readout]').textContent=p.exposure.toFixed(2)+'×';
    el.querySelector('[data-gx-presentation-summary]').textContent=environments[p.environment]+' · '+(p.animation?'动态':'静止');
    el.querySelector('#gxPresentation').hidden=!ui.presentation;
    el.querySelector('[data-gx-panel="presentation"]').setAttribute('aria-expanded',String(ui.presentation));
    el.querySelectorAll('[data-gx-camera]').forEach(b=>{b.disabled=!available||typeof window.AEGIS_SCENE?.setGaiaCamera!=='function';b.setAttribute('aria-pressed',String(b.dataset.gxCamera===ui.camera));});
    const capture=el.querySelector('[data-gx-capture]');capture.disabled=!available||ui.capturing||typeof window.AEGIS_SCENE?.captureGaia!=='function';capture.textContent=ui.capturing?'正在截图…':'保存截图';
  }
  async function capture(){
    if(ui.capturing)return;ui.capturing=true;updatePresentation();
    const status=$('[data-gx-capture-status]');status.textContent='正在生成当前画面…';
    try{const result=await window.AEGIS_SCENE.captureGaia();status.textContent=result===false?'截图暂不可用，请重试。':'截图已生成。';}
    catch(_){status.textContent='截图未完成，请重试。';}
    finally{ui.capturing=false;updatePresentation();}
  }
  function syncZoom(){
    const el=$('#gaiaExhibitControls');if(!el?.firstElementChild)return;
    const available=!!window.AEGIS_SCENE?.isGaiaAvailable?.(),zoom=window.AEGIS_SCENE?.getGaiaZoom?.()||1,bounds=window.AEGIS_SCENE?.getGaiaZoomBounds?.()||{min:.34,max:2.3};
    el.querySelector('[data-gx-zoom-readout]').textContent=available?Math.round(100/zoom)+'%':'—';
    el.querySelectorAll('[data-gx-zoom]').forEach(b=>{b.disabled=!available||(b.dataset.gxZoom==='in'?zoom<=bounds.min+.00001:zoom>=bounds.max-.00001);});
    el.querySelectorAll('[data-gx-toggle],[data-gx-reset]').forEach(b=>b.disabled=!available);
    el.querySelector('[data-gx-unavailable]').hidden=available;
    readPresentation();updatePresentation();
  }
  function updateControls(){
    const el=$('#gaiaExhibitControls');if(!el?.firstElementChild)return;
    el.querySelector('[data-gx-state]').textContent=modes[root.state];
    el.querySelectorAll('[data-gx-state-button]').forEach(b=>{const active=b.dataset.gxStateButton===root.state;b.classList.toggle('is-on',active);b.setAttribute('aria-pressed',String(active));});
    el.querySelectorAll('[data-gx-toggle]').forEach(b=>{b.classList.toggle('is-on',root[b.dataset.gxToggle]);b.setAttribute('aria-pressed',String(root[b.dataset.gxToggle]));});
    el.querySelector('#gxSubsystem').value=root.focus||'';
    const card=cards.find(c=>c.id===root.focus),mode=window.FLEET?.gaia?.states.find(s=>s.id===root.state);
    el.querySelector('[data-gx-focus]').textContent=card?.title||'整体构型';
    el.querySelector('#gxInfo').innerHTML=`<span class="gx-kicker">${card?.en||mode?.en||'FULL ASSEMBLY'}</span><h4>${card?.title||modes[root.state]+' · 整体构型'}</h4><p>${card?.body||modeDescriptions[root.state]}</p>${card?'<ul>'+card.facts.map(f=>'<li>'+f+'</li>').join('')+'</ul>':''}<small>概念推演 · 数字为世界观设想，未经工程验证</small>`;
    for(const key of ['info','help']){const panel=el.querySelector(key==='info'?'#gxInfo':'#gxHelp');panel.hidden=!ui[key];el.querySelector('[data-gx-panel="'+key+'"]').setAttribute('aria-expanded',String(ui[key]));}
    syncZoom();
  }
  function selectFocus(id){
    if(id&&!cards.some(c=>c.id===id))return;root.focus=id||null;if(id){ui.info=true;ui.help=false;ui.presentation=false;}dispatch({focus:root.focus});updateControls();updateCards();
  }
  function selectState(state){
    if(!modes[state])return;const states=window.FLEET?.gaia?.states||[],index=states.findIndex(s=>s.id===state),button=$('#gaiaStates [data-gstate="'+index+'"]');
    if(button)button.click();else{root.state=state;window.__gaiaState=state;document.dispatchEvent(new CustomEvent('aegis:gaia',{detail:{state,index}}));}
  }

  function renderControls(){
    const el=$('#gaiaExhibitControls');if(!el)return;
    if(!el.firstElementChild){
      el.innerHTML=[
        '<div class="gx-control-heading"><span class="gx-kicker">构型与观察</span><span class="gx-state-pill" data-gx-state></span></div>',
        '<div class="gx-state-switch" role="group" aria-label="展馆形态">'+Object.entries(modes).map(([id,label])=>'<button type="button" data-gx-state-button="'+id+'" aria-pressed="false">'+label+'</button>').join('')+'</div>',
        '<div class="gx-control-row"><button type="button" class="gx-toggle" data-gx-toggle="exploded" aria-pressed="false"><i aria-hidden="true"></i><b>分解层</b></button><button type="button" class="gx-toggle" data-gx-toggle="cutaway" aria-pressed="false"><i aria-hidden="true"></i><b>剖切层</b></button><span class="gx-zoom-tools" role="group" aria-label="盖亚模型缩放"><button type="button" data-gx-zoom="out" aria-label="缩小盖亚模型">−</button><output data-gx-zoom-readout aria-label="当前缩放">100%</output><button type="button" data-gx-zoom="in" aria-label="放大盖亚模型">＋</button></span><button type="button" class="gx-reset" data-gx-reset>复位<span aria-hidden="true">↺</span></button></div>',
        '<div class="gx-focus-row"><label for="gxSubsystem">子系统</label><select id="gxSubsystem" aria-label="聚焦盖亚子系统"><option value="">整体构型</option>'+cards.map(c=>'<option value="'+c.id+'">'+c.no+' · '+c.title+'</option>').join('')+'</select><button type="button" data-gx-panel="info" aria-expanded="false" aria-controls="gxInfo">结构说明</button><button type="button" data-gx-panel="help" aria-expanded="false" aria-controls="gxHelp">操作帮助</button></div>',
        '<div class="gx-presentation-bar"><button type="button" class="gx-presentation-trigger" data-gx-panel="presentation" aria-expanded="false" aria-controls="gxPresentation"><span>展示设置</span><small data-gx-presentation-summary>随形态 · 动态</small><i aria-hidden="true">＋</i></button></div>',
        '<section id="gxPresentation" class="gx-presentation" aria-label="高级展示设置" hidden>',
          '<div class="gx-presentation-title"><span class="gx-kicker">PRESENTATION / 展示设置</span><button type="button" data-gx-panel="presentation" data-gx-panel-close aria-label="收起展示设置">×</button></div>',
          '<div class="gx-setting-grid"><label class="gx-field" for="gxEnvironment"><span>场景环境</span><select id="gxEnvironment" data-gx-presentation="environment">'+Object.entries(environments).map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('')+'</select></label><label class="gx-field" for="gxQuality"><span>渲染品质</span><select id="gxQuality" data-gx-presentation="quality"><option value="balanced">均衡</option><option value="high">高品质</option></select></label></div>',
          '<fieldset class="gx-camera-field"><legend>镜头预设</legend><div class="gx-camera-presets">'+Object.entries(cameras).map(([id,label])=>'<button type="button" data-gx-camera="'+id+'" aria-pressed="false">'+label+'</button>').join('')+'</div></fieldset>',
          '<div class="gx-presentation-toggles" role="group" aria-label="展示动态与标记"><button type="button" class="gx-toggle" data-gx-presentation="animation" aria-pressed="true"><i aria-hidden="true"></i><b>动画播放中</b></button><button type="button" class="gx-toggle" data-gx-presentation="autoRotate" aria-pressed="false"><i aria-hidden="true"></i><b>自动环绕</b></button><button type="button" class="gx-toggle" data-gx-presentation="hotspots" aria-pressed="true"><i aria-hidden="true"></i><b>热点显示</b></button></div>',
          '<label class="gx-exposure" for="gxExposure"><span>画面曝光 <output for="gxExposure" data-gx-exposure-readout>1.00×</output></span><input id="gxExposure" data-gx-presentation="exposure" type="range" min="0.65" max="1.6" step="0.01" value="1"><span class="gx-range-labels"><small>0.65 · 柔和</small><small>1.60 · 明亮</small></span></label>',
          '<div class="gx-capture-row"><p>动画仅控制盖亚展示。高品质更适合性能充足的设备。</p><button type="button" data-gx-capture>保存截图</button></div><p class="gx-capture-status" data-gx-capture-status role="status" aria-live="polite"></p>',
        '</section>',
        '<p class="gx-canvas-hint" id="gxCanvasHint">拖动旋转 · 滚轮 / 双指缩放 <span>· 当前焦点：<b data-gx-focus>整体构型</b></span></p>',
        '<p class="gx-unavailable" data-gx-unavailable role="status" hidden>当前设备无法开启 3D；形态说明和八个子系统档案仍可调阅。</p>',
        '<div class="gx-panels"><section class="gx-info-panel" id="gxInfo" aria-label="当前结构说明" tabindex="0" hidden></section><section class="gx-help-panel" id="gxHelp" aria-label="展馆操作帮助" tabindex="0" hidden><h4>从整体，走近每一座城域。</h4><p>鼠标拖动旋转，<kbd>Shift</kbd> + 拖动或右键拖动平移，滚轮缩放；触屏用单指旋转、双指捏合。缩放 100% 表示当前整体或子系统的适配视图。将指针移到画布外，即可滚动页面。画布获得焦点后，可用方向键旋转、加减键缩放、<kbd>Home</kbd> 复位。</p><p>四种形态改变母舰构型。“随形态”让环境跟随构型；也可在展示设置中单独选择废墟沙漠、远洋浮航、绿洲基地或宇宙星辰。五个镜头按钮可快速切换观察方向。</p><p>点选热点或子系统菜单聚焦，搭配分解、剖切阅读内部层次。关闭热点可获得干净画面，仍能通过菜单访问全部八个子系统。</p><p>动画播放与全舰模拟独立；暂停动画后仍可手动观察，自动环绕也可单独开关。曝光调节画面亮度，均衡品质适合移动设备。保存截图记录当前 3D 画面。</p><p>全屏保留当前视角与展示设置。按 <kbd>Esc</kbd> 或“退出全屏”返回，<kbd>Tab</kbd> 可依次访问控件。展示设置默认收起；打开后可在面板内滚动，收起可露出更多画面。</p></section></div>'
      ].join('');
      el.addEventListener('click',e=>{
        const b=e.target.closest('button');if(!b||b.disabled)return;
        if(b.hasAttribute('data-gx-state-button'))selectState(b.dataset.gxStateButton);
        else if(b.hasAttribute('data-gx-toggle')){const key=b.dataset.gxToggle;root[key]=!root[key];dispatch({[key]:root[key]});}
        else if(b.hasAttribute('data-gx-zoom'))window.AEGIS_SCENE?.zoomGaia?.(b.dataset.gxZoom==='in'?.85:1/.85);
        else if(b.hasAttribute('data-gx-reset')){root.focus=null;root.exploded=false;root.cutaway=false;ui.camera=null;window.AEGIS_SCENE?.resetGaia?.();dispatch({exploded:false,cutaway:false,reset:true});updateCards();}
        else if(b.hasAttribute('data-gx-presentation')){const key=b.dataset.gxPresentation;setPresentation({[key]:!root.presentation[key]});}
        else if(b.hasAttribute('data-gx-camera')){ui.camera=b.dataset.gxCamera;window.AEGIS_SCENE?.setGaiaCamera?.(ui.camera);}
        else if(b.hasAttribute('data-gx-capture'))capture();
        else if(b.hasAttribute('data-gx-panel')){
          const key=b.dataset.gxPanel;ui[key]=!ui[key];
          if(ui[key])for(const other of ['presentation','info','help'])if(other!==key)ui[other]=false;
          if(key==='presentation'&&!ui.presentation&&b.hasAttribute('data-gx-panel-close'))el.querySelector('.gx-presentation-trigger').focus({preventScroll:true});
        }
        updateControls();
      });
      el.querySelector('#gxSubsystem').addEventListener('change',e=>selectFocus(e.target.value));
      el.querySelectorAll('select[data-gx-presentation]').forEach(control=>control.addEventListener('change',e=>setPresentation({[e.target.dataset.gxPresentation]:e.target.value})));
      el.querySelector('#gxExposure').addEventListener('input',e=>setPresentation({exposure:Number(e.target.value)}));
    }
    updateControls();
  }
  function updateCards(){$$('[data-gx-card]').forEach(c=>c.classList.toggle('is-focus',c.dataset.gxCard===root.focus));}
  function renderCards(){
    const el=$('#gaiaSubsystems');if(!el)return;if(el.firstElementChild){updateCards();return;}
    el.innerHTML=`<div class="gx-subsystem-head"><div><span class="gx-kicker">SYSTEM INDEX / 08 SUBSYSTEMS</span><h3>不同生态，不同城域，同一座故乡。</h3></div><p>从九域生态到工业港口，沿八个子系统阅读盖亚的城市层次。选择卡片可聚焦模型；档案中的数字属于世界观设想。</p></div><div class="gx-card-grid">${cards.map(c=>`<article class="gx-card gx-card-${c.color}${root.focus===c.id?' is-focus':''}" data-gx-card="${c.id}"><div class="gx-card-top"><span>${c.no} / ${c.tag}</span><button type="button" data-gaia-focus="${c.id}" aria-label="聚焦${c.title}">↗</button></div><h4>${c.title}</h4><span class="gx-card-en">${c.en}</span><p>${c.body}</p><ul>${c.facts.map(f=>`<li>${f}</li>`).join('')}</ul><button type="button" class="gx-card-focus" data-gaia-focus="${c.id}">在模型中聚焦 <span>→</span></button></article>`).join('')}</div>`;
    el.addEventListener('click',e=>{const b=e.target.closest('[data-gaia-focus]');if(b)selectFocus(b.dataset.gaiaFocus);});
  }
  function renderScale(){
    const el=$('#gaiaScaleStudy');if(!el)return;
    const rows=[['盖亚级','GX-01 · THEORETICAL',8500,'#b36d4d'],['擎苍','LSN-17 · ACTIVE',2200,'#8f9484'],['方舟','LSS-01 · ACTIVE',1208,'#879f91'],['移动城市','CITY UNIT · REFERENCE',100,'#c9ae7d']];
    const max=8500,w=720,left=160,scale=580/max;
    el.innerHTML=`<div class="gx-scale-heading"><div><span class="gx-kicker">A MATTER OF SCALE / 1 : 1</span><h3>把 8,500 米画在同一张纸上。</h3></div><p>长度按真实比例；高度在此处压缩为便于阅读的侧影。盖亚仍是纸面上的最大假设，方舟仍是现实舰队里最大的生活单位。</p></div><div class="gx-scale-wrap"><svg class="gx-scale-svg" viewBox="0 0 900 330" role="img" aria-label="盖亚、擎苍、方舟和一百米城市单元的长度比例对照"><defs><pattern id="gxScaleGrid" width="45" height="45" patternUnits="userSpaceOnUse"><path d="M45 0H0V45" fill="none" stroke="#7b817b" stroke-width=".5" opacity=".2"/></pattern></defs><rect x="0" y="0" width="900" height="330" fill="url(#gxScaleGrid)"/>${rows.map((r,i)=>{const y=59+i*67,len=Math.max(7,r[2]*scale),h=i===0?28:i===1?20:i===2?15:10;return `<g class="gx-scale-row"><text x="24" y="${y+5}">${r[0]}</text><text x="24" y="${y+19}" class="gx-scale-en">${r[1]}</text><path d="M${left} ${y+2}h${len}" stroke="${r[3]}" stroke-width="${h}" stroke-linecap="square"/><path d="M${left} ${y+2}v${h/2+2}M${left+len} ${y+2}v${h/2+2}" stroke="#252b28" stroke-width="1" opacity=".55"/><text x="${Math.min(865,left+len+13)}" y="${y+6}" class="gx-scale-value">${r[2].toLocaleString()} M</text></g>`}).join('')}<path d="M${left} 300h${580}" stroke="#586159"/><path d="M${left} 294v12m${580/2} 0v-12m580 0v12" stroke="#586159"/><text x="${left}" y="319">0</text><text x="${left+290}" y="319" text-anchor="middle">4,250</text><text x="${left+580}" y="319" text-anchor="end">8,500 M</text></svg></div><div class="gx-scale-note"><span><i class="gx-legend-theory"></i>理论构型</span><span><i class="gx-legend-active"></i>现役舰艇</span><span>比例仅比较长度 · 非施工图</span></div>`;
  }
  function updateFullscreenButton(){
    const b=$('[data-gx-fullscreen]');if(!b)return;
    b.setAttribute('aria-pressed',String(!!ui.fullscreen));b.setAttribute('aria-label',ui.fullscreen?'退出盖亚全屏展馆':'全屏展示盖亚展馆');b.querySelector('[data-gx-fullscreen-label]').textContent=ui.fullscreen?'退出全屏':'全屏展示';
  }
  function isolateViewer(owner){
    for(let node=owner;node&&node!==document.body;node=node.parentElement){for(const sibling of node.parentElement.children){if(sibling!==node&&sibling instanceof HTMLElement){ui.inert.push({node:sibling,value:sibling.inert});sibling.inert=true;}}}
  }
  function activateFullscreen(mode){
    if(ui.fullscreen)return;const owner=$('#gaiaViewer');if(!owner)return;
    ui.fullscreen=mode;
    if(mode==='fallback'){ui.placeholder=document.createComment('gaia-viewer-position');owner.before(ui.placeholder);document.body.appendChild(owner);}
    owner.classList.add('is-fullscreen');owner.dataset.fullscreen=mode;owner.setAttribute('role','dialog');owner.setAttribute('aria-modal','true');
    document.documentElement.style.overflow='hidden';document.body.style.overflow='hidden';isolateViewer(owner);updateFullscreenButton();$('#gaiaScene')?.focus({preventScroll:true});
  }
  function deactivateFullscreen(){
    if(!ui.fullscreen)return;const owner=$('#gaiaViewer'),saved=ui.saved;ui.fullscreen=null;
    for(const row of ui.inert)row.node.inert=row.value;ui.inert=[];
    if(owner){owner.classList.remove('is-fullscreen');delete owner.dataset.fullscreen;owner.setAttribute('role','region');owner.removeAttribute('aria-modal');if(ui.placeholder){ui.placeholder.replaceWith(owner);ui.placeholder=null;}}
    if(saved){document.documentElement.style.overflow=saved.htmlOverflow;document.body.style.overflow=saved.bodyOverflow;}
    updateFullscreenButton();
    requestAnimationFrame(()=>{if(ui.fullscreen||!saved)return;if(saved.focus?.isConnected)saved.focus.focus({preventScroll:true});window.scrollTo({left:saved.x,top:saved.y,behavior:'instant'});ui.saved=null;});
  }
  async function enterFullscreen(){
    if(ui.fullscreen||ui.pending)return;const owner=$('#gaiaViewer');if(!owner)return;ui.pending=true;
    ui.saved={x:scrollX,y:scrollY,focus:document.activeElement,htmlOverflow:document.documentElement.style.overflow,bodyOverflow:document.body.style.overflow};
    try{if(owner.requestFullscreen&&document.fullscreenEnabled!==false){await owner.requestFullscreen();if(document.fullscreenElement===owner)activateFullscreen('native');else activateFullscreen('fallback');}else activateFullscreen('fallback');}
    catch(_){activateFullscreen('fallback');}finally{ui.pending=false;}
  }
  async function exitFullscreen(){
    if(!ui.fullscreen)return;
    if(document.fullscreenElement===$('#gaiaViewer')){try{await document.exitFullscreen();}catch(_){return;}if(!document.fullscreenElement)deactivateFullscreen();}else deactivateFullscreen();
  }
  function bindFullscreen(){
    $('[data-gx-fullscreen]')?.addEventListener('click',()=>ui.fullscreen?exitFullscreen():enterFullscreen());
    document.addEventListener('fullscreenchange',()=>{if(document.fullscreenElement===$('#gaiaViewer'))activateFullscreen('native');else if(ui.fullscreen==='native')deactivateFullscreen();});
    document.addEventListener('keydown',e=>{
      if(!ui.fullscreen)return;
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();exitFullscreen();return;}
      if(e.key!=='Tab')return;
      const owner=$('#gaiaViewer'),targets=Array.from(owner.querySelectorAll('button,select,input,textarea,a[href],summary,[tabindex]')).filter(n=>!n.disabled&&n.tabIndex>=0&&!n.closest('[hidden]')&&n.getClientRects().length),first=targets[0],last=targets[targets.length-1];
      if(!first)return;
      if(e.shiftKey&&(document.activeElement===first||!owner.contains(document.activeElement))){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&(document.activeElement===last||!owner.contains(document.activeElement))){e.preventDefault();first.focus();}
    },true);
  }
  function render(){renderControls();renderCards();if(!$('#gaiaScaleStudy')?.firstElementChild)renderScale();}
  document.addEventListener('aegis:gaia',e=>{if(e.detail?.state&&modes[e.detail.state]){root.state=e.detail.state;updateControls();}});
  document.addEventListener('aegis:gaia-view',e=>{const d=e.detail||{};for(const key of ['state','exploded','cutaway','focus'])if(Object.prototype.hasOwnProperty.call(d,key))root[key]=key==='focus'?(d[key]==='all'?null:d[key]):d[key];updateControls();updateCards();});
  document.addEventListener('aegis:gaia-focus',e=>{root.focus=e.detail?.id||null;updateControls();updateCards();});
  document.addEventListener('aegis:gaia-camera',e=>{ui.camera=e.detail?.preset||null;syncZoom();});
  document.addEventListener('aegis:gaia-presentation',e=>{acceptPresentation(e.detail?.presentation||e.detail);updatePresentation();});
  document.addEventListener('aegis:scene-error',()=>updateControls());
  window.GAIA_EXHIBIT={state:root,cards,render,focus:selectFocus,setState:selectState,enterFullscreen,exitFullscreen,setRoot(modelRoot){window.GAIA_EXHIBIT.root3d=modelRoot;return modelRoot;},getState:()=>({...root,presentation:{...root.presentation},fullscreen:ui.fullscreen})};
  function init(){render();bindFullscreen();}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
window.__gxload='done';