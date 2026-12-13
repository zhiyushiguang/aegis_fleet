/* GX-01 / GAIA — an inhabited machine, THREE r152. No renderer, RAF or network.
 * Nominal hull 40 units = 8,500 m. Forward +X. Land contact Y=0.
 * Public API and transform rigs are deliberately stable, including petals[i].g.
 * Thruster exit: petal-local [-3.5,.13,0], exhaust direction local -X. */
(function () {
  'use strict';
  const T=window.THREE;
  if(!T)return;
  const PI=Math.PI,TAU=PI*2,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const cache={refs:0,geometries:{},materials:{}};
  const HOTSPOTS=[
    {id:'biosphere',title:'九域生态群落',en:'NINE ECOLOGICAL DISTRICTS',position:[0,4.6,-5.65],radius:12.8,objectName:'gx-anchor-biosphere'},
    {id:'habitat',title:'七城立体聚落',en:'SEVEN CIVIC DISTRICTS',position:[-.4,5.65,0],radius:13.6,objectName:'gx-anchor-habitat'},
    {id:'core',title:'双脊能源系统',en:'TWIN-SPINE POWER',position:[-2,2.65,0],radius:6.2,objectName:'gx-anchor-core'},
    {id:'water',title:'水与粮食循环',en:'WATER & FOOD CYCLE',position:[6.2,4.3,5.7],radius:5.5,objectName:'gx-anchor-water'},
    {id:'mobility',title:'悬挂与承重系统',en:'LOAD-BEARING MOBILITY',position:[4.6,1.05,4.8],radius:4.8,objectName:'gx-anchor-mobility'},
    {id:'harbour',title:'开放港与工业坞',en:'OPEN HARBOUR & SHIPYARD',position:[-16.2,3.05,0],radius:5.2,objectName:'gx-anchor-harbour'},
    {id:'archive',title:'文明档案库',en:'CIVILISATION VAULT',position:[13.3,4.9,0],radius:3.5,objectName:'gx-anchor-archive'},
    {id:'ascent',title:'推进与散热构型',en:'PROPULSION & THERMAL ARRAY',position:[-17.2,3.1,0],radius:7.5,objectName:'gx-anchor-ascent'}
  ];
  const ECOLOGY=[
    {id:'rainforest',name:'雨林集水谷',x:-9.6,side:-1,color:'leaf'},
    {id:'desert',name:'荒漠种源台',x:-4.8,side:-1,color:'sand'},
    {id:'wetland',name:'红树林潮汐湿地',x:0,side:-1,color:'water'},
    {id:'alpine',name:'高山苔原',x:4.8,side:-1,color:'ice'},
    {id:'orchard',name:'果园授粉梯田',x:9.6,side:-1,color:'field'},
    {id:'reef',name:'珊瑚海水循环',x:-9,side:1,color:'water'},
    {id:'bamboo',name:'竹林雾化廊',x:-3,side:1,color:'leaf'},
    {id:'grain',name:'粮食轮作田',x:3,side:1,color:'field'},
    {id:'aquaponics',name:'鱼菜共生水厂',x:9,side:1,color:'energy'}
  ];
  function material(id,color,extra){
    if(!cache.materials[id]){
      const m=new T.MeshStandardMaterial({color,roughness:.77,metalness:.24,...extra});
      if(window.AEGIS_MATERIALS)window.AEGIS_MATERIALS.apply(m,id);
      m.envMapIntensity=.32;cache.materials[id]=m;
    }
    return cache.materials[id];
  }
  function polyhedron(points,faces){
    const a=[];faces.forEach(f=>f.forEach(i=>a.push(...points[i])));
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(a,3));g.computeVertexNormals();return g;
  }
  // Rev.J | Eight chines per station. XZ plans run about -Y. Cycling XYZ
  // gives the transverse version with the same outward winding, even at the bow.
  function loft(stations,axial=false,grid=null){
    const pts=[],faces=[],uv=[];
    function tri(a,b,c,u,v,w){faces.push([a,b,c]);if(grid)uv.push(...u,...v,...w);}
    for(const [y,w,d,x=0,z=0,cut=.14] of stations){
      const a=w*.5,b=d*.5,c=w*cut,k=d*cut;
      for(const [u,v] of [[-a+c,-b],[a-c,-b],[a,-b+k],[a,b-k],[a-c,b],[-a+c,b],[-a,b-k],[-a,-b+k]]){
        pts.push(axial?[y,v+z,u+x]:[u+x,y,v+z]);
      }
    }
    let panes=0;
    for(let j=0;j<stations.length-1;j++){
      let start=0;
      for(let i=0;i<8;i++){
        const a=j*8+i,b=j*8+(i+1)%8,cols=grid?(i%2?1:grid[i%4===0?0:1]):0;
        const u=start/32,v=(start+cols)/32,h=grid?grid[2]/32:0;
        tri(a,a+8,b+8,[u,0],[u,h],[v,h]);tri(a,b+8,b,[u,0],[v,h],[v,0]);
        if(grid)panes+=cols*grid[2];start+=cols;
      }
    }
    const n=pts.length-8,o=[0,0];
    for(let i=1;i<7;i++){tri(0,i,i+1,o,o,o);tri(n,n+i+1,n+i,o,o,o);}
    const geo=polyhedron(pts,faces);
    if(grid){geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.userData.panes=panes;}
    return geo;
  }
  // A mipmapped, deterministic 32x32 apartment atlas. Tint and luminance are
  // separate, so black-start can dim the occupied rooms on its material clones.
  function curtainWall(){
    const pitch=16,size=pitch*32,rng=seeded(218701),base=new Uint8Array(size*size*4),lit=new Uint8Array(base.length);
    for(let row=0;row<32;row++){
      const floor=.16+rng()*.47;
      for(let col=0;col<32;col++){
        const active=rng()<floor,level=.62+rng()*.38,cool=rng()<.18;
        const glow=active?(cool?[131,218,255]:[255,176+Math.round(39*rng()),99]):[0,0,0];
        for(let y=0;y<pitch;y++)for(let x=0;x<pitch;x++){
          const i=((row*pitch+y)*size+col*pitch+x)*4,open=x>1&&x<14&&y>3&&y<13;
          const frame=(y===1||x===0)&&((row+1)%4===0||col%6===0);
          const c=frame?[131,160,177]:open?[40,72,92]:[14,29,43];
          for(let k=0;k<3;k++){
            base[i+k]=c[k]*(open?level:1);
            lit[i+k]=open?glow[k]*level*(y<6?.78:1):0;
          }
          base[i+3]=lit[i+3]=255;
        }
      }
    }
    function texture(data){
      const t=new T.DataTexture(data,size,size);t.colorSpace=T.SRGBColorSpace;
      t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
      t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t;
    }
    const wall=new T.MeshStandardMaterial({map:texture(base),emissiveMap:texture(lit),emissive:0xfff9ee,emissiveIntensity:1.68,roughness:.32,metalness:.38,envMapIntensity:.45});
    wall.name='GX / occupied curtain wall';cache.materials.windows=wall;
  }
  function setup(){
    const g=cache.geometries;if(g.box)return;
    g.box=new T.BoxGeometry(1,1,1);g.cylinder=new T.CylinderGeometry(.5,.5,1,12);
    g.hex=new T.CylinderGeometry(.5,.5,1,6);g.taper=new T.CylinderGeometry(.29,.5,1,6);
    g.sphere=new T.IcosahedronGeometry(1,1);g.rock=new T.IcosahedronGeometry(1,0);
    g.cone=new T.ConeGeometry(.5,1,7);g.dome=new T.SphereGeometry(1,20,10,0,TAU,0,PI/2);
    g.coil=new T.TorusGeometry(1,.065,6,24);g.arc=new T.TorusGeometry(1,.035,5,8,TAU/18*.86);
    g.tube=new T.CylinderGeometry(.5,.5,1,16,1,true);
    g.nozzle=new T.LatheGeometry([[.22,.4],[.31,.25],[.46,-.4],[.38,-.4],[.24,.2],[.15,.4]].map(p=>new T.Vector2(...p)),20);
    // Closed pressure envelope: straight walls, vaulted roof, sealed end caps.
    // Unit coordinates span X ±.5, Z ±.5 and Y 0..1; one shared mesh for all ten zones.
    const profile=[[-.5,0],[-.5,.5],[-.46,.72],[-.34,.9],[-.18,.98],[0,1],[.18,.98],[.34,.9],[.46,.72],[.5,.5],[.5,0]],pv=[],pf=[];
    for(const x of [-.5,.5])profile.forEach(([z,y])=>pv.push([x,y,z]));
    const pn=profile.length;
    for(let i=0;i<pn;i++){const j=(i+1)%pn;pf.push([i,j,j+pn],[i,j+pn,i+pn]);}
    for(let i=1;i<pn-1;i++){pf.push([0,i+1,i],[pn,pn+i,pn+i+1]);}
    g.pressure=polyhedron(pv,pf);
    const faces=[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[3,7,6],[3,6,2],[0,4,7],[0,7,3],[1,2,6],[1,6,5]];
    // The rings advance X then Z, so the top must run opposite their order (+Y).
    g.terrace=polyhedron([[-.5,-.5,-.37],[.36,-.5,-.37],[.36,-.5,.37],[-.5,-.5,.37],[-.5,.5,-.5],[.5,.5,-.5],[.5,.5,.5],[-.5,.5,.5]],faces.map(([a,b,c])=>[a,c,b]));
    g.bow=polyhedron([[-.5,-.5,-.5],[-.5,-.5,.5],[.5,-.28,-.11],[.5,-.28,.11],[-.5,.5,-.5],[-.5,.5,.5],[.5,.1,-.11],[.5,.1,.11]],[[0,2,3],[0,3,1],[4,5,7],[4,7,6],[0,4,6],[0,6,2],[1,3,7],[1,7,5],[0,1,5],[0,5,4],[2,6,7],[2,7,3]]);
    // Outer armour with a swept heel, a projecting shoulder and two bevels.
    g.shield=loft([[-.5,.73,.62,-.09],[-.34,.94,.96,-.033],[.24,1,1],[.43,.94,.87,.02],[.5,.83,.60,.04]]);
    g.podium=loft([[-.5,.88,.88],[-.32,1,1],[.32,1,1],[.5,.88,.88]]);
    g.sail=loft([[-.5,1,1],[.26,.68,.75,.12],[.5,.29,.48,.3]]);
    // The prow stations use physical metres/212.5: [X, beam, depth, Z, Y, bevel].
    g.ram=loft([[12.24,8.1,2.21,0,2.41],[14.95,8.18,2.12,0,2.47],[16.52,7.41,1.83,0,2.6],[18.2,5.31,1.41,0,2.82],[19.44,2.46,.78,0,3.03],[19.91,.88,.37,0,3.16]],true);
    g.mantle=loft([[12.3,8.45,.64,0,3.55],[15.33,8.66,.75,0,3.56],[16.91,7.58,.7,0,3.63],[18.54,5.17,.57,0,3.72],[19.73,1.96,.39,0,3.77],[20,.77,.21,0,3.8]],true);
    g.keel=loft([[-17.15,2.34,.32,0,1.14],[-14.82,5.52,1.17,0,1.15],[-8.5,6.29,1.13,0,1.03],[6.8,6.54,1.13,0,1.03],[13.34,5.43,1.35,0,1.26],[16.53,3.66,1.28,0,1.89],[18.95,1.38,.48,0,2.66],[19.76,.52,.22,0,2.99]],true);
    g.visor=loft([[14.16,3.84,.28,0,3.92],[15.8,3.66,.63,0,4.16],[16.87,3.14,.43,0,4.14],[18.2,1.7,.14,0,4.04],[19.32,.48,.08,0,3.98]],true);
    // Facades are entire load-bearing volumes (not planes over unrelated towers).
    for(const [id,cols,ends,rows,taper,drift] of [['ribbon',22,3,3,1,0],['block',8,8,9,.95,0],['needle',7,9,26,.69,.12],['citadel',10,13,40,.62,.16]]){
      g[id]=loft([[-.5,1,1,0,0,.09],[.5,taper,taper,drift,0,.09]],false,[cols,ends,rows]);
    }
    curtainWall();
    if(window.AEGIS_MATERIALS)Object.values(g).forEach(geo=>window.AEGIS_MATERIALS.uv(geo));
    material('armor',0x526780,{metalness:.57,roughness:.58});material('bone',0xbdcbd3,{metalness:.36,roughness:.55});
    material('ivory',0xfffaf0,{metalness:.17,roughness:.49});material('dark',0x1b3043,{metalness:.52,roughness:.64});
    material('track',0x101c29);material('steel',0x899fb3,{metalness:.7,roughness:.52});material('copper',0xca945f,{metalness:.66,roughness:.49});
    material('vermilion',0xb42d20,{metalness:.29,roughness:.51});
    material('glass',0x97cbbd,{transparent:true,opacity:.24,roughness:.22,metalness:.1,depthWrite:false,side:T.DoubleSide});
    const pressureMaterial=material('pressure',0x9fcac4,{transparent:true,opacity:.12,roughness:.18,metalness:.08,depthWrite:false,side:T.DoubleSide});
    pressureMaterial.opacity=.12;pressureMaterial.forceSinglePass=true;
    material('water',0x417f85,{roughness:.2,metalness:.28});material('leaf',0x396b4c,{roughness:1,metalness:0});
    material('field',0x97a166,{roughness:1,metalness:0});material('sand',0xc6a575,{roughness:1,metalness:0});
    material('ice',0xc2d9d0,{roughness:.65,metalness:.05});material('coral',0xb97863,{roughness:1,metalness:0});
    material('light',0xffcd8b,{emissive:0xffa746,emissiveIntensity:1.69,roughness:.45});
    material('energy',0xc3f4ff,{emissive:0x69e2ff,emissiveIntensity:1.86,roughness:.33});
    material('burn',0x9a6550,{emissive:0xe98439,emissiveIntensity:.12,roughness:.62});
  }
  function seeded(seed){let a=seed;return()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296;};}
  function batch(name){
    const root=new T.Group();root.name=name;
    const lists=new Map(),dummy=new T.Object3D(),up=new T.Vector3(0,1,0);
    function add(shape,mat,x,y,z,w,h,d,rx=0,ry=0,rz=0){
      const key=shape+'|'+mat;if(!lists.has(key))lists.set(key,[]);
      dummy.position.set(x,y,z);dummy.rotation.set(rx,ry,rz);dummy.scale.set(w,h,d);dummy.updateMatrix();
      const list=lists.get(key);list.push(dummy.matrix.clone());return{key,index:list.length-1};
    }
    function beam(a,b,width,mat='steel',depth=width){
      const av=new T.Vector3(...a),bv=new T.Vector3(...b),len=av.distanceTo(bv);if(len<1e-6)return;
      dummy.position.copy(av).add(bv).multiplyScalar(.5);dummy.quaternion.setFromUnitVectors(up,bv.sub(av).normalize());dummy.scale.set(width,len,depth);dummy.updateMatrix();
      const key='box|'+mat;if(!lists.has(key))lists.set(key,[]);lists.get(key).push(dummy.matrix.clone());
    }
    const box=(x,y,z,w,h,d,mat='armor',rx=0,ry=0,rz=0)=>add('box',mat,x,y,z,w,h,d,rx,ry,rz);
    const cyl=(x,y,z,r,h,mat='steel',rx=0,ry=0,rz=0)=>add('cylinder',mat,x,y,z,r*2,h,r*2,rx,ry,rz);
    function finish(){
      root.userData.batches={};lists.forEach((list,key)=>{
        const [shape,mat]=key.split('|'),mesh=new T.InstancedMesh(cache.geometries[shape],cache.materials[mat],list.length);
        list.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.name=name+'-'+key;mesh.castShadow=!['glass','light','energy','water'].includes(mat);mesh.receiveShadow=mat!=='glass';
        mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.StaticDrawUsage);root.userData.batches[key]=mesh;root.add(mesh);
      });return root;
    }
    return{root,add,box,cyl,beam,finish};
  }
  function anchor(parent,id,pos){const a=new T.Object3D();a.name='gx-anchor-'+id;a.position.fromArray(pos);parent.add(a);return a;}
  function rail(b,a,c,height=.18){
    b.beam([a[0],a[1]+height,a[2]],[c[0],c[1]+height,c[2]],.022,'copper');
    const count=Math.max(1,Math.ceil(new T.Vector3(...a).distanceTo(new T.Vector3(...c))/.8));
    for(let i=0;i<=count;i++){const t=i/count,x=a[0]+(c[0]-a[0])*t,y=a[1]+(c[1]-a[1])*t,z=a[2]+(c[2]-a[2])*t;b.box(x,y+height/2,z,.025,height,.025,'steel');}
  }
  function stair(b,x,y,z,run,rise,width,alongZ=false){
    const n=Math.max(3,Math.ceil(rise/.12));for(let i=0;i<n;i++){
      const u=(i+.5)/n-.5;b.box(x+(alongZ?0:u*run),y+(i+.5)/n*rise,z+(alongZ?u*run:0),alongZ?width:run/n,.075,alongZ?run/n:width,'bone');
    }
    for(const side of [-1,1]){
      const a=[x-(alongZ?side*width*.45:run/2),y,z+(alongZ?-run/2:side*width*.45)],c=[x+(alongZ?-side*width*.45:run/2),y+rise,z+(alongZ?run/2:side*width*.45)];
      b.beam(a,c,.055,'dark');rail(b,a,c,.2);
    }
  }
  function tree(b,x,y,z,r,kind=0){
    b.cyl(x,y+r*.4,z,.025,r*.8,'dark');
    if(kind%3===0)b.add('cone','leaf',x,y+r*1.25,z,r*1.1,r*1.9,r*1.1);
    else{b.add('sphere',kind%3===1?'leaf':'field',x,y+r*1.2,z,r*.75,r*.9,r*.75);b.add('sphere','leaf',x+r*.35,y+r*.95,z+r*.2,r*.55,r*.55,r*.55);}
  }
  function roofGarden(b,x,y,z,w,d){b.box(x,y,z,w,.045,d,'field');tree(b,x-w*.25,y,z,.16,2);}
  // All curtain walls are nested between their own sill and roof. Proportional
  // setbacks preserve contact even on the shorter buildings below the vault.
  function building(b,x,y,z,w,d,h,type,metrics){
    metrics.buildings++;metrics.buildingTypes[type]++;
    const top=y+h;
    b.add('podium','armor',x,y+.034,z,w*1.09,.105,d*1.06);
    if(type===0){ // three irrigated setbacks
      for(let k=0;k<3;k++){
        const q=1-k*.19,u=x-k*w*.076,f=y+k*h/3;
        b.add('block','windows',u,f+h/6,z,w*q,h/3,d*q);
        b.add('podium',k===1?'bone':'ivory',u,f+h/3-.02,z,w*q*1.09,.092,d*q*1.11);
        b.box(u+w*q*.39,f+h/6,z,w*q*.12,h/3,d*q*.86,'ivory');
        if(k===2)roofGarden(b,u,f+h/3+.045,z,w*q*.83,d*q*.82);
      }
    }else if(type===1){ // twin piers and a glazed sky lobby
      for(const side of [-1,1]){
        b.add('block','windows',x+side*w*.34,y+h*.44,z,w*.31,h*.88,d*.75);
        b.box(x+side*w*.46,y+h*.44,z,w*.115,h*.88,d*.83,'ivory');
      }
      b.add('podium','ivory',x,y+h*.83,z,w*1.08,.14,d);
      b.add('ribbon','windows',x,y+h*.91,z,w*.99,h*.18,d*.93);
      b.add('podium','steel',x,top,z,w*1.06,.07,d);
    }else if(type===2){ // tapered utility core with three mechanical floors
      b.add('needle','windows',x,y+h*.47,z,w,h*.94,d);
      for(let k=1;k<=3;k++){
        const t=k*.25,r=1.1-t*.32;
        b.add('podium',k===3?'vermilion':'ivory',x+w*t*.12,y+h*.94*t,z,w*r,.115,d*r);
      }
      b.add('taper','steel',x+w*.12,y+h*.96,z,w*.81,h*.14,d*.84);
      b.cyl(x+w*.12,top+.14,z,.022,.32,'copper');
    }else if(type===3){ // fin on the lee side of a blade tower
      b.add('needle','windows',x,y+h*.5,z,w*.86,h,d);
      b.add('sail','ivory',x-w*.35,y+h*.51,z,w*.41,h*1.02,d*1.12);
      b.add('podium','ivory',x+w*.11,top,z,w*.86,.112,d*.82);
      b.beam([x+w*.37,y,z],[x+w*.37,top,z],.08,'copper');
      b.add('podium','bone',x+w*.16,y+h*.72,z,w*.94,.102,d*.93);
      roofGarden(b,x+w*.11,top+.062,z,w*.56,d*.69);
    }else if(type===4){ // barrel market
      b.add('block','windows',x,y+h*.28,z,w,h*.56,d);
      b.add('podium','ivory',x,y+h*.55,z,w*1.08,.09,d*1.06);
      b.add('dome','steel',x,y+h*.56,z,w*.51,h*.44,d*.51);
    }else if(type===5){ // elevated atrium
      for(const a of [-1,1])for(const c of [-1,1])b.box(x+a*w*.35,y+h*.15,z+c*d*.35,.085,h*.3,.085,'copper');
      b.add('podium','bone',x,y+h*.28,z,w*1.03,.11,d*1.04);
      b.add('block','windows',x,y+h*.63,z,w,h*.7,d);
      b.add('podium','ivory',x,top-.025,z,w,.098,d);roofGarden(b,x,top+.022,z,w*.75,d*.76);
    }else if(type===6){ // climate institute
      b.add('block','windows',x,y+h*.34,z,w,h*.68,d);
      b.add('podium','bone',x,y+h*.67,z,w*1.07,.1,d*1.09);
      b.add('cone','ivory',x,y+h*.83,z,w*1.17,h*.34,d*1.17,0,PI/4);
      b.box(x+w*.32,y+h*.41,z,w*.18,h*.82,d*1.01,'armor');
    }else{ // shifting observation stack
      b.box(x-w*.22,y+h*.5,z,w*.31,h,d*.64,'steel');
      for(let k=0;k<3;k++){
        const u=x+(k%2?.12:-.05)*w,f=y+h*(.11+k*.292),q=1-k*.12;
        b.add('block','windows',u,f+h*.143,z,w,h*.286,d*q);
        b.add('podium',k===1?'bone':'ivory',u,f+h*.283,z,w*1.12,.105,d*q*1.14);
      }
      b.beam([x-w*.22,y,z],[x+w*.4,y+h*.24,z],.075,'copper');
    }
  }
  // The offset council lantern leans towards the prow. Shallow stays run to
  // the long deck; steeper fans terminate at each outer promenade's abutment.
  function crown(b,y,metrics){
    const x=-.21,z=-.24;
    metrics.crownHeight=y+4.89;
    b.add('podium','ivory',0,y+.16,0,2.71,.38,2.47);
    b.add('citadel','windows',x,y+1.96,z,1.45,3.72,1.47);
    b.add('sail','ivory',-.98,y+2.18,-.29,.86,4.36,1.62);
    b.add('sail','vermilion',-.88,y+2.2,-.3,.39,4.4,1.76);
    b.add('sail','ivory',.67,y+1.65,-.24,.65,3.3,1.17,0,PI);
    b.add('needle','windows',.57,y+1.49,.65,.65,2.98,.79);
    for(const [level,w,d,tint] of [[.78,2.42,2.16,'ivory'],[2.95,2.28,1.95,'bone'],[3.74,1.93,1.51,'ivory']]){
      b.add('podium',tint,-.02,y+level,-.04,w,.145,d);
      b.add('podium','energy',-.02,y+level-.078,-.04,w*.95,.049,d*.96);
    }
    b.add('ribbon','windows',.13,y+3.93,-.06,2.16,.27,1.56);
    b.add('podium','ivory',.18,y+4.08,-.06,2.58,.19,1.83);
    b.add('podium','vermilion',.44,y+4.175,-.07,1.53,.071,1.18);
    b.add('sail','bone',-.42,y+4.31,-.28,.65,.57,.93);
    b.cyl(-.24,y+4.62,-.28,.032,.45,'steel');
    b.add('sphere','energy',-.24,y+4.83,-.28,.06,.06,.06);
    for(const side of [-1,1]){
      b.beam([-.91,y+.15,side*.87],[.01,y+3.74,side*.59],.085,'ivory');
      b.beam([-.87,y+.15,side*.89],[.05,y+3.74,side*.61],.033,'energy');
    }
  }
  function ecology(side,metrics){
    const g=new T.Group();g.name=side<0?'gx-ecology-port-five-biomes':'gx-ecology-starboard-four-biomes';
    const deck=batch(g.name+'-load-frame');deck.add('terrace','steel',0,-.2,0,24.3,.48,2.9);deck.box(0,.065,0,24,.07,2.72,'bone');
    for(const z of [-1.28,1.28]){deck.box(0,.14,z,23.8,.12,.12,'water');rail(deck,[-11.8,.17,z],[11.8,.17,z]);}
    for(const x of [-10,-5,0,5,10]){deck.add('terrace','dark',x,-.48,0,.45,.48,2.6);deck.beam([x,-.65,-1.25],[x,.05,1.25],.07,'copper');}
    // Edge concourse travels with its biome rather than staying on the hull.
    for(let i=0;i<12;i++){
      const x=-11+i*2;
      deck.add('podium',i===1||i===10?'vermilion':'ivory',x,-.18,side*1.31,1.97,.53,.45);
      deck.add('ribbon','windows',x,-.17,side*1.52,1.74,.21,.15);
      deck.box(x+.58,-.035,side*1.52,.37,.047,.08,'light');
      deck.beam([x,-.36,side*1.35],[x,-.53,-side*.5],.12,'dark');
    }
    g.add(deck.finish());
    for(const eco of ECOLOGY.filter(e=>e.side===side)){
      const b=batch('gx-biome-'+eco.id),w=side<0?4.35:5.45,rand=seeded(eco.x*100+85000);
      b.add('terrace',eco.color,0,.14,0,w,.16,2.18);b.box(0,.26,-1.02,w*.91,.05,.14,'dark');
      if(eco.id==='rainforest'){
        b.add('dome','glass',0,.27,0,1.85,1.7,.98);metrics.glazingShells++;
        for(let i=0;i<13;i++)tree(b,(rand()-.5)*3.15,.27,(rand()-.5)*1.45,.28+rand()*.28,i%2+1);
        for(const x of [-1.1,0,1.1]){b.beam([x,.3,-.95],[x,1.68,-.35],.035,'ivory');b.beam([x,1.68,-.35],[x,1.68,.35],.035,'ivory');b.beam([x,1.68,.35],[x,.3,.95],.035,'ivory');}
        b.box(0,.28,.65,3.2,.04,.19,'water');
      }else if(eco.id==='desert'){
        for(let i=0;i<5;i++)b.add('sphere','sand',-1.5+i*.7,.24,(i%2-.5)*.85,.75,.16+rand()*.18,.55);
        for(const x of [-1.2,.1,1.3]){b.cyl(x,.65,.1,.055,.66,'leaf');b.beam([x,.65,.1],[x+.19,.65,.1],.06,'leaf');b.cyl(x+.19,.76,.1,.034,.25,'leaf');}
        b.add('hex','bone',-.55,.4,-.66,.68,.35,.57);b.add('cone','copper',-.55,.78,-.66,.94,.42,.77);
        for(const x of [-1.6,1.55])b.add('cone','ivory',x,.88,.68,.75,.16,.7,0,PI/6);
      }else if(eco.id==='wetland'){
        b.box(0,.24,0,3.95,.04,1.7,'water');
        for(let i=0;i<7;i++){const x=-1.6+i*.53,z=Math.sin(i*2)*.5;b.add('sphere','field',x,.26,z,.32,.1,.3);tree(b,x,.29,z,.32,1);for(const sign of [-1,1])b.beam([x,.65,z],[x+sign*.22,.25,z+.15],.025,'dark');}
        b.box(0,.44,.75,3.9,.06,.22,'copper');for(const x of [-1.5,0,1.5])b.box(x,.31,.75,.06,.25,.06,'steel');
      }else if(eco.id==='alpine'){
        for(let i=0;i<5;i++){const h=.4+rand()*.9;b.add('rock',i%2?'ice':'steel',-1.4+i*.7,.28+h*.35,(rand()-.5)*.8,.57,h,.65);}
        b.box(0,.27,.7,3.8,.05,.24,'water');for(let i=0;i<6;i++)tree(b,-1.65+i*.6,.28,-.7,.18+i%2*.08,0);
        b.add('hex','ivory',1.35,.56,.35,.6,.6,.6);b.cyl(1.35,1.14,.35,.025,.6,'copper');
      }else if(eco.id==='orchard'){
        for(let j=0;j<3;j++){const y=.25+j*.14,z=-.66+j*.65;b.add('terrace','field',0,y,z,3.9,.19,.58);for(let i=0;i<5;i++)tree(b,-1.5+i*.75,y+.1,z,.23,2);}
        stair(b,1.85,.23,0,1.65,.42,.32,true);b.add('hex','sand',-1.75,.67,.75,.28,.3,.28);
      }else if(eco.id==='reef'){
        b.add('dome','glass',-.45,.25,0,2.03,.82,.98);metrics.glazingShells++;b.add('dome','water',-.45,.26,0,1.9,.25,.87);
        for(let i=0;i<11;i++){const x=-2+rand()*3.4,z=(rand()-.5)*1.3;b.add('rock',i%2?'coral':'sand',x,.4,z,.18,.2+rand()*.25,.2);}
        for(const z of [-.6,.6]){b.cyl(2,.6,z,.29,.7,'ivory');b.add('coil','copper',2,.98,z,.28,.28,.28,PI/2);}
        b.box(0,.31,1.04,4.8,.07,.14,'water');
      }else if(eco.id==='bamboo'){
        for(let i=0;i<18;i++){const x=(rand()-.5)*4.7,z=(rand()-.5)*1.5,h=.6+rand()*.65;b.cyl(x,.27+h*.5,z,.034,h,'leaf');b.add('cone','field',x+.08,.27+h*.85,z,.3,.13,.23,0,0,-.35);}
        b.box(0,.31,.83,4.8,.07,.22,'copper');for(const x of [-2,0,2]){b.box(x,.85,0,.045,1.2,.045,'steel');b.add('cone','ivory',x,1.44,0,.8,.1,1.65,0,PI/4);}
      }else if(eco.id==='grain'){
        for(let j=0;j<4;j++){const z=-.72+j*.48;b.box(0,.27,z,4.9,.08,.35,j%2?'field':'sand');for(let k=0;k<6;k++)b.box(-2.1+k*.83,.34,z,.43,.06,.27,j%2?'sand':'field');}
        b.cyl(2,.62,.65,.3,.72,'bone');b.add('cone','steel',2,1.05,.65,.65,.19,.65);b.box(-1.9,.48,.75,.5,.2,.26,'armor');
      }else{
        for(const x of [-1.65,-.55,.55]){b.cyl(x,.48,0,.43,.46,'ivory');b.cyl(x,.72,0,.36,.025,'water');b.add('coil','copper',x,.77,0,.43,.43,.43,PI/2);}
        for(let k=0;k<3;k++){b.box(0,.42+k*.32,-.7,4.4,.07,.4,'steel');b.box(0,.48+k*.32,-.7,4.25,.035,.32,'field');}
        b.cyl(1.85,.95,.1,.32,1.4,'bone');b.add('taper','copper',1.85,1.75,.1,.82,.3,.82);b.cyl(.15,.33,.79,.08,4.7,'water',0,0,PI/2);
        for(const x of [-1.65,.55,1.85])b.cyl(x,.48,.5,.045,.7,'copper',PI/2);
      }
      const district=b.finish();district.position.x=eco.x;district.userData.ecology={...eco};g.add(district);metrics.ecology.push({id:eco.id,name:eco.name,side,x:eco.x,width:w});
    }
    return g;
  }
  function build(){
    setup();cache.refs++;
    const root=new T.Group();root.name='GX-01 / GAIA';
    const metrics={buildings:0,buildingTypes:Array(8).fill(0),cityDistricts:7,trackPods:32,suspensionBogies:96,glazingShells:0,biosphereDistricts:9,ecology:[],lengthMetres:8500,metresPerUnit:212.5,nozzles:6,radiatorWings:6,deploySupports:6};
    const skeleton=batch('gx-foundation-twin-load-spines'),armorPort=batch('gx-port-segmented-armor'),armorStarboard=batch('gx-starboard-segmented-armor'),interior=batch('gx-internal-energy-water-decks'),tracks=batch('gx-suspended-track-bogies'),harbour=batch('gx-stern-open-harbour'),archive=batch('gx-forward-civilisation-vault');
    const deck=3.75;
    for(const z of [-2.35,2.35]){
      skeleton.add('terrace','dark',-1,1.57,z,33,1.4,2.85);skeleton.add('terrace','steel',-1,2.3,z,35,.24,3);skeleton.box(-1,2.48,z,34,.1,2.76,'bone');
      for(let i=0;i<16;i++)skeleton.add('terrace','steel',-16.8+i*2.15,1.72,z,.2,1.35,3.1);
    }
    skeleton.add('terrace','dark',-.7,2.2,0,32,.75,3.2);
    for(const [shape,mat] of [['keel','dark'],['ram','armor'],['mantle','ivory'],['visor','vermilion']])skeleton.add(shape,mat,0,0,0,1,1,1);
    // The dark reveal under the porcelain brow carries a recessed running light.
    for(const side of [-1,1]){
      const knuckles=[[14.95,3.15,4.09],[16.52,3.24,3.705],[18.2,3.29,2.655],[19.44,3.29,1.23],[19.91,3.26,.44]];
      for(let j=1;j<knuckles.length;j++){
        const [x,y,z]=knuckles[j-1],[u,v,w]=knuckles[j];
        skeleton.beam([x,y,z*side],[u,v,w*side],.21,'dark');
        skeleton.beam([x,y+.02,(z+.1)*side],[u,v+.02,(w+.1)*side],.05,'energy');
        skeleton.beam([x,y-.28,z*side],[u,v-.28,w*side],.13,'bone');
      }
      skeleton.add('shield','ivory',15.28,2.33,side*4,3.85,1.22,1.04,0,side*.24);
      skeleton.add('shield','vermilion',16.82,2.61,side*3.33,2.73,.64,.94,0,side*.53);
      skeleton.add('shield','bone',17.9,2.78,side*2.49,2.19,.53,.84,0,side*.73);
      skeleton.add('podium','armor',14.9,3.94,side*2.55,3.28,.25,.94,0,side*.14);
      for(let j=0;j<8;j++)skeleton.box(14+j*.29,4.065,side*(2.68-j*.04),.12,.038,.62,'dark',0,side*.14);
      // Lower strakes and compression webs connect the keel to the forward bogies.
      skeleton.beam([12,1.29,side*2.35],[16.38,1.9,side*1.76],.24,'steel');
      skeleton.beam([16.38,1.9,side*1.76],[19.36,2.89,side*.38],.22,'steel');
      skeleton.beam([13.7,1.97,side*3.67],[16.41,1.43,side*4.21],.45,'dark');
      skeleton.beam([15.88,1.41,side*4.3],[16.25,2.38,side*3.59],.31,'steel');
    }
    skeleton.add('ribbon','windows',15.9,4.36,0,1.33,.34,2.83);
    skeleton.add('podium','ivory',15.9,4.54,0,1.53,.14,3.1);
    skeleton.box(15.9,4.61,0,1.31,.04,.24,'vermilion');
    skeleton.box(-.3,3.56,0,31.8,.17,7.8,'steel');
    for(let i=0;i<18;i++){
      const x=-16.7+i*1.9;skeleton.box(x,2.92,0,.13,.34,8.1,'dark');
      for(const side of [-1,1]){skeleton.beam([x,1.12,side*1.2],[x,3.15,side*4.15],.1,'copper');skeleton.box(x,3.64,side*4.1,.15,.1,.15,'light');}
    }
    // Two removable belts. Each light or hatch is registered to its own belt,
    // including the deeper logistics doors, so a cut never leaves a light behind.
    metrics.armorPanels=0;
    for(const side of [-1,1]){
      const b=side<0?armorPort:armorStarboard;
      b.box(-.6,2.52,side*4.18,30.9,1.8,.81,'dark');
      for(let i=0;i<15;i++){
        const x=-14.7+i*2.02,port=i===1||i===6||i===11,red=i===2||i===12;
        const z=4.56+.34*Math.sin(i/14*PI),coat=red?'vermilion':i%5===4?'armor':'bone';
        b.add('shield','armor',x,2.25,side*(z-.28),2.1,1.68,1.31);
        b.add('shield',coat,x,2.39,side*z,2,1.26,1.12);metrics.armorPanels++;
        b.add('podium',red?'vermilion':'ivory',x,3.48,side*(z-.11),2.03,.36,1.58);
        b.add('ribbon','windows',x,3.14,side*z,1.99,.38,1.11);
        b.box(x,2.98,side*(z+.54),1.82,.045,.12,'steel');
        b.box(x+.57,3.35,side*(z+.653),.48,.055,.08,'energy');
        b.box(x,1.72,side*(z+.04),1.75,.14,.94,'dark');
        if(port){
          b.add('podium','dark',x,2.37,side*(z+.54),1.65,.84,.21);
          b.box(x,2.03,side*(z+.74),1.66,.1,.55,'steel');
          for(let j=0;j<6;j++)b.box(x-.65+j*.26,2.09,side*(z+.99),.11,.04,.05,'light');
          for(const end of [-1,1]){
            b.box(x+end*.71,2.38,side*(z+.68),.08,.63,.23,'vermilion');
            b.box(x+end*.62,2.39,side*(z+.66),.034,.5,.048,'energy');
          }
          for(let j=0;j<3;j++)b.box(x-.41+j*.41,2.26,side*(z+.71),.37,.34,.26,j===0?'armor':'steel');
        }else{
          b.box(x+.06,2.36,side*(z+.554),1.44,.064,.056,'dark');
          b.box(x+.5,2.36,side*(z+.59),.43,.036,.022,'light');
          for(let j=0;j<(red?2:4);j++)b.box(x-.58+j*.16,2.45,side*(z+.556),.082,.54,.079,red?'ivory':'armor',0,0,-.31);
          b.box(x+.63,2.61,side*(z+.565),.26,.08,.033,red?'ivory':'vermilion');
        }
      }
      b.box(-.6,3.65,side*4.05,31.53,.16,.69,'steel');
      rail(b,[-16.2,3.7,side*4.16],[15.1,3.7,side*4.16],.17);
    }
    const spokes=[];
    for(const side of [-1,1])for(let i=0;i<16;i++){
      const x=-17.5+i*2.22,z=side*(i%3===0?4.72:4.44),len=1.96;
      tracks.box(x,.64,z,len,.88,1.26,'track');tracks.add('terrace','steel',x,1.17,z,len+.12,.18,1.53);
      tracks.box(x,1.5,z-side*.36,.3,.45,.38,'dark');
      tracks.beam([x-.68,1.23,z],[x-.24,1.74,z-side*.52],.1,'bone');tracks.beam([x+.68,1.23,z],[x+.24,1.74,z-side*.52],.1,'bone');
      for(const k of [-1,1]){tracks.cyl(x+k*.53,1.42,z-side*.23,.065,.6,'copper',0,0,k*.48);tracks.add('coil','dark',x+k*.53,1.4,z-side*.23,.11,.22,.11,PI/2);}
      for(let j=0;j<3;j++){
        const wx=x-.6+j*.6,wz=z+side*.69;tracks.cyl(wx,.58,wz,.38,.11,'steel',PI/2);tracks.cyl(wx,.58,wz+side*.08,.14,.055,'copper',PI/2);
        tracks.beam([x+(j-1)*.3,1.1,wz],[wx,.58,wz],.085,'bone');
        for(let k=0;k<2;k++){const ref=tracks.box(wx,.58,wz+side*.12,.5,.03,.035,'dark',0,0,k*PI/2);spokes.push({...ref,x:wx,y:.58,z:wz+side*.12,angle:k*PI/2});}
      }
      for(let k=0;k<10;k++){const xx=x-.88+k*.195;tracks.box(xx,.065,z,.15,.13,1.43,'steel');tracks.box(xx,1.075,z,.15,.1,1.43,'dark');}
      for(const end of [-1,1]){tracks.box(x+end*.94,.56,z,.14,.68,1.36,'steel',0,0,end*.18);tracks.box(x+end*.8,1.22,z+side*.76,.1,.055,.04,'light');}
    }
    // Accessible machine decks: the loops terminate in pumps, tanks and distribution manifolds.
    for(let layer=0;layer<3;layer++){
      const y=1.74+layer*.54;interior.box(-.1,y,0,29.8,.065,7.75,'steel');
      for(const side of [-1,1])for(let i=0;i<8;i++){
        const x=-11.7+i*3.15;interior.box(x,y+.13,side*2.8,2.25,.18,.84,'dark');interior.box(x,y+.24,side*2.8,2.1,.035,.76,layer===0?'water':'field');
        if(layer>0)for(let k=0;k<3;k++)interior.box(x-.65+k*.65,y+.29,side*2.8,.24,.06,.68,'leaf');
      }
      for(const x of [-11,-5,1,7,13]){interior.box(x,y+.25,0,.16,.48,1.1,'bone');interior.box(x,y+.16,3.7,.26,.1,.08,'light');}
    }
    for(const side of [-1,1]){
      interior.cyl(-.9,2.65,side*1.18,.24,28.8,'copper',0,0,PI/2);interior.cyl(-.9,2.65,side*1.18,.13,29,'energy',0,0,PI/2);
      for(let i=0;i<13;i++)interior.add('coil',i%3?'steel':'energy',-14+i*2.2,2.65,side*1.18,.39,.39,.39,0,PI/2);
      for(let i=0;i<5;i++){const x=-10+i*4.6;interior.cyl(x,2.7,side*2.15,.33,.84,'water');interior.cyl(x,3.16,side*2.15,.23,.09,'bone');interior.cyl(x,2.65,side*1.65,.065,.92,'steel',PI/2);}
      interior.cyl(-.4,3.19,side*3.65,.07,28.7,'water',0,0,PI/2);
    }
    for(const x of [-8,-2,4]){interior.cyl(x,2.66,0,.56,1.6,'dark',0,0,PI/2);for(let k=0;k<4;k++)interior.add('coil',k%2?'energy':'copper',x-.6+k*.4,2.66,0,.63,.63,.63,0,PI/2);}
    // Seven named urban districts. Terraces and circulation connect every elevated mass.
    const city=new T.Group();city.name='gx-seven-city-archipelago';const cityDistricts=[];
    const urban=[['forge','工坊城',-11.9,0],['forum','环庭城',-8.15,.22],['garden','坡地花园城',-4.4,.4],['crown','中央议会城',-.65,.66],['research','科研针塔城',3.1,.3],['market','廊桥市集城',6.85,.16],['observatory','观测台城',10.6,.05]];
    urban.forEach(([id,name,cx,elevation],sector)=>{
      const b=batch('gx-city-'+id),y=deck+elevation,rand=seeded(8500+sector*79),first=metrics.buildings;
      b.add('terrace','bone',0,y-.17,0,3.62,.48,6.72);b.box(0,y+.1,0,3.42,.08,6.4,'dark');
      for(const side of [-1,1]){b.box(0,y+.17,side*2.9,3.2,.09,.51,side<0?'field':'water');for(let i=0;i<4;i++)tree(b,-1.2+i*.79,y+.22,side*2.9,.17+rand()*.08,i);}
      const place=(x,z,w,d,h,type)=>{
        const peak=Math.exp(-Math.pow((cx+x+.65)/5.92,2));
        building(b,x,y+.14,z,w,d,h*(.89+.38*peak+rand()*.13),type,metrics);
      };
      if(sector===0){
        for(let i=0;i<3;i++){place(-1.13+i*1.1,-1.65,.82,1.12,.68+i*.16,i===1?6:4);place(-1.1+i*1.1,1.45,.78,.85,1+i*.15,5);}
        place(.5,-.15,.88,.85,1.75,2);place(-.9,.15,.75,.8,.85,6);
        b.box(0,y+.25,0,3.1,.065,.33,'copper');
      }else if(sector===1){
        for(let i=0;i<7;i++){const a=i/7*TAU;place(Math.cos(a)*1.12,Math.sin(a)*1.85,.61,.74,.8+(i%3)*.23,i%2?1:5);}
        b.cyl(0,y+.26,0,.65,.12,'ivory');b.cyl(0,y+.34,0,.4,.035,'water');
      }else if(sector===2){
        for(let i=0;i<3;i++)for(const side of [-1,1])place(-1.08+i*1.08,side*(1.2+i*.18),.88,.97,1.1+i*.42,0);
        place(.3,0,.8,.73,2.25,3);stair(b,-1,y+.2,0,1.4,.63,.46);
      }else if(sector===3){
        crown(b,y+.14,metrics);metrics.buildings++;metrics.buildingTypes[1]++;
        place(-1.12,-1.86,.69,.84,2.04,3);place(1.08,1.81,.68,.85,2.16,7);
        place(-1.1,1.86,.72,.83,1.16,4);place(1.11,-1.82,.73,.83,1.45,6);
      }else if(sector===4){
        place(-.85,-1.55,.88,1,2.65,2);place(.85,1.45,.84,.95,2.95,3);place(.8,-1.55,.75,.88,1.5,6);place(-.9,1.45,.72,.9,1.75,7);
        place(0,0,.8,.8,1.15,5);b.box(0,y+1.4,0,2.6,.15,.37,'ivory');
      }else if(sector===5){
        for(let i=0;i<4;i++){const x=-1.24+i*.82;place(x,-1.55,.63,1.05,.8+i%2*.35,4);place(x,1.55,.63,1.05,1.1+i%2*.3,5);}
        b.box(0,y+1.12,0,3.1,.15,.55,'bone');for(const x of [-1.3,1.3])stair(b,x,y+.2,0,1.6,.85,.33,true);
      }else{
        place(-.85,-1.5,.96,1.1,1.4,0);place(.8,1.45,.91,1.1,1.8,7);place(.8,-1.5,.8,.95,1.25,6);place(-.85,1.4,.85,1,1.1,4);
        building(b,0,y+.14,0,.87,.92,1.76,2,metrics);b.add('dome','steel',.07,y+1.88,0,.62,.44,.62);b.cyl(.24,y+2.28,0,.06,.7,'dark',0,0,-.8);
      }
      // Paired perimeter streets, densest around the civic centre.
      for(const side of [-1,1])for(let i=0;i<5;i++){
        const x=-1.36+i*.68,profile=Math.exp(-Math.pow((cx+x+.65)/6.85,2));
        const h=(.29+.36*rand())*(1+1.86*profile),z=side*2.46;
        b.add('block','windows',x,y+.14+h/2,z,.54,h,.4);
        b.add('podium',i===2&&sector%3===0?'vermilion':'ivory',x,y+.14+h,z,.59,.085,.44);
        if(i%2===1)b.box(x-.05,y+.2+h,z,.29,.076,.27,'steel');
      }
      b.box(0,y+.155,0,3.3,.05,.26,'copper');
      for(const z of [-2.55,2.55])rail(b,[-1.55,y+.2,z],[1.55,y+.2,z]);
      if(elevation>.1)stair(b,0,deck+.1,3.24,1.15,elevation+.1,.52,true);
      // Transfer columns descend to the shared mechanical deck.
      for(const x of [-1.28,1.28])for(const z of [-2.45,2.45])b.add('taper','steel',x,3.25+elevation*.5,z,.24,1+elevation,.24);
      const group=b.finish();group.position.x=cx;group.userData.district={id,name,buildings:metrics.buildings-first};city.add(group);cityDistricts.push(group);
    });
    const routes=batch('gx-urban-maintenance-transit');
    for(const side of [-1,1]){
      routes.box(-.7,3.93,side*3.53,27,.12,.35,'dark');routes.box(-.7,4.02,side*3.53,27,.025,.06,'copper');
      for(const x of [-10.5,-3,4.5,10]){routes.add('terrace','ivory',x,4.19,side*3.53,.61,.27,.26);routes.box(x+.05,4.28,side*3.53,.34,.08,.28,'glass');}
    }
    for(let i=0;i<urban.length-1;i++){
      const a=urban[i],c=urban[i+1],x=(a[2]+c[2])/2;routes.box(x,4.18+Math.max(a[3],c[3]),0,.72,.13,.78,'ivory');
      for(const z of [-.35,.35])rail(routes,[x-.36,4.25+Math.max(a[3],c[3]),z],[x+.36,4.25+Math.max(a[3],c[3]),z]);
    }
    // The two cable galleries have continuous deck girders. Cable coordinates
    // interpolate directly between the council roof and each mooring socket.
    for(const side of [-1,1]){
      const z=side*3.13;
      routes.box(-.65,5.05,z,15.76,.14,.25,'ivory');
      routes.box(-.65,5.126,z,15.72,.043,.126,'energy');
      for(let i=0;i<13;i++){
        const x=-8.29+i*1.27;
        routes.box(x,4.44,z,.14,1.21,.18,'steel');
        routes.beam([x,4.58,z],[x+.48,5.02,z],.063,'ivory');
      }
      for(const end of [-1,1])for(let i=0;i<5;i++){
        const x=-.65+end*(3.52+i*1.04),a=[-.55+end*(.3+i*.173),8.64,.72*side],c=[x,5.17,z];
        routes.add('podium','vermilion',x,5.16,z,.23,.16,.24);
        routes.beam(a,c,i===4?.047:.027,i===4?'ivory':'copper');
      }
      for(let i=0;i<18;i++)routes.box(-13.45+i*1.51,3.76,side*3.53,.15,.33,.26,'steel');
    }
    city.add(routes.finish());
    const canopy=batch('gx-civic-weather-lantern');
    // Sliding glass windbreaks below the galleries. Their sockets move with the
    // canopy rig, so the section view and exploded view can peel it off cleanly.
    for(const side of [-1,1]){
      canopy.add('podium','ivory',-.65,5.48,side*3.14,3.54,.077,.54);
      canopy.box(-.65,5.29,side*3.29,3.34,.35,.04,'glass');
      for(const x of [-2.29,-1.46,-.65,.16,.99])canopy.box(x,5.29,side*3.14,.046,.39,.28,'copper');
    }
    // Open stern slip, cantilever quays, crane rails, mooring drums and service stairs.
    harbour.box(-16.25,2.12,0,4.5,.19,7.55,'dark');
    for(const side of [-1,1]){
      harbour.add('terrace','bone',-16.2,2.43,side*3.2,4.5,.48,1.18);harbour.box(-16.2,2.71,side*2.72,4.2,.05,.08,'copper');
      harbour.box(-16.25,3.89,side*3.04,.2,2.33,.22,'copper');harbour.box(-16.25,5.04,side*1.8,.26,.22,2.9,'copper');
      harbour.beam([-16.25,2.9,side*3.04],[-16.25,5,side*.45],.09,'steel');harbour.box(-16.25,4.32,side*.85,.028,1.25,.028,'steel');harbour.add('hex','bone',-16.25,3.67,side*.85,.23,.18,.23);
      for(let i=0;i<4;i++){const x=-17.8+i*1.07;harbour.cyl(x,2.85,side*2.85,.11,.18,'steel');harbour.box(x,2.5,side*2.54,.23,.08,.045,'light');}
      for(let i=0;i<3;i++){const x=-17.4+i*1.1;harbour.box(x,3.02,side*3.3,.72,.45,.54,i%2?'copper':'armor');harbour.box(x,3.28,side*3.3,.65,.05,.49,'bone');}
      stair(harbour,-14.6,2.7,side*3.15,1.6,1.1,.53);
    }
    archive.add('terrace','dark',13.25,4.1,0,3.4,.9,2.45);
    for(let i=0;i<5;i++){const x=11.98+i*.62;archive.add('hex','ivory',x,4.9,0,.74,1.1,1.88,0,PI/6);archive.add('taper','copper',x,5.53,0,.8,.18,1.95);archive.box(x,4.97,.93,.24,.045,.03,'energy');}
    archive.add('terrace','bone',15.25,3.71,0,1.3,.27,2.55);stair(archive,15.2,3.8,0,1.1,.62,.75);
    const mini=batch('gx-ark-scale-reference'),miniL=40*1208/8500;metrics.arkLength=miniL;
    mini.add('terrace','ivory',0,.58,0,miniL,.54,1.15);mini.add('bow','bone',miniL*.39,.54,0,miniL*.22,.46,1.15);
    for(const side of [-1,1])for(let i=0;i<5;i++){const x=-miniL*.4+i*miniL*.2;mini.box(x,.22,side*.55,miniL*.16,.33,.3,'track');mini.cyl(x,.22,side*.72,.12,.04,'steel',PI/2);}
    for(let i=0;i<7;i++)mini.add('terrace','bone',-miniL*.31+i*miniL*.09,1,i%2?.24:-.24,.28,.35+i%3*.1,.3);
    mini.add('dome','glass',miniL*.24,1,0,.33,.29,.33);metrics.glazingShells++;mini.box(-miniL*.12,1.4,0,.29,.58,.31,'ivory');
    const miniRoot=mini.finish();miniRoot.position.set(-16.1,1.53,0);miniRoot.rotation.y=PI/2;
    const parts={foundation:skeleton.finish(),portArmor:armorPort.finish(),starboardArmor:armorStarboard.finish(),interior:interior.finish(),city,canopy:canopy.finish(),mobility:tracks.finish(),harbour:harbour.finish(),archive:archive.finish(),miniArk:miniRoot};
    Object.values(parts).forEach(g=>root.add(g));
    const portWing=ecology(-1,metrics),starWing=ecology(1,metrics);portWing.position.set(0,3.82,-5.65);starWing.position.set(0,3.82,5.65);root.add(portWing,starWing);parts.wings=[portWing,starWing];parts.cityDistricts=cityDistricts;
    const pontoons=[];
    for(const side of [-1,1]){
      const b=batch('gx-sea-compartmented-pontoon-'+side);
      for(let i=0;i<7;i++){const x=-12.6+i*4.2;b.add('terrace','bone',x,0,0,4,.82,2.15);b.box(x,.46,0,3.7,.08,1.9,'dark');b.add('terrace','armor',x,-.23,0,3.6,.38,1.85);b.add('hex','steel',x,.52,.45,.35,.1,.35);b.box(x,.05,side*1.07,2.7,.07,.025,'energy');}
      for(const x of [-10.5,-2.1,6.3])b.box(x,.1,0,.28,.57,1.4,'copper');
      const g=b.finish();g.position.set(0,.78,side*5.4);root.add(g);pontoons.push({g,side});
    }
    const petals=[],nozzles=[];
    for(let i=0;i<6;i++){
      const a=i/6*TAU,b=batch('gx-engine-petal-'+i);
      b.add('terrace','armor',-1.15,0,0,3.9,.24,1.08);b.box(-1.2,.15,0,3.3,.15,.6,'copper');
      b.cyl(-2.43,.13,0,.25,1.15,'dark',0,0,-PI/2);b.add('nozzle','steel',-3.1,.13,0,1,1,1,0,0,-PI/2);
      b.add('coil','copper',-3.5,.13,0,.435,.435,.435,0,PI/2);b.add('coil','energy',-2.75,.13,0,.22,.22,.22,0,PI/2);
      for(let j=0;j<6;j++){const x=-2.5+j*.43;for(const side of [-1,1]){b.add('terrace','dark',x,.2,side*.43,.19,.12,.52,0,side*.26);b.box(x,.27,side*.43,.15,.025,.42,'copper');}}
      b.cyl(-.25,.18,0,.16,.8,'steel',PI/2);for(const z of [-.29,.29])b.cyl(-1.28,.29,z,.035,2.7,'energy',0,0,PI/2);
      const g=b.finish(),pivot=new T.Group();pivot.name='gx-engine-hinge-'+i;pivot.position.set(-16.4,2.8+Math.cos(a)*1.1,Math.sin(a)*1.1);pivot.rotation.x=a;pivot.add(g);root.add(pivot);
      const nozzle=new T.Object3D();nozzle.name='gx-nozzle-interface-'+i;nozzle.position.set(-3.5,.13,0);nozzle.userData.direction=[-1,0,0];g.add(nozzle);petals.push({pivot,g,a});nozzles.push(nozzle);
    }
    const ringRoots=[];
    for(let r=0;r<3;r++){
      const b=batch('gx-segmented-field-ring-'+r),radius=4.2+r*.63;
      for(let i=0;i<18;i++){const a=i/18*TAU;b.add('arc',i%3===0?'energy':'copper',0,0,0,radius,radius,radius,0,0,a);b.box(Math.cos(a)*radius,Math.sin(a)*radius,0,.14,.34,.24,'bone',0,0,a-PI/2);}
      const g=b.finish();g.rotation.y=PI/2;g.position.set(-10-r*3.5,3.1,0);root.add(g);ringRoots.push(g);
    }
    const bridges=[];
    for(const side of [-1,1]){
      const b=batch('gx-telescopic-transfer-bridges-'+side);
      for(const x of [-8.4,0,8.4]){b.box(x,0,0,.66,.13,1.3,'bone');for(const dx of [-.29,.29]){b.box(x+dx,.17,0,.03,.28,1.3,'copper');b.box(x+dx,-.15,0,.09,.12,1.3,'steel');}b.beam([x-.3,-.15,-.65],[x+.3,-.15,.65],.035,'dark');}
      const g=b.finish();g.position.set(0,4,side*4.75);root.add(g);bridges.push({g,side});
    }
    const supports=[];
    for(const side of [-1,1])for(const x of [-9,0,9]){
      const g=new T.Group();g.name='gx-outrigger-'+x+'-'+side;g.position.set(x,0,side*3.95);
      const frame=batch(g.name+'-frame');frame.box(0,2.95,side*.36,.6,.45,.92,'dark');frame.cyl(0,2.94,side*.7,.16,1.3,'steel',PI/2);g.add(frame.finish());
      const arm=batch(g.name+'-telescoping-rod');arm.box(0,2.94,side*.5,.27,.22,1,'copper');arm.box(0,3.1,side*.5,.12,.05,1,'steel');const inner=arm.finish();g.add(inner);
      const foot=batch(g.name+'-ground-jack');foot.cyl(0,1.62,0,.13,2.55,'steel');foot.cyl(0,2.5,0,.21,1.7,'dark');foot.add('hex','bone',0,.13,0,.96,.26,.82);foot.add('hex','copper',0,.3,0,.49,.12,.45);foot.add('terrace','bone',0,3.34,0,.72,.32,.88);const pad=foot.finish();g.add(pad);root.add(g);supports.push({g,inner,foot:pad,side,x});
    }
    const radiators=[];
    for(const side of [-1,1])for(let i=0;i<3;i++){
      const b=batch('gx-orbital-radiator-'+side+'-'+i);
      b.box(0,0,side*1.25,4.2,.09,2.5,'dark');for(const x of [-2.02,0,2.02])b.box(x,.065,side*1.25,.08,.08,2.5,'copper');
      for(let k=0;k<7;k++)b.box(0,.07,side*(.18+k*.34),3.95,.025,.15,k%2?'steel':'burn');
      b.cyl(0,-.03,0,.13,4.4,'steel',0,0,PI/2);b.cyl(0,.1,side*2.35,.045,3.9,'energy',0,0,PI/2);
      const g=b.finish();g.position.set(-10+i*6,3.1,side*4.1);root.add(g);radiators.push({g,side});
    }
    const seaLinks=[];
    for(const side of [-1,1]){
      const b=batch('gx-marine-outrigger-links-'+side);
      for(const x of [-10,0,10]){
        b.beam([x,1.98,0],[x,1.25,side*3.65],.22,'bone');b.beam([x,1.72,0],[x,1.12,side*3.65],.095,'copper');
        b.cyl(x,1.98,0,.2,.65,'steel',0,0,PI/2);b.cyl(x,1.25,side*3.65,.18,.63,'steel',0,0,PI/2);
      }
      const g=b.finish();g.position.z=side*3.95;root.add(g);seaLinks.push({g,side});
    }
    parts.supports=supports.map(v=>v.g);parts.radiators=radiators.map(v=>v.g);parts.seaLinks=seaLinks.map(v=>v.g);
    const nodes={biosphere:anchor(portWing,'biosphere',[0,.9,0]),habitat:anchor(city,'habitat',[-.4,5.65,0]),core:anchor(parts.interior,'core',[-2,2.65,0]),water:anchor(starWing,'water',[6.2,.55,0]),mobility:anchor(parts.mobility,'mobility',[4.6,1.05,4.8]),harbour:anchor(parts.harbour,'harbour',[-16.2,3.05,0]),archive:anchor(parts.archive,'archive',[13.3,4.9,0]),ascent:anchor(root,'ascent',[-17.2,3.1,0])};
    const staticAssembly=mergeAssemblies(root,[parts.foundation,parts.portArmor,parts.starboardArmor,parts.interior,city,parts.canopy,parts.harbour,parts.archive,parts.miniArk],'gx-static-architecture-batch');
    const concept={...(window.FLEET?.gaia||{}),id:'GX-01',name:'盖亚级 · 生态城塞母舰',alias:'盖亚',L:8500,H:980,secret:true,speed:12};
    root.userData={...root.userData,s:concept,length:40,width:14.3,height:9.5,dynamic:{guns:[],radars:[],rings:[],drones:[],pods:[],cityWings:[],flash:[],trackGroups:[]},
      gaia:{state:'land',exploded:false,cutaway:false,focus:null,sea:0,deploy:0,star:0,explode:0,trackPhase:0,parts,pontoons,petals,nozzles,ringRoots,bridges,supports,radiators,seaLinks,nodes,spokes,disposed:false,lastRunning:false,changed:true,assemblies:[],ringPhase:0},
      hotspotNodes:nodes,hotspots:HOTSPOTS.map(h=>({...h})),metrics};
    const assemblies=[staticAssembly,mergeAssemblies(root,petals.map(p=>p.pivot),'gx-thruster-batch'),mergeAssemblies(root,parts.wings,'gx-district-batch'),mergeAssemblies(root,[...pontoons.map(p=>p.g),...seaLinks.map(p=>p.g)],'gx-pontoon-batch'),mergeAssemblies(root,ringRoots,'gx-ring-batch'),mergeAssemblies(root,bridges.map(p=>p.g),'gx-bridge-batch'),mergeAssemblies(root,supports.map(p=>p.g),'gx-support-batch'),mergeAssemblies(root,radiators.map(p=>p.g),'gx-radiator-batch')];
    // Add pressure rigs after the district/static merge so these populations render once.
    // In ordinary atmosphere they retract below the sill; orbital closure is state-driven.
    const pressureShells=[];
    function pressureShell(name,parent,x,y,z,w,h,d,civic=false){
      const b=batch('gx-pressure-'+name);b.add('pressure','pressure',0,0,0,w,h,d);
      for(const end of [-1,1]){
        const xx=end*w*.5,points=[[-.5,0],[-.5,.5],[-.46,.72],[-.34,.9],[-.18,.98],[0,1],[.18,.98],[.34,.9],[.46,.72],[.5,.5],[.5,0]];
        for(let i=1;i<points.length;i++)b.beam([xx,points[i-1][1]*h,points[i-1][0]*d],[xx,points[i][1]*h,points[i][0]*d],civic?.035:.023,'copper');
      }
      for(const side of [-1,1])b.box(0,.025,side*d*.5,w,.05,.05,'copper');
      const g=b.finish();g.position.set(x,y,z);g.userData.pressureEnvelope={width:w,height:h,depth:d,civic};parent.add(g);pressureShells.push({g,civic,baseY:y});return g;
    }
    for(const eco of ECOLOGY){
      const wingRoot=eco.side<0?portWing:starWing,width=eco.side<0?4.56:5.76;
      pressureShell(eco.id,wingRoot,eco.x,.16,0,width,eco.id==='rainforest'?2.18:2.04,2.56);
    }
    const civicShell=pressureShell('seven-city-vault',root,-.7,3.56,0,27.3,6.12,7.84,true);
    parts.pressureShells=pressureShells.map(v=>v.g);parts.civicPressure=civicShell;
    root.userData.gaia.pressureShells=pressureShells;
    assemblies.push(mergeAssemblies(root,parts.pressureShells,'gx-orbital-pressure-batch'));
    metrics.pressureEnvelopes=pressureShells.length;metrics.glazingShells+=pressureShells.length;
    root.userData.gaia.assemblies=assemblies;
    metrics.instancedBatches=0;metrics.instances=0;metrics.triangles=0;metrics.windowPanes=0;
    const countMesh=mesh=>{metrics.instancedBatches++;metrics.instances+=mesh.count;const geo=mesh.geometry;metrics.windowPanes+=(geo.userData.panes||0)*mesh.count;metrics.triangles+=(geo.index?geo.index.count:geo.attributes.position.count)/3*mesh.count;};
    assemblies.forEach(a=>a.records.forEach(row=>countMesh(row.mesh)));parts.mobility.traverse(m=>{if(m.isInstancedMesh)countMesh(m);});
    metrics.drawCallsUpperBound=metrics.instancedBatches;metrics.streetBlocks=urban.length*10;metrics.cityDistrictNames=urban.map(v=>v[1]);metrics.buildingSilhouettes=metrics.buildingTypes.filter(v=>v>0).length;
    setState(root,window.__gaiaState||'land');update(root,0,0,{running:false,instant:true});return root;
  }
  // Preserve source rigs but merge render instances globally by geometry/material.
  // One source transform is calculated once per population, not once per instance.
  function mergeAssemblies(host,groups,name){
    const merged=new T.Group();merged.name=name;const records=new Map();host.updateWorldMatrix(true,true);
    groups.forEach(group=>group.traverse(source=>{
      if(!source.isInstancedMesh)return;const key=source.geometry.uuid+'|'+source.material.uuid;
      if(!records.has(key))records.set(key,{geometry:source.geometry,material:source.material,items:[],sources:[]});
      const row=records.get(key),population={source,start:row.items.length,count:source.count};row.sources.push(population);
      for(let i=0;i<source.count;i++){const local=new T.Matrix4();source.getMatrixAt(i,local);row.items.push({source,local});}source.visible=false;
    }));
    records.forEach(row=>{
      const mesh=new T.InstancedMesh(row.geometry,row.material,row.items.length);mesh.name=name+'-'+row.material.uuid.slice(0,8);mesh.castShadow=![cache.materials.glass,cache.materials.pressure,cache.materials.energy,cache.materials.light,cache.materials.water].includes(row.material);mesh.receiveShadow=!row.material.transparent;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);row.mesh=mesh;merged.add(mesh);
    });host.add(merged);return{merged,records};
  }
  const mergeWorld=new T.Matrix4(),mergeInverse=new T.Matrix4(),mergeMatrix=new T.Matrix4(),zeroMatrix=new T.Matrix4().makeScale(0,0,0);
  function updateMerged(host,assembly){
    mergeInverse.copy(host.matrixWorld).invert();let any=false;
    assembly.records.forEach(row=>{
      let rowVisible=false;
      row.sources.forEach(({source,start,count})=>{
        let visible=true,node=source.parent;while(node&&node!==host){if(!node.visible){visible=false;break;}node=node.parent;}
        if(visible){mergeWorld.multiplyMatrices(mergeInverse,source.matrixWorld);rowVisible=true;}
        for(let i=start;i<start+count;i++){if(visible){mergeMatrix.multiplyMatrices(mergeWorld,row.items[i].local);row.mesh.setMatrixAt(i,mergeMatrix);}else row.mesh.setMatrixAt(i,zeroMatrix);}
      });row.mesh.visible=rowVisible;row.mesh.instanceMatrix.needsUpdate=true;any=any||rowVisible;
    });assembly.merged.visible=any;
  }
  function stateOf(root){return root?.userData?.gaia;}
  function setState(root,state){const s=stateOf(root);if(!s||s.disposed||!['land','sea','deploy','star'].includes(state)||s.state===state)return false;s.state=state;s.changed=true;return true;}
  function setExploded(root,value){const s=stateOf(root);if(!s||s.disposed||s.exploded===!!value)return false;s.exploded=!!value;s.changed=true;return true;}
  function setCutaway(root,value){const s=stateOf(root);if(!s||s.disposed||s.cutaway===!!value)return false;s.cutaway=!!value;s.changed=true;return true;}
  const dummy=new T.Object3D();
  function update(root,t,dt,options){
    const s=stateOf(root);if(!s||s.disposed)return false;
    const {running=true,instant=false}=options||{},step=instant?1:1-Math.exp(-Math.min(Math.max(dt||0,0),.12)*4.8);
    let moving=false,interpolated=false;const commandChanged=s.changed;
    for(const [key,target] of [['sea',s.state==='sea'?1:0],['deploy',s.state==='deploy'?1:0],['star',s.state==='star'?1:0],['explode',s.exploded?1:0]]){
      const before=s[key];s[key]+=(target-before)*step;if(Math.abs(target-s[key])<.0003)s[key]=target;
      if(before!==s[key])interpolated=true;if(Math.abs(target-s[key])>.0003)moving=true;
    }
    const {parts}=s,e=s.explode,retract=clamp(s.sea+s.star,0,1),spread=s.deploy;
    parts.starboardArmor.visible=!s.cutaway;parts.canopy.visible=!s.cutaway;
    parts.portArmor.position.y=e*.62;parts.starboardArmor.position.y=e*.62;parts.interior.position.y=e*1.7;parts.city.position.y=e*4.15;parts.canopy.position.y=e*6.8;parts.archive.position.y=e*4.15;parts.harbour.position.y=e*.45;
    parts.mobility.position.y=retract*1.22;parts.mobility.scale.y=Math.max(.015,1-retract*.91);parts.mobility.visible=retract<.997;
    for(let i=0;i<2;i++){
      const side=i===0?-1:1,g=parts.wings[i];g.position.z=side*(5.65+spread*4.45+s.sea*.48);g.position.y=3.82+spread*.12+e*3.8;g.rotation.x=0;
      s.bridges[i].g.position.z=side*(4.75+spread*2.225+s.sea*.24);s.bridges[i].g.scale.z=1+spread*3.424+s.sea*.369;s.bridges[i].g.position.y=4+spread*.06+e*3.8;
    }
    const seal=clamp(s.star*1.45,0,1);
    s.pressureShells.forEach(({g,civic,baseY})=>{
      g.visible=seal>.002&&!s.cutaway;g.scale.y=Math.max(.002,seal);g.position.y=baseY+(civic?e*4.15:e*.55);
      g.userData.closed=seal>.999;
    });
    s.pontoons.forEach(({g,side})=>{g.visible=s.sea>.002;g.position.z=side*(5.1+s.sea*2.5);g.position.y=.78;g.scale.set(1,Math.max(.01,s.sea),1);});
    s.seaLinks.forEach(({g})=>{g.visible=s.sea>.002;g.scale.z=Math.max(.01,(1.15+s.sea*2.5)/3.65);});
    s.supports.forEach(({g,inner,foot,side})=>{const reach=.8+spread*4.5;inner.scale.z=reach;foot.position.z=side*reach;foot.visible=spread>.002;foot.scale.y=Math.max(.01,spread);foot.position.y=(1-spread)*2.8;g.visible=s.star<.995&&s.sea<.995;});
    s.radiators.forEach(({g,side})=>{g.visible=s.star>.002;g.rotation.x=-side*s.star*1.15;g.scale.z=Math.max(.01,s.star);g.position.y=3.1+e*.8;});
    s.petals.forEach(({pivot,g,a})=>{g.rotation.z=.025+s.star*.74;g.position.y=s.star*.4;pivot.position.x=-16.4-s.star*.5;pivot.position.y=2.8+Math.cos(a)*(1.1+s.star*.4);pivot.position.z=Math.sin(a)*(1.1+s.star*.4);});
    const timeActive=running&&!instant&&dt>0,ringMoving=timeActive&&s.star>.002,trackMoving=timeActive&&retract<.5;
    if(ringMoving)s.ringPhase+=Math.min(dt,.12)*.035;
    s.ringRoots.forEach((g,i)=>{g.visible=s.star>.002;g.scale.setScalar(.64+s.star*.36);g.position.y=3.1+e*1.3;g.position.x=-10-i*3.5-s.star*.9;g.rotation.x=(i%2?1:-1)*s.star*s.ringPhase;});
    if(trackMoving){
      s.trackPhase+=Math.min(dt,.12)*.42;const touched=new Set();
      s.spokes.forEach(o=>{dummy.position.set(o.x,o.y,o.z);dummy.rotation.set(0,0,o.angle-s.trackPhase);dummy.scale.set(.5,.03,.035);dummy.updateMatrix();const mesh=parts.mobility.userData.batches[o.key];mesh.setMatrixAt(o.index,dummy.matrix);touched.add(mesh);});touched.forEach(m=>m.instanceMatrix.needsUpdate=true);
    }
    const shapeChanged=commandChanged||moving||interpolated;
    if(shapeChanged){root.updateWorldMatrix(true,true);s.assemblies.forEach(a=>updateMerged(root,a));}
    else if(ringMoving){root.updateWorldMatrix(true,true);updateMerged(root,s.assemblies[4]);}
    s.changed=false;s.animating=ringMoving||trackMoving;return shapeChanged;
  }
  function focus(root,id){
    const s=stateOf(root);if(!s||s.disposed)return null;root.updateWorldMatrix(true,true);
    const scale=root.getWorldScale(new T.Vector3()),worldScale=Math.max(Math.abs(scale.x),Math.abs(scale.y),Math.abs(scale.z));
    if(!id||id==='all'){s.focus=null;return{id:'all',position:new T.Vector3(0,4+s.explode*1.8,0).applyMatrix4(root.matrixWorld),radius:(23.5+s.deploy*2+s.explode*2)*worldScale};}
    const meta=HOTSPOTS.find(h=>h.id===id),node=s.nodes[id];if(!meta||!node)return null;
    s.focus=id;const position=node.getWorldPosition(new T.Vector3());return{id,title:meta.title,position,target:position.clone(),worldPosition:position.toArray(),radius:meta.radius*worldScale,object:node};
  }
  function getAnimationState(root){const s=stateOf(root);return s&&!s.disposed?{state:s.state,sea:s.sea,deploy:s.deploy,star:s.star,explode:s.explode}:null;}
  function needsUpdate(root){const s=stateOf(root);return!!s&&!s.disposed&&(s.changed||s.animating||Math.abs(s.sea-(s.state==='sea'?1:0))>.0003||Math.abs(s.deploy-(s.state==='deploy'?1:0))>.0003||Math.abs(s.star-(s.state==='star'?1:0))>.0003||Math.abs(s.explode-(s.exploded?1:0))>.0003);}
  function getState(root){
    const s=stateOf(root);if(!s||s.disposed)return null;root.updateWorldMatrix(true,true);
    return{state:s.state,exploded:s.exploded,cutaway:s.cutaway,focus:s.focus,sea:s.sea,deploy:s.deploy,star:s.star,explode:s.explode,needsUpdate:needsUpdate(root),hotspots:HOTSPOTS.map(h=>({...h,worldPosition:s.nodes[h.id].getWorldPosition(new T.Vector3()).toArray(),node:s.nodes[h.id]})),metrics:{...root.userData.metrics}};
  }
  function dispose(root){
    const s=stateOf(root);if(!s||s.disposed)return;s.disposed=true;
    root.traverse(o=>{if(o.isInstancedMesh)o.dispose();});root.removeFromParent();root.clear();cache.refs=Math.max(0,cache.refs-1);
    if(cache.refs===0){cache.materials.windows.map.dispose();cache.materials.windows.emissiveMap.dispose();Object.values(cache.geometries).forEach(g=>g.dispose());Object.values(cache.materials).forEach(m=>m.dispose());cache.geometries={};cache.materials={};}
  }
  window.GAIA_MODEL={build,update,setState,setExploded,setCutaway,focus,dispose,hotspots:HOTSPOTS.map(h=>({...h})),getState,getAnimationState,needsUpdate};
})();
