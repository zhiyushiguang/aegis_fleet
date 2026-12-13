/* AEGIS / Fleet-wide live expedition scene. A shared simulation drives every moving element. */
(function(){
 'use strict';
 const T=window.THREE,sim=window.FLEET_SIM,el=document.getElementById('convoyScene');if(!el||!T||!sim)return;
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches,still=new URLSearchParams(location.search).get('static')==='1',freeHint=el.querySelector('.convoy-free-hint');
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 let renderer;try{renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});}catch(e){el.innerHTML='<div class="convoy-fallback">当前浏览器无法开启三维远征。实时地图与舰艇图鉴仍可使用。</div>';return;}
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;el.appendChild(renderer.domElement);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,1,.15,1600);if(window.AEGIS_MATERIALS)scene.environment=AEGIS_MATERIALS.environment();scene.fog=new T.FogExp2(0xb8a68b,.0038);scene.background=new T.Color(0xb8a68b);
 const hemisphere=new T.HemisphereLight(0xd7e1dc,0x5b4831,1.4);scene.add(hemisphere);
 const sun=new T.DirectionalLight(0xffd8a4,2.9);sun.position.set(-80,110,70);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-100,right:100,top:85,bottom:-95,near:1,far:350});sun.shadow.normalBias=.16;sun.shadow.bias=-.0003;scene.add(sun);scene.add(sun.target);
 const fill=new T.DirectionalLight(0xb4cfcd,.55);fill.position.set(80,40,-90);scene.add(fill);
 const skyMat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{top:{value:new T.Color(0x6b817f)},bottom:{value:new T.Color(0xcdb493)},light:{value:new T.Vector3(-.62,.3,-.7).normalize()},night:{value:0}},vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 v;uniform vec3 top,bottom,light;uniform float night;void main(){vec3 n=normalize(v);float h=pow(max(0.,n.y),.65);vec3 c=mix(bottom,top,h);float glow=pow(max(dot(n,light),0.),22.);c+=vec3(.22,.12,.04)*glow*(1.-night);float disc=smoothstep(.9991,.9996,dot(n,light));c=mix(c,vec3(1.,.91,.72),disc*(1.-night));float stars=step(.9988,fract(sin(dot(floor(n.xz*230.),vec2(23.13,87.57)))*13897.14))*step(.15,n.y);c+=stars*night*.6;gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}'});
 const sky=new T.Mesh(new T.SphereGeometry(750,32,16),skyMat);scene.add(sky);
 function rng(seed){let s=seed;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};}
 const rand=rng(3918),roadHalfWidth=34;
 // Local terrain is resampled from fixed world coordinates; scenery stays anchored as the fleet advances.
 const terrainGeo=new T.PlaneGeometry(1100,1100,100,100);terrainGeo.rotateX(-Math.PI/2);
 const colors=new Float32Array(terrainGeo.attributes.position.count*3);terrainGeo.setAttribute('color',new T.BufferAttribute(colors,3));
 const ground=new T.Mesh(terrainGeo,new T.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:0}));ground.receiveShadow=true;scene.add(ground);
 const roadGeo=new T.PlaneGeometry(1100,roadHalfWidth*2);roadGeo.rotateX(-Math.PI/2);
 // Procedural crushed basalt, sand scuffs and wheel grooves: no external textures.
 const cv=document.createElement('canvas');cv.width=cv.height=256;const ctx=cv.getContext('2d');ctx.fillStyle='#81725a';ctx.fillRect(0,0,256,256);
 for(let i=0;i<16000;i++){const v=90+rand()*68;ctx.fillStyle=`rgba(${v+14},${v+6},${v-7},${.1+rand()*.3})`;ctx.fillRect(rand()*256,rand()*256,rand()*2+.3,rand()*2+.3);}
 for(let i=0;i<18;i++){ctx.fillStyle=i%2?'#3f403415':'#d6b99113';ctx.fillRect(0,i*15,256,3);}
 const roadTex=new T.CanvasTexture(cv);roadTex.wrapS=roadTex.wrapT=T.RepeatWrapping;roadTex.repeat.set(30,2);roadTex.colorSpace=T.SRGBColorSpace;
 const road=new T.Mesh(roadGeo,new T.MeshStandardMaterial({map:roadTex,roughness:1,color:0xc8b48f}));road.receiveShadow=true;road.position.y=.025;scene.add(road);
 const laneGeo=new T.BoxGeometry(1,.03,.12),laneMat=new T.MeshStandardMaterial({color:0xcab792,roughness:1});
 const lanes=new T.InstancedMesh(laneGeo,laneMat,180),matrix=new T.Object3D();scene.add(lanes);
 const beaconGeo=new T.CylinderGeometry(.05,.09,1,5),beaconMat=new T.MeshStandardMaterial({color:0xa59475,emissive:0xd9b370,emissiveIntensity:.25});
 const beacons=new T.InstancedMesh(beaconGeo,beaconMat,80);scene.add(beacons);
 const rockGeo=new T.IcosahedronGeometry(1,0),rockMat=new T.MeshStandardMaterial({color:0x766b57,roughness:1,flatShading:true});
 const rocks=new T.InstancedMesh(rockGeo,rockMat,180);rocks.castShadow=true;rocks.receiveShadow=true;scene.add(rocks);
 if(window.AEGIS_MATERIALS){for(const [mat,name,rx,ry] of [[ground.material,'ground',90,90],[rocks.material,'rock',1,1],[road.material,'ground',30,2]]){const oldMap=mat.map;AEGIS_MATERIALS.apply(mat,name);if(oldMap)mat.map=oldMap;for(const key of ['normalMap','roughnessMap']){mat[key]=mat[key].clone();mat[key].repeat.set(rx,ry);}}}
  const rockSeeds=Array.from({length:180},()=>({x:(rand()-.5)*800,z:(rand()-.5)*800,s:1+rand()*5,r:rand()*Math.PI}));
 const mountainGeo=new T.ConeGeometry(1,1,6),mountainMat=new T.MeshStandardMaterial({color:0x8a8a77,roughness:1,flatShading:true});const mountains=new T.InstancedMesh(mountainGeo,mountainMat,45);scene.add(mountains);
 for(let i=0;i<45;i++){const a=i/45*Math.PI*2,r=360+rand()*180;matrix.position.set(Math.cos(a)*r,7+rand()*12,Math.sin(a)*r);matrix.scale.set(18+rand()*45,15+rand()*50,20+rand()*30);matrix.rotation.set(0,rand()*Math.PI,0);matrix.updateMatrix();mountains.setMatrixAt(i,matrix.matrix);}
 function terrainY(x,z,snap){const h=snap.point.heading,nx=-Math.sin(h),nz=Math.cos(h),side=Math.abs(x*nx+z*nz),wx=x+snap.point.wx,wz=z+snap.point.wz;const f=clamp((side-roadHalfWidth)/40,0,1);return (Math.sin(wx*.018+wz*.022)*5+Math.sin(wx*.049-wz*.038)*1.7+Math.sin(wx*.1+wz*.13)*.3)*f;}
 let terrainOrigin={x:Infinity,z:Infinity};
 function updateTerrain(snap){
  const pos=terrainGeo.attributes.position,c=new T.Color();
  for(let i=0;i<pos.count;i++){const x=pos.getX(i),z=pos.getZ(i),y=terrainY(x,z,snap);pos.setY(i,y);c.set(0x8d7f63).multiplyScalar(.88+Math.sin((x+snap.point.wx)*.051+(z+snap.point.wz)*.039)*.08+Math.cos(y)*.04);colors[i*3]=c.r;colors[i*3+1]=c.g;colors[i*3+2]=c.b;}
  pos.needsUpdate=true;terrainGeo.attributes.color.needsUpdate=true;terrainGeo.computeVertexNormals();terrainOrigin={x:snap.point.wx,z:snap.point.wz};
  const h=snap.point.heading;road.rotation.y=-h;lanes.rotation.y=-h;beacons.rotation.y=-h;
  const longitudinal=(snap.km*10)%12;
  for(let i=0;i<180;i++){const line=i%3,j=Math.floor(i/3);matrix.position.set(-360+j*12-longitudinal,.05,[-roadHalfWidth,-.01,roadHalfWidth][line]);matrix.scale.set(line===1?3.5:7,1,1);matrix.rotation.set(0,0,0);matrix.updateMatrix();lanes.setMatrixAt(i,matrix.matrix);}lanes.instanceMatrix.needsUpdate=true;
  for(let i=0;i<80;i++){const side=i%2?1:-1,j=Math.floor(i/2);matrix.position.set(-360+j*18-longitudinal,.5,side*(roadHalfWidth+2));matrix.scale.set(1,1,1);matrix.updateMatrix();beacons.setMatrixAt(i,matrix.matrix);}beacons.instanceMatrix.needsUpdate=true;
  rockSeeds.forEach((r,i)=>{let x=r.x,z=r.z;const side=Math.abs(-Math.sin(h)*x+Math.cos(h)*z);if(side<roadHalfWidth+8){x+=Math.sin(h)*60;z-=Math.cos(h)*60;}matrix.position.set(x,terrainY(x,z,snap)+r.s*.25,z);matrix.rotation.set(.2,r.r,.1);matrix.scale.set(r.s,r.s*.5,r.s*.8);matrix.updateMatrix();rocks.setMatrixAt(i,matrix.matrix);});rocks.instanceMatrix.needsUpdate=true;
 }
 // Dust is one particle draw call for the full convoy.
 const dustGeo=new T.BufferGeometry(),dustPos=new Float32Array(600*3),dustRandom=Array.from({length:600},()=>[rand(),rand(),rand(),rand()]);dustGeo.setAttribute('position',new T.BufferAttribute(dustPos,3));
 const dustCanvas=document.createElement('canvas');dustCanvas.width=dustCanvas.height=32;const dc=dustCanvas.getContext('2d'),gradient=dc.createRadialGradient(16,16,0,16,16,16);gradient.addColorStop(0,'#fff9');gradient.addColorStop(1,'#fff0');dc.fillStyle=gradient;dc.fillRect(0,0,32,32);
 const dust=new T.Points(dustGeo,new T.PointsMaterial({color:0xd8c29e,map:new T.CanvasTexture(dustCanvas),transparent:true,opacity:.16,depthWrite:false,size:2.5,sizeAttenuation:true}));scene.add(dust);
 const models=new Map(),pickTargets=[],pickById=new Map(),shipById=new Map(FLEET.ships.map(s=>[s.id,s])),targetGeo=new T.SphereGeometry(1,8,6),targetMat=new T.MeshBasicMaterial({visible:false});
 FLEET.ships.forEach(s=>{
  const model=LANDSHIP_MODELS.build(s,{lod:'medium'}),len=model.userData.length||18,scale=s.L/100/len;model.scale.setScalar(scale);model.userData.baseScale=scale;scene.add(model);models.set(s.id,model);
  const pick=new T.Mesh(targetGeo,targetMat);pick.userData.id=s.id;scene.add(pick);pickTargets.push(pick);pickById.set(s.id,pick);
 });
 const mediumModels=new Map(models);let detailModel=null,detailId='';
  const selection=new T.Mesh(new T.RingGeometry(.9,1,64),new T.MeshBasicMaterial({color:0xefc58c,side:T.DoubleSide,transparent:true,opacity:.8,depthWrite:false}));selection.rotation.x=-Math.PI/2;selection.position.y=.12;scene.add(selection);
 const labels=document.createElement('div');labels.className='convoy-labels';labels.setAttribute('aria-hidden','true');el.appendChild(labels);
 const labelById=new Map();FLEET.ships.forEach(s=>{const n=document.createElement('span');n.className='convoy-label';n.dataset.id=s.id;n.textContent=s.alias;labels.appendChild(n);labelById.set(s.id,n);});
 let snapshot=sim.get(),previousSnapshot=snapshot,visible=false,dirty=true,cameraMode='cinema',weather='',quality='auto',viewYaw=.85,viewPitch=.5,zoom=1,free=false,drag=false,dragDistance=0,px=0,py=0,clock=0,frames=0,last=0,lastFrame=0,lastRenderedAt=0,renderIntervals=[],labelsOn=true,cameraAnimating=false;
 const cameraTarget=new T.Vector3(),freePosition=new T.Vector3(),freeForward=new T.Vector3(),freeRight=new T.Vector3(),moveVector=new T.Vector3(),desiredPos=new T.Vector3(),desiredLook=new T.Vector3(),lastLook=new T.Vector3(),labelPoint=new T.Vector3(),cameraForward=new T.Vector3(),cameraNormal=new T.Vector3(),cameraCentre=new T.Vector3(),raycaster=new T.Raycaster(),ndc=new T.Vector2(),movementKeys=new Set();
 function setWeather(value){
  weather=value;const presets={day:[0x719aa5,0xd9d5b5,0xd0c5a5,0xffefd2,2.7,1.02,.003],dusk:[0x6b817f,0xcdb493,0xb8a68b,0xffd8a4,2.9,1.0,.0036],night:[0x091a29,0x3f5557,0x26383b,0x8aa6bb,.45,.95,.005],storm:[0x3f504a,0x9a9276,0x9b937b,0xd2c29f,1.2,1.02,.009]};const p=presets[value]||presets.dusk;
  skyMat.uniforms.top.value.set(p[0]);skyMat.uniforms.bottom.value.set(p[1]);skyMat.uniforms.night.value=value==='night'?1:0;scene.fog.color.set(p[2]);scene.fog.density=p[6];sun.color.set(p[3]);sun.intensity=p[4];hemisphere.intensity=value==='night'?.55:1.4;renderer.toneMappingExposure=p[5];dust.material.opacity=value==='storm'?.24:.14;dirty=true;
 }
 function updateShips(snap,t,dt){
  const enhance=!!document.getElementById('convoyScale')?.checked,animate=snap.running&&snap.speed>0&&!reduce&&!still;snap.ships.forEach(p=>{const model=models.get(p.id);model.position.set(p.x,.07,p.z);model.rotation.y=-p.heading;const s=shipById.get(p.id);
   const base=model.userData.baseScale,scale=enhance?Math.max(base,3.4/(model.userData.length||18)):base;model.scale.setScalar(scale);
   LANDSHIP_MODELS.update(model,t,dt,{running:animate});
   const pick=pickById.get(p.id);pick.position.copy(model.position);pick.position.y+=s.H/200;pick.scale.set(Math.max(s.L/200,1.2),Math.max(s.H/100,1),Math.max(s.L/600,1.2));
  });
  const selected=snap.ships.find(s=>s.id===snap.selected);if(selected){selection.position.set(selected.x,.1,selected.z);selection.scale.setScalar(Math.max(1.4,selected.L/180));}
 }
 function cameraPose(snap,dt){
  const chosen=snap.ships.find(s=>s.id===snap.selected)||snap.ships[0],h=snap.point.heading,forward=cameraForward.set(Math.cos(h),0,Math.sin(h)),normal=cameraNormal.set(-Math.sin(h),0,Math.cos(h));
  const centre=cameraCentre.set(-7*Math.cos(h),1,-7*Math.sin(h));
  if(free){desiredLook.copy(cameraTarget);desiredPos.copy(freePosition);}
  else if(cameraMode==='follow'){
   desiredLook.set(chosen.x,Math.max(.8,chosen.L/600),chosen.z);const d=Math.max(8,chosen.L/100*2.1)*zoom;desiredPos.copy(desiredLook).addScaledVector(forward,-d*.5).addScaledVector(normal,d);desiredPos.y+=d*.35;
  }else if(cameraMode==='ground'){
   desiredLook.copy(centre).addScaledVector(forward,-12);desiredLook.y=2;desiredPos.copy(centre).addScaledVector(forward,40*zoom).addScaledVector(normal,28*zoom);desiredPos.y=desiredLook.y+2.5*zoom;
  }else if(cameraMode==='overhead'){
   desiredLook.copy(centre);desiredPos.copy(centre).addScaledVector(normal,.1);desiredPos.y=130*zoom;
  }else if(cameraMode==='overview'){
   desiredLook.copy(centre);desiredPos.copy(centre).addScaledVector(forward,15).addScaledVector(normal,78*zoom);desiredPos.y=78*zoom;
  }else{
   desiredLook.copy(centre);const a=reduce||still?0:Math.sin(clock*.032)*.22;desiredPos.copy(centre).addScaledVector(forward,65*Math.cos(a)*zoom).addScaledVector(normal,72*zoom);desiredPos.y=38*zoom;
  }
  const ease=free||reduce||still?1:1-Math.exp(-dt*4);camera.position.lerp(desiredPos,ease);lastLook.lerp(desiredLook,ease);camera.lookAt(lastLook);return !free&&(camera.position.distanceToSquared(desiredPos)>.0004||lastLook.distanceToSquared(desiredLook)>.0004);
 }
 function updateLabels(snap){
  if(!labelsOn){labels.hidden=true;return;}labels.hidden=false;camera.updateMatrixWorld();const p=labelPoint;
  snap.ships.forEach(s=>{const label=labelById.get(s.id);if(!label)return;p.set(s.x,Math.max(1.3,s.L/400),s.z).project(camera);const on=p.z<1&&p.z>-1&&Math.abs(p.x)<1&&Math.abs(p.y)<1;label.hidden=!on;if(on){label.style.left=(p.x*.5+.5)*100+'%';label.style.top=(-p.y*.5+.5)*100+'%';label.classList.toggle('is-selected',s.id===snap.selected);label.style.opacity=cameraMode==='follow'&&s.id!==snap.selected?'.35':'1';}});
 }
 function moveFree(dt){if(!free||!movementKeys.size)return false;freeForward.set(Math.cos(viewYaw)*Math.cos(viewPitch),Math.sin(viewPitch),Math.sin(viewYaw)*Math.cos(viewPitch)).normalize();freeRight.set(-Math.sin(viewYaw),0,Math.cos(viewYaw));moveVector.set(0,0,0);if(movementKeys.has('w'))moveVector.add(freeForward);if(movementKeys.has('s'))moveVector.sub(freeForward);if(movementKeys.has('d'))moveVector.add(freeRight);if(movementKeys.has('a'))moveVector.sub(freeRight);if(movementKeys.has('e'))moveVector.y+=1;if(movementKeys.has('q'))moveVector.y-=1;if(moveVector.lengthSq()>0){moveVector.normalize().multiplyScalar((movementKeys.has('shift')?105:22)*dt);freePosition.add(moveVector);cameraTarget.add(moveVector);}return true;}
  function resize(){const r=el.getBoundingClientRect();if(!r.width||!r.height)return;renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();dirty=true;}
 new ResizeObserver(resize).observe(el);resize();new IntersectionObserver(([e])=>{visible=e.isIntersecting;dirty=true;},{rootMargin:'100px'}).observe(el);
 document.addEventListener('aegis:sim-render',()=>{dirty=true;});
  sim.subscribe(s=>{previousSnapshot=snapshot;snapshot=s;if(weather!==s.weather)setWeather(s.weather);dirty=true;});
 function interpolateSnapshot(now){
   const a=previousSnapshot,b=snapshot,span=(b.timestamp||now)-(a.timestamp||0);
   if(!a||a===b||span<1||span>100||Math.abs(b.km-a.km)>.5)return b;
   const alpha=clamp((now-1000/60-(a.timestamp||0))/span,0,1);if(alpha>=1)return b;
   const mix=(x,y)=>x+(y-x)*alpha,turn=(x,y)=>x+Math.atan2(Math.sin(y-x),Math.cos(y-x))*alpha;
   const point={...b.point,x:mix(a.point.x,b.point.x),y:mix(a.point.y,b.point.y),wx:mix(a.point.wx,b.point.wx),wz:mix(a.point.wz,b.point.wz),heading:turn(a.point.heading,b.point.heading)};
   const ships=b.ships.map((ship,i)=>{const old=a.ships[i];if(!old||old.id!==ship.id)return ship;return {...ship,fore:mix(old.fore,ship.fore),side:mix(old.side,ship.side),wx:mix(old.wx,ship.wx),wz:mix(old.wz,ship.wz),x:mix(old.x,ship.x),z:mix(old.z,ship.z),heading:turn(old.heading,ship.heading)};});
   return {...b,km:mix(a.km,b.km),point,ships};
  }function emitConvoyZoom(){document.dispatchEvent(new CustomEvent('aegis:convoy-zoom',{detail:{zoom}}));}
  function zoomCamera(factor){if(!Number.isFinite(factor)||factor<=0)return zoom;const before=zoom,next=clamp(zoom*factor,.35,2.4);if(free&&next!==before){freeForward.copy(cameraTarget).sub(freePosition).normalize();const distance=clamp(cameraTarget.distanceTo(freePosition)*(next/before),5,420);freePosition.copy(cameraTarget).addScaledVector(freeForward,-distance);}zoom=next;dirty=true;emitConvoyZoom();return zoom;}
  function orientFree(){freeForward.set(Math.cos(viewYaw)*Math.cos(viewPitch),Math.sin(viewPitch),Math.sin(viewYaw)*Math.cos(viewPitch)).normalize();cameraTarget.copy(freePosition).addScaledVector(freeForward,60);}
  function enterFree(){if(free)return;freePosition.copy(camera.position);camera.getWorldDirection(freeForward);viewYaw=Math.atan2(freeForward.z,freeForward.x);viewPitch=Math.asin(clamp(freeForward.y,-.99,.99));cameraTarget.copy(freePosition).addScaledVector(freeForward,60);free=true;cameraMode='free';if(freeHint)freeHint.hidden=false;el.focus({preventScroll:true});dirty=true;document.dispatchEvent(new CustomEvent('aegis:convoy-camera',{detail:{mode:'free'}}));}
  function changeCamera(mode){if(mode==='free'){enterFree();return;}cameraMode=['cinema','overview','follow','ground','overhead'].includes(mode)?mode:'cinema';free=false;movementKeys.clear();if(freeHint)freeHint.hidden=true;zoom=1;dirty=true;emitConvoyZoom();document.dispatchEvent(new CustomEvent('aegis:convoy-camera',{detail:{mode:cameraMode}}));}
 const freeKeys=new Set(['w','a','s','d','q','e','shift']);el.addEventListener('keydown',e=>{const key=e.key.toLowerCase();if(key==='escape'&&free){e.preventDefault();changeCamera('cinema');return;}if(key==='home'){e.preventDefault();changeCamera('cinema');return;}if(free&&freeKeys.has(key)){e.preventDefault();movementKeys.add(key);dirty=true;}});el.addEventListener('keyup',e=>movementKeys.delete(e.key.toLowerCase()));function clearKeys(){movementKeys.clear();}el.addEventListener('blur',clearKeys);window.addEventListener('blur',clearKeys);document.addEventListener('visibilitychange',clearKeys);let activePointer=-1;el.addEventListener('pointerdown',e=>{if(e.target.closest('button,input,select,a')||e.button!==0)return;drag=true;activePointer=e.pointerId;dragDistance=0;px=e.clientX;py=e.clientY;el.focus({preventScroll:true});el.setPointerCapture(e.pointerId);});
 el.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==activePointer)return;const dx=e.clientX-px,dy=e.clientY-py;dragDistance+=Math.abs(dx)+Math.abs(dy);if(dragDistance>5){if(!free)enterFree();viewYaw-=dx*.004;viewPitch=clamp(viewPitch+dy*.004,-1.42,1.42);orientFree();dirty=true;}px=e.clientX;py=e.clientY;});
 function endPointer(e,allowPick){if(!drag||e.pointerId!==activePointer)return;if(allowPick&&dragDistance<6){const r=el.getBoundingClientRect();ndc.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);raycaster.setFromCamera(ndc,camera);const hits=raycaster.intersectObjects(pickTargets);if(hits[0]){sim.select(hits[0].object.userData.id);changeCamera('follow');}}drag=false;activePointer=-1;dirty=true;}el.addEventListener('pointerup',e=>endPointer(e,true));el.addEventListener('pointercancel',e=>endPointer(e,false));el.addEventListener('lostpointercapture',e=>endPointer(e,false));
 el.addEventListener('wheel',e=>{e.preventDefault();zoomCamera(Math.exp(e.deltaY*.001));},{passive:false});el.addEventListener('dblclick',()=>changeCamera(cameraMode==='free'?'cinema':cameraMode));
 function renderTiming(){const sorted=renderIntervals.slice().sort((a,b)=>a-b),at=q=>sorted[Math.min(sorted.length-1,Math.floor((sorted.length-1)*q))]||0;return {renderIntervalSamples:sorted.length,renderIntervalP50Ms:+at(.5).toFixed(2),renderIntervalP95Ms:+at(.95).toFixed(2),renderIntervalMaxMs:+(sorted.at(-1)||0).toFixed(2)};}window.FLEET_WORLD={camera:changeCamera,zoom:zoomCamera,labels(on){labelsOn=!!on;dirty=true;},quality(q){quality=q;renderer.setPixelRatio(q==='low'?1:Math.min(devicePixelRatio||1,1.5));renderer.shadowMap.enabled=q!=='low';resize();},reset(){changeCamera('cinema');},getInfo(){return {...renderTiming(),frames,visible,camera:cameraMode,cameraAnimating,cameraGoal:desiredPos.toArray(),lookGoal:desiredLook.toArray(),simulationRevision:snapshot.revision,ships:models.size,weather,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,km:snapshot.km,selected:snapshot.selected,quality,zoom,position:camera.position.toArray(),target:lastLook.toArray()};}};
 updateTerrain(snapshot);updateShips(snapshot,0,0);cameraPose(snapshot,1);camera.position.copy(desiredPos);lastLook.copy(desiredLook);camera.lookAt(lastLook);
 function frame(ms){requestAnimationFrame(frame);if(document.hidden||!visible)return;const frameInterval=quality==='low'?1000/30:1000/60,elapsed=ms-lastFrame;if(elapsed<frameInterval*.985)return;const dt=last?Math.min((ms-last)/1000,.12):frameInterval/1000;last=ms;lastFrame+=Math.max(1,Math.floor(elapsed/frameInterval))*frameInterval;const cameraMoving=moveFree(dt),animate=!reduce&&!still&&(snapshot.running||snapshot.transition)||cameraMoving;if(!dirty&&!animate)return;clock+=!reduce&&!still?dt:0;const rendered=interpolateSnapshot(ms);
  if(Math.hypot(rendered.point.wx-terrainOrigin.x,rendered.point.wz-terrainOrigin.z)>2||dirty&&Math.abs(road.rotation.y+rendered.point.heading)>.01)updateTerrain(rendered);
  roadTex.offset.x=(rendered.km*10/1100*30)%1;
  updateShips(rendered,clock,dt);cameraAnimating=cameraPose(rendered,dt);const h=rendered.point.heading;
  for(let i=0;i<600;i++){const a=dustRandom[i],ship=rendered.ships[i%20],phase=(a[0]+clock*(snapshot.running?.11:0))%1;dustPos[i*3]=ship.x-Math.cos(h)*phase*(3+ship.L/170)+(a[1]-.5)*2;dustPos[i*3+1]=.15+phase*(.6+ship.L/1000);dustPos[i*3+2]=ship.z-Math.sin(h)*phase*(3+ship.L/170)+(a[2]-.5)*(1+ship.L/600);}
  dustGeo.attributes.position.needsUpdate=true;dust.visible=rendered.speed>0&&rendered.running;
  updateLabels(rendered);sky.position.copy(camera.position);renderer.render(scene,camera);frames++;dirty=cameraAnimating;
 }
 requestAnimationFrame(frame);
})();
