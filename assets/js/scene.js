/* AEGIS Rev.E / three coordinated local 3D renderers, one shared expedition clock. */
(function(){
 'use strict';
 const T=window.THREE,SIM=window.FLEET_SIM,MODELS=window.LANDSHIP_MODELS,GAIA=window.GAIA_MODEL,ships=window.FLEET.ships;
 if(!T||!SIM||!MODELS){document.dispatchEvent(new CustomEvent('aegis:scene-error',{detail:{reason:'A local WebGL or hull renderer is unavailable.'}}));return;}
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,still=new URLSearchParams(location.search).get('static')==='1',clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const frameInterval=1000/60;
  const scenes=[],shared={geometry:{},material:{}},gaiaZoomBounds={min:.22,max:3.2};let time=0,last=0,lastFrame=0,hidden=document.hidden;
 const surf=(id,color,rough=.8,metal=.13,extra={})=>shared.material[id]||(shared.material[id]=new T.MeshStandardMaterial({color,roughness:rough,metalness:metal,...extra}));
 const groundMat=surf('ground',0x9d9179,1,0),metalMat=surf('ridge',0x706e58,1,0);if(window.AEGIS_MATERIALS){AEGIS_MATERIALS.apply(groundMat,'ground');AEGIS_MATERIALS.apply(metalMat,'rock');}
 const theme={day:{top:0x829b9b,low:0xd9d2b7,fog:0xbfb697,sun:0xffeed0,power:3,exposure:1.32,density:.0035},dusk:{top:0x71847d,low:0xc7ac85,fog:0xad9d7e,sun:0xffd59a,power:3.2,exposure:1.2,density:.0045},night:{top:0x0a1a2a,low:0x455353,fog:0x253a3a,sun:0x7895aa,power:.45,exposure:.98,density:.0055},storm:{top:0x42514c,low:0x958c70,fog:0x8a866f,sun:0xd2c09d,power:1.3,exposure:1.03,density:.009}};
 const rand=(seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;})(2187);
 function fallback(el,label){if(el){el.innerHTML='<div class="convoy-fallback">'+label+'<br>当前浏览器无法开启 3D。地图、船型图纸及档案仍可用。</div>';}}
 function sky(scene){
  const shader=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{top:{value:new T.Color(0x71847d)},bottom:{value:new T.Color(0xc7ac85)},sun:{value:new T.Vector3(-.55,.34,-.7).normalize()},night:{value:0}},vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 v;uniform vec3 top,bottom,sun;uniform float night;void main(){vec3 n=normalize(v);float h=pow(max(0.,n.y),.62);vec3 c=mix(bottom,top,h);float glow=pow(max(dot(n,sun),0.),20.);c+=vec3(.22,.12,.045)*glow*(1.-night);float disc=smoothstep(.9992,.9997,dot(n,sun));c=mix(c,vec3(1.,.9,.72),disc*(1.-night));float stars=step(.99915,fract(sin(dot(floor(n.xz*270.),vec2(39.19,79.7)))*13897.14))*step(.25,n.y);c+=stars*night*.8;gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}'});
  const mesh=new T.Mesh(new T.SphereGeometry(900,24,14),shader);scene.add(mesh);return {mesh,shader};
 }
function heroGroundY(x,z){return Math.sin(x*.017+z*.02)*2+Math.sin(z*.07)*.65;}
  const heroRoadY=heroGroundY(6,0);
  function heroSurfaceY(x,z){
    const edge=Math.max(0,Math.min(1,(Math.abs(z)-5.8)/2.6));
    const smooth=edge*edge*(3-2*edge);
    return heroRoadY*(1-smooth)+heroGroundY(x,z)*smooth;
  }
  function floor(type){const g=new T.PlaneGeometry(type==='hero'?700:180,700,type==='hero'?48:1,48);g.rotateX(-Math.PI/2);const a=g.attributes.position;for(let i=0;i<a.count;i++){const x=a.getX(i),z=a.getZ(i);a.setY(i,type==='hero'?heroSurfaceY(x,z):-.02);}g.computeVertexNormals();const mat=groundMat.clone();for(const key of ['map','normalMap','roughnessMap'])if(mat[key]){mat[key]=mat[key].clone();mat[key].repeat.set(type==='hero'?70:28,70);}const m=new T.Mesh(g,mat);m.receiveShadow=true;return m;}
 function ridges(scene){const b=new T.InstancedMesh(shared.geometry.cone||(shared.geometry.cone=new T.ConeGeometry(.5,1,6)),metalMat,75),o=new T.Object3D();for(let i=0;i<b.count;i++){const a=i/75*Math.PI*2,r=275+rand()*180;o.position.set(Math.cos(a)*r,-7+rand()*4,Math.sin(a)*r);o.rotation.y=rand()*Math.PI;o.scale.set(20+rand()*45,12+rand()*25,22+rand()*38);o.updateMatrix();b.setMatrixAt(i,o.matrix);}b.receiveShadow=true;scene.add(b);}
 function heroDetails(scene){
   const rockMat=surf('pebbles',0x958a72,1,0);if(window.AEGIS_MATERIALS)AEGIS_MATERIALS.apply(rockMat,'rock');
   const rocks=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),rockMat,190),o=new T.Object3D();
   for(let i=0;i<190;i++){const x=(rand()-.5)*180,z=(i%2?1:-1)*(8+rand()*68),r=.18+rand()*.85;o.position.set(x,heroSurfaceY(x,z)+r*.14,z);o.rotation.set(rand(),rand()*6,rand());o.scale.set(r*1.6,r*.48,r);o.updateMatrix();rocks.setMatrixAt(i,o.matrix);}rocks.receiveShadow=true;rocks.castShadow=true;scene.add(rocks);
   const marks=new T.InstancedMesh(new T.BoxGeometry(1,1,1),surf('track-marks',0x746d59,1,0),180);
   for(let i=0;i<180;i++){o.position.set(-85+Math.floor(i/2)*2,heroRoadY+.008,i%2?3.3:-3.3);o.rotation.set(0,0,0);o.scale.set(1.3,.014,.42+rand()*.15);o.updateMatrix();marks.setMatrixAt(i,o.matrix);}marks.receiveShadow=true;scene.add(marks);
  }
  function contact(){const cv=document.createElement('canvas');cv.width=cv.height=128;const c=cv.getContext('2d'),g=c.createRadialGradient(64,64,5,64,64,64);g.addColorStop(0,'#0b110d99');g.addColorStop(.55,'#10150d44');g.addColorStop(1,'#10150d00');c.fillStyle=g;c.fillRect(0,0,128,128);const m=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:new T.CanvasTexture(cv),transparent:true,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.y=.012;return m;}
 function create(id,type){
  const mount=document.getElementById(id);if(!mount)return null;let renderer;
  try{renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});}catch(e){fallback(mount,'3D 图像暂不可用。');return null;}
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,type==='hero'?1.5:1.25));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=type==='fleet'?1.38:1.23;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.domElement.setAttribute('aria-hidden','true');mount.appendChild(renderer.domElement);
  const scene=new T.Scene(),bg=new T.Color(type==='hero'?0xb1a080:0x29392e);scene.background=bg;if(window.AEGIS_MATERIALS)scene.environment=AEGIS_MATERIALS.environment();scene.fog=new T.FogExp2(bg,type==='hero'?.005:type==='fleet'?.014:.016);
  const hemi=new T.HemisphereLight(0xe5e6d3,0x494331,type==='hero'?1.7:2),sun=new T.DirectionalLight(0xffd79e,type==='hero'?3.6:2.7);hemi.name='ambience';sun.name='key';scene.add(hemi);sun.position.set(-18,26,20);sun.castShadow=true;sun.shadow.mapSize.set(type==='hero'?1536:1024,type==='hero'?1536:1024);Object.assign(sun.shadow.camera,{left:-32,right:32,top:30,bottom:-25,near:1,far:110});sun.shadow.normalBias=.08;sun.shadow.bias=-.00035;scene.add(sun);const fill=new T.DirectionalLight(0xb9c8b4,.55);fill.position.set(15,12,-18);scene.add(fill);
  const cam=new T.PerspectiveCamera(type==='hero'?35:type==='gaia'?33:35,1,.1,1250);const v={id,type,mount,renderer,scene,camera:cam,hemi,sun,fill,visible:false,frames:0,dirty:true,weather:'dusk',model:null,models:[],yaw:.8,pitch:.42,targetYaw:.8,targetPitch:.42,zoom:1,drag:false,free:false,focusPoint:new T.Vector3(),lastT:0};
  if(type==='hero'){const skyData=sky(scene);v.sky=skyData;v.floor=floor('hero');scene.add(v.floor);ridges(scene);heroDetails(scene);v.shadow=contact();scene.add(v.shadow);v.base=MODELS.build('LSS-01',{lod:'high'});v.base.scale.setScalar(1.2);v.base.position.set(6,heroRoadY+.035,0);scene.add(v.base);for(const id of ['LSR-03','LST-07','LSC-05']){const m=MODELS.build(id,{lod:'low'});const s=ships.find(x=>x.id===id),scale=s.L/100/(m.userData.length||20);m.scale.setScalar(scale);const g=new T.Group();g.add(m);g.userData.ship=id;v.models.push(g);scene.add(g);} }
  if(type==='fleet'){v.floor=floor('plain');scene.add(v.floor);v.shadow=contact();scene.add(v.shadow);v.model=MODELS.build(window.AEGIS?.current()||'LSS-01',{lod:'high'});scene.add(v.model);setTimeout(()=>document.dispatchEvent(new CustomEvent('aegis:model-ready',{detail:{id:v.model.userData.s.id,hasGun:v.model.userData.dynamic.guns.length>0}})),0);}
   if(type==='gaia'){
    if(!GAIA){fallback(mount,'盖亚模型尚未载入。');renderer.dispose();return null;}
    v.model=GAIA.build();scene.add(v.model);
    v.optics=window.GAIA_OPTICS?.create(renderer);v.pitch=v.targetPitch=.248;v.yaw=v.targetYaw=.97;
    v.paint=()=>{if(v.optics){v.metrics=v.optics.render(scene,cam,{...GAIA.getAnimationState(v.model),quality:v.presentation.quality});}else renderer.render(scene,cam);};
    v.presentation={environment:'auto',animation:true,autoRotate:false,hotspots:true,exposure:1,quality:'balanced'};
    v.pan=new T.Vector3();v.clock=0;v.renderTimes=[];v.frameIntervals=[];v.renderAt=null;
    v.environment=window.GAIA_ENVIRONMENT?.create({scene,renderer,camera:cam,hemi,sun,fill});
    v.effects=window.GAIA_EFFECTS?.create(v.model);
    v.glowMaterials=[];
    v.model.traverse(o=>{if(o.isMesh&&o.material?.emissive&&o.material.emissiveIntensity>.25&&o.material.emissiveIntensity<8&&!v.glowMaterials.some(r=>r.m===o.material))v.glowMaterials.push({m:o.material,base:o.material.emissiveIntensity});});
    v.hotspots=document.createElement('div');v.hotspots.className='gaia-hotspot-layer';v.hotspots.setAttribute('aria-label','盖亚模型结构热点');mount.appendChild(v.hotspots);v.hotspotButtons=[];
    GAIA.getState(v.model).hotspots.forEach(h=>{const button=document.createElement('button');button.type='button';button.className='gaia-focus-point';button.dataset.gaiaFocus=h.id;button.textContent=h.title;button.dataset.marker=String(v.hotspotButtons.length+1).padStart(2,'0');button.dataset.caption=h.title;button.setAttribute('aria-label','聚焦'+h.title);button.addEventListener('click',()=>focusGaia(h.id));v.hotspots.appendChild(button);v.hotspotButtons.push({button,id:h.id});});
   }
  const resize=()=>{const r=mount.getBoundingClientRect();if(!r.width||!r.height)return;renderer.setSize(r.width,r.height,false);cam.aspect=r.width/r.height;cam.updateProjectionMatrix();v.mobile=r.width<640;position(v,0);v.dirty=true;};
  new ResizeObserver(resize).observe(mount);resize();new IntersectionObserver(([e])=>{v.visible=e.isIntersecting;v.dirty=true;},{rootMargin:'100px'}).observe(mount);
  if(type!=='hero'){if(type==='gaia')bindGaiaInput(v);else bindDrag(v);}
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();v.visible=false;v.available=false;fallback(mount,'3D 渲染暂停；刷新即可重新初始化。');document.dispatchEvent(new CustomEvent('aegis:scene-error',{detail:{type:v.type,reason:'WebGL context lost'}}));});scenes.push(v);return v;
 }
 function bindDrag(v){
   let x0=0,y0=0,dist=0,pointer=null;
   const end=e=>{if(e&&pointer!==e.pointerId)return;if(pointer!==null&&v.mount.hasPointerCapture(pointer))v.mount.releasePointerCapture(pointer);pointer=null;v.drag=false;};
   v.mount.style.touchAction='none';
   v.mount.addEventListener('pointerdown',e=>{if(e.button!==0||pointer!==null||e.target.closest('button,input'))return;e.preventDefault();pointer=e.pointerId;v.drag=true;dist=0;x0=e.clientX;y0=e.clientY;v.mount.focus({preventScroll:true});v.mount.setPointerCapture(e.pointerId);});
   v.mount.addEventListener('pointermove',e=>{if(!v.drag||pointer!==e.pointerId)return;const dx=e.clientX-x0,dy=e.clientY-y0;dist+=Math.abs(dx)+Math.abs(dy);if(dist>4){v.free=true;v.targetYaw-=dx*.006;v.targetPitch=clamp(v.targetPitch+dy*.004,.08,1.35);v.dirty=true;}x0=e.clientX;y0=e.clientY;});
   v.mount.addEventListener('pointerup',end);v.mount.addEventListener('pointercancel',end);v.mount.addEventListener('lostpointercapture',()=>{pointer=null;v.drag=false;});window.addEventListener('blur',()=>end());
   v.mount.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();v.zoom=clamp(v.zoom+e.deltaY*.001,.56,2.3);v.free=true;v.dirty=true;},{passive:false});
   v.mount.addEventListener('dblclick',()=>reset(v));
   v.mount.addEventListener('keydown',e=>{if(['Home','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-'].indexOf(e.key)<0)return;e.preventDefault();e.stopPropagation();if(e.key==='Home'){reset(v);return;}if(e.key==='ArrowLeft')v.targetYaw-=.15;if(e.key==='ArrowRight')v.targetYaw+=.15;if(e.key==='ArrowUp')v.targetPitch=clamp(v.targetPitch+.1,.08,1.35);if(e.key==='ArrowDown')v.targetPitch=clamp(v.targetPitch-.1,.08,1.35);if(e.key==='+'||e.key==='=')v.zoom=clamp(v.zoom-.08,.56,2.3);if(e.key==='-')v.zoom=clamp(v.zoom+.08,.56,2.3);v.free=true;v.dirty=true;});
  }
  // Gaia has its own input surface: ordinary wheel and two-pointer pinch share
  // the same bounded camera distance as focus, buttons and keyboard commands.
  function gaiaBaseDistance(v){
    const aspect=Math.max(.25,v.camera.aspect||1),halfV=v.camera.fov*Math.PI/360,halfH=Math.atan(Math.tan(halfV)*aspect);
    if(v.focusId)return Math.max(2,v.focusRadius||4)/Math.sin(Math.min(halfV,halfH))*1.12;
    return Math.max(39,77/aspect+4);
  }
  function emitGaiaCamera(v,source,preset=null){if(v)document.dispatchEvent(new CustomEvent('aegis:gaia-camera',{detail:{zoom:v.zoom,focus:v.focusId||null,min:gaiaZoomBounds.min,max:gaiaZoomBounds.max,source,preset}}));}
  function setGaiaZoom(v,value,source){
    if(!v||!Number.isFinite(value))return 1;
    const next=clamp(value,gaiaZoomBounds.min,gaiaZoomBounds.max),changed=Math.abs(next-v.zoom)>.000001;
    v.zoom=next;v.free=true;v.dirty=true;if(changed)emitGaiaCamera(v,source);return v.zoom;
  }
  function bindGaiaInput(v){
    const points=new Map(),canvas=v.renderer.domElement;let pinch=0,travel=0;
    const distance=()=>{const a=Array.from(points.values());return a.length>1?Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y):0;};
    const surface=e=>e.target===canvas||e.target===v.mount;
    const clear=e=>{
      if(e){points.delete(e.pointerId);if(v.mount.hasPointerCapture(e.pointerId))v.mount.releasePointerCapture(e.pointerId);}else{for(const id of points.keys())if(v.mount.hasPointerCapture(id))v.mount.releasePointerCapture(id);points.clear();}
      pinch=distance();travel=0;v.drag=points.size>0;
    };
    v.mount.style.touchAction='none';
    v.mount.addEventListener('pointerdown',e=>{
      if(![0,2].includes(e.button)||!surface(e))return;e.preventDefault();points.set(e.pointerId,{x:e.clientX,y:e.clientY,pan:e.button===2||e.shiftKey});travel=0;pinch=distance();v.drag=true;v.mount.focus({preventScroll:true});v.mount.setPointerCapture(e.pointerId);
    });
    v.mount.addEventListener('pointermove',e=>{
      const before=points.get(e.pointerId);if(!before)return;e.preventDefault();const dx=e.clientX-before.x,dy=e.clientY-before.y;points.set(e.pointerId,{x:e.clientX,y:e.clientY,pan:before.pan});
       if(points.size>1){const next=distance();if(pinch>0&&next>0)setGaiaZoom(v,v.zoom*pinch/next,'pinch');pinch=next;return;}
      if(before.pan){const scale=gaiaBaseDistance(v)*v.zoom*.0015,right=new T.Vector3(1,0,0).applyQuaternion(v.camera.quaternion),up=new T.Vector3(0,1,0).applyQuaternion(v.camera.quaternion);v.pan.addScaledVector(right,-dx*scale).addScaledVector(up,dy*scale);v.pan.clampLength(0,50);v.dirty=true;return;}
       travel+=Math.abs(dx)+Math.abs(dy);if(travel>4){v.targetYaw-=dx*.006;v.targetPitch=clamp(v.targetPitch+dy*.004,.08,1.35);v.free=true;v.dirty=true;}
    });
    v.mount.addEventListener('pointerup',clear);v.mount.addEventListener('pointercancel',clear);v.mount.addEventListener('lostpointercapture',e=>{points.delete(e.pointerId);pinch=distance();v.drag=points.size>0;});window.addEventListener('blur',()=>clear());
    v.mount.addEventListener('wheel',e=>{
      const hotspotLayer=e.target.closest?.('.gaia-hotspot-layer');
      if((!surface(e)&&hotspotLayer!==v.hotspots)||!e.deltaY)return;
      const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?v.mount.clientHeight:1);
      e.preventDefault();setGaiaZoom(v,v.zoom*Math.exp(clamp(pixels,-360,360)*.0018),'wheel');
    },{passive:false});
    v.mount.addEventListener('contextmenu',e=>e.preventDefault());
     v.mount.addEventListener('dblclick',e=>{if(surface(e))reset(v);});
    v.mount.addEventListener('keydown',e=>{
      if(e.target!==v.mount||!['Home','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-'].includes(e.key))return;e.preventDefault();e.stopPropagation();
      if(e.key==='Home'){reset(v);return;}
      if(e.key==='+'||e.key==='='||e.key==='-'){setGaiaZoom(v,v.zoom*(e.key==='-'?1/.85:.85),'keyboard');return;}
      if(e.key==='ArrowLeft')v.targetYaw-=.15;if(e.key==='ArrowRight')v.targetYaw+=.15;
      if(e.key==='ArrowUp')v.targetPitch=clamp(v.targetPitch+.1,.08,1.35);if(e.key==='ArrowDown')v.targetPitch=clamp(v.targetPitch-.1,.08,1.35);v.free=true;v.dirty=true;
    });
  }
  const hero=create('heroScene','hero'),fleet=create('fleetScene','fleet'),gaia=create('gaiaScene','gaia');
 function position(v,t,dt=.016){
   if(v.type!=='hero'){const ease=reduced||still?1:1-Math.exp(-Math.max(0,dt||0)*8.6);v.yaw+=(v.targetYaw-v.yaw)*ease;v.pitch+=(v.targetPitch-v.pitch)*ease;}
  if(v.type==='hero'){if(v.mobile){v.camera.position.set(28,18,37);v.camera.lookAt(4,4,0);}else{v.camera.position.set(19+Math.sin(t*.025)*.4,11,27);v.camera.lookAt(0,3.8,0);}return;}
  if(v.type==='fleet'){const l=v.model.userData.length||22,d=(v.mobile?1.22:1)*25*v.zoom;v.camera.position.set(Math.cos(v.yaw)*Math.cos(v.pitch)*d,Math.sin(v.pitch)*d+l*.13,Math.sin(v.yaw)*Math.cos(v.pitch)*d);v.camera.lookAt(0,(v.model.userData.height||3)*.48,0);return;}
  if(v.type==='gaia'){
    // Aspect changes preserve the user's zoom ratio and orbit. Overall framing
    // grows with the silhouette; subsystem framing never inherits that spread.
    const gs=GAIA.getAnimationState(v.model),spread=v.focusId?1:1+gs.deploy*.12+gs.sea*.035+gs.star*.16+gs.explode*.17+Math.max(0,v.pitch-.52)*.22;
    const d=gaiaBaseDistance(v)*v.zoom*spread,target=v.focusPoint.clone();
    if(!v.focusId)target.y=4+(v.stateLift||0)+gs.explode*2;target.add(v.pan||new T.Vector3());
    v.camera.position.copy(target).add(new T.Vector3(Math.cos(v.yaw)*Math.cos(v.pitch)*d,Math.sin(v.pitch)*d,Math.sin(v.yaw)*Math.cos(v.pitch)*d));v.camera.lookAt(target);return;
  }
 }
 function updateGaiaHotspots(v){
   if(!v.hotspotButtons)return;v.hotspots.hidden=!v.presentation.hotspots;if(!v.presentation.hotspots)return;
   v.camera.updateMatrixWorld();v.model.updateMatrixWorld(true);
   const W=v.mount.clientWidth,H=v.mount.clientHeight,placed=[],point=new T.Vector3();
   const rows=GAIA.getState(v.model).hotspots.map(h=>({h,row:v.hotspotButtons.find(a=>a.id===h.id)}));
   rows.sort((a,b)=>Number(b.h.id===v.focusId)-Number(a.h.id===v.focusId));
   for(const {h,row} of rows){
    if(!row)continue;point.fromArray(h.worldPosition).project(v.camera);
    const inside=point.z>-1&&point.z<1&&Math.abs(point.x)<.97&&Math.abs(point.y)<.95;
    row.button.hidden=!inside;if(!inside)continue;
    const w=44,hh=44,cx=(point.x*.5+.5)*W,cy=(-point.y*.5+.5)*H;
    let slot=null;
    for(let ring=0;ring<9&&!slot;ring++)for(const dir of (ring?[1,-1]:[0])){
      const x=clamp(cx,w/2+4,W-w/2-4),y=clamp(cy+dir*ring*(hh+7),hh/2+4,H-hh/2-4),box={x:x-w/2,y:y-hh/2,w,h:hh};
      if(!placed.some(p=>box.x<p.x+p.w+5&&box.x+box.w+5>p.x&&box.y<p.y+p.h+5&&box.y+box.h+5>p.y)){slot={x,y,box};break;}
    }
    if(!slot){row.button.hidden=true;continue;}
    placed.push(slot.box);row.button.style.left=slot.x+'px';row.button.style.top=slot.y+'px';
    row.button.classList.toggle('is-focus',h.id===v.focusId);
   }
  }
 let simData=SIM.get(),simWasRunning=simData.running;window.AEGIS_SCENE={getInfo:()=>[],hasGun:()=>false,fire:()=>false,setRunning:v=>SIM.setRunning(v)};SIM.subscribe(s=>{const runningChanged=simWasRunning!==s.running;simWasRunning=s.running;simData=s;if(hero){const m=hero.models;m.forEach((g,i)=>{const slot=s.ships.find(x=>x.id===g.userData.ship);if(!slot)return;g.position.set(slot.x,heroSurfaceY(slot.x,slot.z)+.035,slot.z);g.rotation.y=-slot.heading;});hero.dirty=true;}if(gaia&&runningChanged)gaia.dirty=true;if(fleet)fleet.dirty=true;});
 function applyWeather(v,w){if(v.type==='gaia')return;const p=theme[w]||theme.dusk;v.weather=w;v.scene.fog.color.set(p.fog);v.scene.fog.density=p.density;v.scene.background.set(p.top);v.sun.color.set(p.sun);v.sun.intensity=p.power;v.renderer.toneMappingExposure=p.exposure;v.hemi.intensity=w==='night'?.72:1.75;if(v.sky){v.sky.shader.uniforms.top.value.set(p.top);v.sky.shader.uniforms.bottom.value.set(p.low);v.sky.shader.uniforms.night.value=w==='night'?1:0;}v.dirty=true;}
 document.addEventListener('aegis:weather',e=>{[hero,fleet,gaia].filter(Boolean).forEach(v=>applyWeather(v,e.detail.weather));});
 function updateFleetShip(id){if(!fleet||fleet.model.userData.s.id===id)return;const old=fleet.model;fleet.scene.remove(old);MODELS.dispose(old);fleet.model=MODELS.build(id,{lod:'high'});fleet.scene.add(fleet.model);document.dispatchEvent(new CustomEvent('aegis:model-ready',{detail:{id,hasGun:fleet.model.userData.dynamic.guns.length>0}}));fleet.free=false;fleet.zoom=1;fleet.targetYaw=.8;fleet.targetPitch=.42;fleet.fireAt=-Infinity;fleet.dirty=true;}
 document.addEventListener('aegis:ship',e=>updateFleetShip(e.detail.id));
 function fire(){if(!fleet)return false;const guns=fleet.model.userData.dynamic.guns.length;if(!guns)return false;const now=time;if(now-fleet.fireAt<1.35)return false;fleet.fireAt=now;fleet.dirty=true;return true;}
 function focusGaia(id){
   if(!gaia)return null;const result=GAIA.focus(gaia.model,id);if(!result)return null;
   gaia.focusId=result.id==='all'?null:result.id;const sight={biosphere:[-1.25,.67],habitat:[1.04,.52],core:[1.56,.15],water:[1.23,.74],mobility:[1.35,.105],harbour:[2.63,.29],archive:[.52,.46],ascent:[2.52,.28]};
    if(sight[id]){const [yaw,pitch]=sight[id];gaia.targetYaw=gaia.yaw+Math.atan2(Math.sin(yaw-gaia.yaw),Math.cos(yaw-gaia.yaw));gaia.targetPitch=pitch;}
    gaia.focusRadius=result.radius;gaia.focusPoint.copy(result.position);gaia.pan.set(0,0,0);gaia.free=true;
       setGaiaZoom(gaia,1,'focus');gaia.dirty=true;
   document.dispatchEvent(new CustomEvent('aegis:gaia-focus',{detail:{id:gaia.focusId,position:result.position.toArray(),radius:result.radius}}));return result;
  }
 function setCutaway(v){if(!gaia)return;GAIA.setCutaway(gaia.model,!!v);gaia.dirty=true;}
 function setExploded(v){if(!gaia)return;GAIA.setExploded(gaia.model,!!v);gaia.dirty=true;}
  function zoomFleet(factor){if(!fleet)return 1;fleet.zoom=clamp(fleet.zoom*factor,.56,2.3);fleet.free=true;fleet.dirty=true;return fleet.zoom;}
  function zoomGaia(factor){return gaia&&Number.isFinite(factor)&&factor>0?setGaiaZoom(gaia,gaia.zoom*factor,'button'):gaia?.zoom||1;}
     function plumeInfo(v){return v.effects?.getState();}
   const cameraPresets={overall:[.97,.248],bow:[.05,.26],side:[Math.PI/2,.24],top:[Math.PI/2,1.48],stern:[Math.PI-.35,.27]};
   function presentationState(){return gaia?{...gaia.presentation,environmentState:gaia.environment?.getState()}:null;}
   function setGaiaPresentation(patch={}){
    if(!gaia)return null;const p=gaia.presentation;
    if(['auto','desert','ocean','settlement','orbit'].includes(patch.environment)){p.environment=patch.environment;gaia.environment?.setMode(p.environment);}
    for(const k of ['animation','autoRotate','hotspots'])if(typeof patch[k]==='boolean')p[k]=patch[k];
    if(Number.isFinite(patch.exposure))p.exposure=clamp(patch.exposure,.65,1.6);
    if(['balanced','high'].includes(patch.quality)&&p.quality!==patch.quality){p.quality=patch.quality;gaia.renderer.setPixelRatio(Math.min(devicePixelRatio||1,p.quality==='high'?1.75:1.25));const r=gaia.mount.getBoundingClientRect();gaia.renderer.setSize(r.width,r.height,false);const size=p.quality==='high'?2048:1024;gaia.sun.shadow.mapSize.setScalar(size);if(gaia.sun.shadow.map){gaia.sun.shadow.map.dispose();gaia.sun.shadow.map=null;}gaia.sun.shadow.needsUpdate=true;}
    gaia.dirty=true;updateGaiaHotspots(gaia);const value=presentationState();document.dispatchEvent(new CustomEvent('aegis:gaia-presentation',{detail:value}));return value;
   }
   function setGaiaCamera(preset){if(!gaia||!cameraPresets[preset])return false;focusGaia('all');gaia.targetYaw=cameraPresets[preset][0];gaia.targetPitch=cameraPresets[preset][1];gaia.zoom=1;gaia.pan.set(0,0,0);gaia.dirty=true;emitGaiaCamera(gaia,'preset',preset);return true;}
   function captureGaia(){
    if(!gaia)return Promise.resolve(false);gaia.paint();
    return new Promise(resolve=>gaia.renderer.domElement.toBlob(blob=>{if(!blob){resolve(false);return;}const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='GAIA-'+GAIA.getAnimationState(gaia.model).state+'-'+Date.now()+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);resolve(true);},'image/png'));
   }
   function timingSummary(values){if(!values?.length)return {count:0,p50:0,p95:0,max:0};const a=[...values].sort((x,y)=>x-y);return {count:a.length,p50:a[Math.floor(a.length*.5)],p95:a[Math.min(a.length-1,Math.floor(a.length*.95))],max:a[a.length-1]};}
function reset(v){if(!v)return;v.free=false;v.zoom=1;v.targetYaw=.8;v.targetPitch=.42;v.focusId=null;v.focusRadius=0;v.focusPoint.set(0,0,0);v.dirty=true;if(v.type==='gaia'){v.targetYaw=.97;v.targetPitch=.248;v.pan.set(0,0,0);GAIA.focus(v.model,'all');document.dispatchEvent(new CustomEvent('aegis:gaia-focus',{detail:{id:null}}));emitGaiaCamera(v,'reset');}}
  window.AEGIS_SCENE={setGaiaPresentation,getGaiaPresentation:presentationState,setGaiaCamera,captureGaia,setWeather:w=>document.dispatchEvent(new CustomEvent('aegis:weather',{detail:{weather:w}})),setRunning:v=>SIM.setRunning(v),fire,zoomFleet,zoomGaia,reset(){reset(fleet);},resetGaia(){reset(gaia);},getFleetZoom:()=>fleet?.zoom||1,getGaiaZoom:()=>gaia?.zoom||1,isGaiaAvailable:()=>!!gaia&&gaia.available!==false,getGaiaZoomBounds:()=>({...gaiaZoomBounds}),hasGun(){return !!fleet&&fleet.model.userData.dynamic.guns.length>0;},setShip:updateFleetShip,setGaia:s=>{if(gaia){GAIA.setState(gaia.model,s);gaia.dirty=true;}},setCutaway,setExploded,focusGaia,getInfo(){return scenes.map(v=>({type:v.type,visible:v.visible,frames:v.frames,calls:(v.metrics||v.renderer.info.render).calls,triangles:(v.metrics||v.renderer.info.render).triangles,hdr:v.optics?.active,ship:v.model?.userData.s.id,state:v.type==='gaia'?GAIA.getState(v.model):undefined,plumes:plumeInfo(v),presentation:v.type==='gaia'?presentationState():undefined,timing:v.type==='gaia'?{renderCpuMs:timingSummary(v.renderTimes),frameIntervalMs:timingSummary(v.frameIntervals)}:undefined,pan:v.pan?.toArray(),yaw:v.yaw,pitch:v.pitch,targetYaw:v.targetYaw,targetPitch:v.targetPitch,zoom:v.zoom,focus:v.focusId||null,focusPoint:v.focusPoint.toArray(),focusRadius:v.focusRadius||0,focusProjection:v.type==='gaia'?v.focusPoint.clone().project(v.camera).toArray():undefined,aspect:v.camera.aspect,dragging:v.drag,position:v.camera.position.toArray()}));}};
 document.addEventListener('aegis:gaia',e=>{if(gaia){GAIA.setState(gaia.model,e.detail.state);gaia.dirty=true;}});
 document.addEventListener('aegis:gaia-view',e=>{const d=e.detail||{};if(d.exploded!==undefined)setExploded(d.exploded);if(d.cutaway!==undefined)setCutaway(d.cutaway);if(Object.prototype.hasOwnProperty.call(d,'focus'))focusGaia(d.focus||'all');});
 document.addEventListener('aegis:mode',()=>{if(fleet)fleet.dirty=true;});document.addEventListener('visibilitychange',()=>{hidden=document.hidden;last=0;lastFrame=0;scenes.forEach(v=>v.dirty=true);});
 function updateStage(v,dt){const moving=!reduced&&!still&&simData.running,fireAge=time-v.fireAt;MODELS.update(v.model,time,dt,{running:moving,fireAge});}
 function frame(ms){requestAnimationFrame(frame);if(hidden)return;const elapsed=ms-lastFrame;if(elapsed<frameInterval*.985)return;lastFrame+=Math.max(1,Math.floor(elapsed/frameInterval))*frameInterval;const dt=last?Math.min((ms-last)/1000,.08):frameInterval/1000;last=ms;time+=dt;
     scenes.forEach(v=>{
    if(!v.visible||v.available===false||document.body.classList.contains('gx-screening')){v.renderAt=null;return;}
    const stageActive=v.type!=='fleet'||document.querySelector('.stage-frame')?.dataset.view==='model';if(!stageActive)return;
    const moving=!reduced&&!still&&(v.type==='gaia'?v.presentation.animation:simData.running);
    if(v.type==='gaia'&&v.presentation.autoRotate&&!v.drag&&!reduced&&!still){v.targetYaw+=dt*.1;v.dirty=true;}
    const viewChanging=Math.abs(v.targetYaw-v.yaw)+Math.abs(v.targetPitch-v.pitch)>.0001;
    const active=(v.type==='gaia'?(GAIA.needsUpdate(v.model)||v.environment?.needsUpdate()):moving)||viewChanging||v.dirty||(v.type==='fleet'&&time-v.fireAt<1.3);
    if(!active){v.renderAt=null;return;}
    if(v.type==='hero'&&v.shadow){v.shadow.position.x=v.base.position.x;v.shadow.position.z=v.base.position.z;}
    if(v.type==='gaia'){
      if(moving)v.clock+=dt;
      GAIA.update(v.model,v.clock,dt,{running:moving,instant:reduced||still});
      const gs=GAIA.getAnimationState(v.model),heat=Math.max(gs.star,gs.sea*.35,gs.deploy*.22);
      v.glowMaterials.forEach(row=>{row.m.emissiveIntensity=row.base*(1+heat*1.5);});
      v.stateLift=gs.star*2.6;v.model.position.y=v.stateLift;
      v.model.updateMatrixWorld(true);
      if(v.focusId){const node=v.model.userData.gaia?.nodes?.[v.focusId];if(node)v.focusPoint.copy(node.getWorldPosition(new T.Vector3()));}
      v.effects?.update(v.clock,dt,{...gs,running:moving});
      v.environment?.update(v.clock,dt,{...gs,running:moving,instant:reduced||still,exposure:v.presentation.exposure});
      if(!v.environment)v.renderer.toneMappingExposure=(1.2+gs.star*.15)*v.presentation.exposure;
    }
    position(v,time,dt);
    if(v.type==='gaia')updateGaiaHotspots(v);
    if(v.type==='fleet')updateStage(v,dt);
    const began=performance.now();if(v.paint)v.paint();else v.renderer.render(v.scene,v.camera);
    if(v.type==='gaia'){v.renderTimes.push(performance.now()-began);if(v.renderAt!==null)v.frameIntervals.push(began-v.renderAt);v.renderAt=began;if(v.renderTimes.length>180)v.renderTimes.shift();if(v.frameIntervals.length>180)v.frameIntervals.shift();}
    v.frames++;v.dirty=false;
  });
 }
 requestAnimationFrame(frame);window.addEventListener('resize',()=>scenes.forEach(v=>{const r=v.mount.getBoundingClientRect();if(r.width&&r.height){v.renderer.setSize(r.width,r.height,false);v.camera.aspect=r.width/r.height;v.camera.updateProjectionMatrix();v.dirty=true;}}));
})();
