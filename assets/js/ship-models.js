/*
 * AEGIS / LANDSHIP_MODELS — twenty silhouettes, two geometry budgets.
 * Requires global THREE r152. No DOM, render loop, renderer or UI ownership.
 * +X is forward. Every returned root is centred in X/Z and touches Y=0.
 * Geometry/material caches are shared; dispose() releases instances only.
 */
(function (global) {
  'use strict';
  const T = global.THREE;
  if (!T) throw new Error('LANDSHIP_MODELS requires THREE before ship-models.js');
  const PI = Math.PI, TAU = PI * 2;
  const G = new Map(), MAT = new Map(), BAKED = new Map();
  const scratch = new T.Object3D(), v0 = new T.Vector3(), v1 = new T.Vector3();
  const white = new T.Color(0xffffff);
  const COLORS = {
    olive:0x64705a, pale:0xcfc4a7, ivory:0xe0d6bc, dark:0x293a32,
    track:0x26302a, metal:0x7c8870, brass:0xb59a65, rust:0x98583e,
    glass:0x789d89, light:0xe7bd7c, cold:0x8ebfa9, red:0xa45a47,
    white:0xe5e1cf, crop:0x71854e, soot:0x384239, orange:0xdc8c44
  };
  const PROFILES = {
    'LSS-01':{length:23.5,silhouette:'阶梯城塞与双塔生态圣堂',features:['三层退台装甲','双塔舰桥与中央尖塔','三座生态穹顶','多组独立履带底盘','城市街巷与居住窗带'],color:'#b8b09a'},
    'LST-07':{length:19,silhouette:'低伏宽体与全宽破城撞角',features:['楔形重装甲','贯通式液压撞角','双联轨道炮','外置反应装甲','短宽重载履带'],color:'#76684e'},
    'LSR-03':{length:21,silhouette:'长针舰身与后掠双浮翼',features:['细长穿风舰艏','后掠气垫浮翼','四台涵道升力风机','窄脊侦察舰桥','轻型磁轨炮'],color:'#a8b5a6'},
    'LSC-05':{length:19,silhouette:'八角防御台与四面相控阵塔',features:['八角装甲平台','高位四面雷达塔','四组垂直发射模块','角部近防炮','四角短履带'],color:'#838c70'},
    'LSG-02':{length:22,silhouette:'双翼医院与悬空医疗连廊',features:['双体白色医院翼','三座空中连廊','独立救护起降台','红褐色医疗标识','侧舷连续病房窗'],color:'#e5e1cf'},
    'LSQ-09':{length:19,silhouette:'开放炮井与五十五度重臼炮',features:['下沉式炮井','55° 仰角臼炮','后置弹药输送链','四向液压驻锄','后坐力吸收支架'],color:'#777663'},
    'LSF-12':{length:22,silhouette:'开放高炉与非对称烟囱群',features:['开放式冶炼甲板','两座高炉与发光炉口','高低烟囱群','外露冷却管网','偏置装卸吊臂'],color:'#976748'},
    'LSH-14':{length:23,silhouette:'圆筒岩盾与巨型螺旋钻头',features:['圆柱压力舰体','旋转锥形螺旋钻','环状加强肋','侧置牵引履带','后部勘探控制舱'],color:'#9b9a7d'},
    'LSM-06':{length:22,silhouette:'双跑道与中空蜂房发射槽',features:['分离式双飞行甲板','中央无人机发射槽','偏置航空指挥岛','侧开蜂房机库','巡飞工程无人机'],color:'#858e79'},
    'LSO-04':{length:24,silhouette:'三节铰接低温罐式列舰',features:['三节独立罐式车体','外露柔性铰接关节','低温储罐与箍带','行进补给软管','前置牵引驾驶室'],color:'#c1b59a'},
    'LSP-02':{length:18.5,silhouette:'窄体双长履带与快拆货匣',features:['轻量箭形船体','双长履带','后置可拆货匣','低位巡哨炮塔','倾斜夜视桅杆'],color:'#8c9478'},
    'LSE-08':{length:18.5,silhouette:'三角底座与桁架通信灯塔',features:['三角形机动基座','三足高桁架灯塔','八角航路信标灯','层叠通信天线','三点履带承托'],color:'#bfb69c'},
    'LSD-13':{length:20,silhouette:'六角装甲壳与十二任务匣',features:['六角折面装甲','十二组独立任务匣','前置双联电磁炮','分段侧裙','后部模块化指挥舱'],color:'#7f8a71'},
    'LSA-15':{length:24,silhouette:'叶形基座与十二座长温室',features:['叶片形生态底座','十二座纵向农业温室','中央生态圣堂','田畦与种源库','向外伸展的温室步道'],color:'#8d9b72'},
    'LSW-16':{length:23,silhouette:'开口双体船坞与跨舷龙门',features:['U 形双船坞舰体','贯通式中央干坞','两座跨坞龙门吊','内向检修平台','船台滑轨与托架'],color:'#9d987c'},
    'LSN-17':{length:24,silhouette:'四层叠构工业城与四座吊塔',features:['四层完整工业甲板','四座独立总装吊塔','两座深井熔炉','外置钢结构电梯','分层装卸与工厂窗带'],color:'#8d8067'},
    'LSX-11':{length:21,silhouette:'十字驻锄与高耸电磁发射轨',features:['十字形稳定支座','近垂直线圈发射轨','八级超导加速环','分离式弹药匣','战略终端隔离舱'],color:'#727665'},
    'LSX-12':{length:21,silhouette:'三组音叉晶匣共鸣阵列',features:['三座独立音叉塔','悬置晶匣','非对称共鸣天线','强制冷却背板','隔音装甲舱'],color:'#7b8c7e'},
    'LSX-13':{length:21,silhouette:'径向谐振碟与六瓣屏障环',features:['六瓣放射状谐振面','中央凹面相位碟','环形导流总线','六向支撑腿','独立盾核指挥舱'],color:'#9eae92'},
    'LSX-14':{length:20.5,silhouette:'数据金字塔与冷却鳍列',features:['三座阶梯数据金字塔','双侧密集散热鳍','双层运算环','超导主机基座','低位监听舰桥'],color:'#838f82'}
  };
  function traits(id) {
    const p = PROFILES[typeof id==='string'?id:id && id.id];
    return p ? {silhouette:p.silhouette,features:p.features.slice(),color:p.color} : null;
  }
  function material(name, low=false) {
    const key=low?'low-colours':name;
    if(MAT.has(key))return MAT.get(key);
    let m;
    if(low)m=new T.MeshStandardMaterial({vertexColors:true,roughness:.86,metalness:.17,flatShading:true});
    else {
      const c=COLORS[name]===undefined?COLORS.olive:COLORS[name];
      m=new T.MeshStandardMaterial({color:c,roughness:name==='glass'?.27:.8,metalness:['brass','metal','glass'].includes(name)?.35:.12,flatShading:!['glass','light'].includes(name)});
      if(['light','cold','orange'].includes(name)){m.emissive.set(c);m.emissiveIntensity=name==='orange'?.55:.28;}
      if(name==='glass'){m.transparent=true;m.opacity=.79;m.depthWrite=false;}
    }
    if(!low&&global.AEGIS_MATERIALS)global.AEGIS_MATERIALS.apply(m,name);
    m.envMapIntensity=.38;m.name='landship-'+key;MAT.set(key,m);return m;
  }
  function polyPrism(points, axis='y', top=.9) {
    // Convex polygon in the other two dimensions. A tapered wall gives every
    // structural plate visible bevels without a modifier or CSG dependency.
    const pos=[],n=points.length,lo=[],hi=[];
    function vertex(u,h,v){return axis==='y'?[u,h,v]:axis==='x'?[h,u,v]:[u,v,h];}
    points.forEach(([u,v])=>{lo.push(vertex(u,-.5,v));hi.push(vertex(u*top,.5,v*top));});
    function tri(a,b,c){pos.push(...a,...b,...c);}
    for(let i=0;i<n;i++){const j=(i+1)%n;tri(lo[i],lo[j],hi[j]);tri(lo[i],hi[j],hi[i]);}
    const a=vertex(0,-.5,0),b=vertex(0,.5,0);
    for(let i=0;i<n;i++){const j=(i+1)%n;tri(a,lo[j],lo[i]);tri(b,hi[i],hi[j]);}
    if(axis==='y')for(let i=0;i<pos.length;i+=9){for(let k=0;k<3;k++){const tmp=pos[i+3+k];pos[i+3+k]=pos[i+6+k];pos[i+6+k]=tmp;}}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.computeVertexNormals();return g;
  }
  function slopingWedge() {
    const p=[[-.5,-.5,-.5],[-.5,-.5,.5],[.5,-.5,.36],[.5,-.5,-.36],[-.43,.5,-.43],[-.43,.5,.43],[.48,-.21,.32],[.48,-.21,-.32]];
    const faces=[[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]],out=[];
    faces.forEach(f=>{for(let i=1;i<f.length-1;i++)out.push(...p[f[0]],...p[f[i+1]],...p[f[i]]);});
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(out,3));g.computeVertexNormals();return g;
  }
  function vaultGeometry(low) {
    const yz=[[-.5,-.5],[-.5,.04],[-.34,.34],[0,.5],[.34,.34],[.5,.04],[.5,-.5]];
    // polygon u=z/v=y, extruded along +X
    const pos=[];const ring=yz.map(([z,y])=>[y,z]);
    return polyPrism(ring,'x',1);
  }
  function dishGeometry(low) {
    const seg=low?12:28,rows=low?3:6,out=[];
    function point(r,a){return [Math.cos(a)*r,.48*r*r-.5,Math.sin(a)*r];}
    for(let j=0;j<rows;j++)for(let i=0;i<seg;i++){
      const r0=j/rows*.5,r1=(j+1)/rows*.5,a=i/seg*TAU,a1=(i+1)/seg*TAU;
      const p=point(r0,a),q=point(r1,a),r=point(r1,a1),s=point(r0,a1);out.push(...p,...r,...q,...p,...s,...r);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(out,3));g.computeVertexNormals();return g;
  }
  function helixGeometry(low) {
    const n=low?22:78,out=[];
    function p(t,rOffset){const x=t-.5,r=(.52-.42*t)+rOffset,a=t*TAU*2.25;return [x,Math.cos(a)*r,Math.sin(a)*r];}
    for(let i=0;i<n;i++){
      const a=i/n,b=(i+1)/n,p0=p(a,-.075),p1=p(a,.075),p2=p(b,.075),p3=p(b,-.075);
      out.push(...p0,...p1,...p2,...p0,...p2,...p3,...p2,...p1,...p0,...p3,...p2,...p0);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(out,3));g.computeVertexNormals();return g;
  }
  function geo(shape,low) {
    const key=shape+(low?':l':':h');if(G.has(key))return G.get(key);
    const oct=[[-.5,-.32],[-.32,-.5],[.32,-.5],[.5,-.32],[.5,.32],[.32,.5],[-.32,.5],[-.5,.32]];
    let g;
    switch(shape){
      case 'box':g=new T.BoxGeometry(1,1,1);break;
      case 'plate':g=polyPrism(oct,'y',.84);break;
      case 'hex':g=polyPrism([[-.5,-.26],[-.23,-.5],[.3,-.5],[.5,0],[.3,.5],[-.23,.5]],'y',.86);break;
      case 'arrow':g=polyPrism([[-.5,-.42],[.13,-.5],[.5,0],[.13,.5],[-.5,.42]],'y',.9);break;
      case 'triangle':g=polyPrism([[-.5,-.5],[.5,0],[-.5,.5]],'y',.78);break;
      case 'leaf':g=polyPrism([[-.5,0],[-.3,-.36],[.05,-.5],[.32,-.35],[.5,0],[.32,.35],[.05,.5],[-.3,.36]],'y',.91);break;
      case 'petal':g=polyPrism([[-.5,-.15],[-.15,-.48],[.35,-.4],[.5,0],[.35,.4],[-.15,.48],[-.5,.15]],'y',.78);break;
      case 'track':g=polyPrism([[-.5,-.18],[-.38,-.5],[.34,-.5],[.5,-.18],[.5,.2],[.34,.5],[-.38,.5],[-.5,.2]],'z',1);break;
      case 'wedge':g=slopingWedge();break;
      case 'cylinder':g=new T.CylinderGeometry(.5,.5,1,low?6:12,1);break;
      case 'taper':g=new T.CylinderGeometry(.32,.5,1,low?6:12,1);break;
      case 'cone':g=new T.ConeGeometry(.5,1,low?6:12);break;
      case 'pyramid':g=new T.ConeGeometry(.5,1,4);g.rotateY(PI/4);break;
      case 'crystal':g=new T.OctahedronGeometry(.5,0);break;
      case 'sphere':g=new T.SphereGeometry(.5,low?6:12,low?4:8);break;
      case 'dome':g=new T.SphereGeometry(.5,low?8:20,low?4:10,0,TAU,0,PI/2);g.translate(0,-.25,0);break;
      case 'torus':g=new T.TorusGeometry(.5,.035,low?3:5,low?12:32);break;
      case 'vault':g=vaultGeometry(low);break;
      case 'dish':g=dishGeometry(low);break;
      case 'helix':g=helixGeometry(low);break;
      default:throw new Error('Unknown model primitive: '+shape);
    }
    if(global.AEGIS_MATERIALS)global.AEGIS_MATERIALS.uv(g);
    g.name='landship-'+key;G.set(key,g);return g;
  }
  function context(ship,low,medium=false) {
    const root=new T.Group(),content=new T.Group();root.add(content);
    const dynamic={guns:[],radars:[],flash:[],trackGroups:[],drills:[],drones:[],rings:[],beacons:[]};
    const batches=[],moving=[];
    let sequence=0;
    function layer(parent=content,label='fixed') {
      const group=new T.Group();group.name=ship.id+'-'+label;parent.add(group);
      const parts=[];const id=sequence++;
      function add(shape,x,y,z,sx,sy,sz,color='olive',rx=0,ry=0,rz=0,motion=null){
        scratch.position.set(x,y,z);scratch.rotation.set(rx,ry,rz);scratch.scale.set(sx,sy,sz);scratch.updateMatrix();
        const record={shape,matrix:scratch.matrix.clone(),color,motion};parts.push(record);return record;
      }
      function beam(a,b,w,color='dark',d=w){
        v0.set(...a);v1.set(...b);const distance=v0.distanceTo(v1);scratch.position.copy(v0).add(v1).multiplyScalar(.5);scratch.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v1.sub(v0).normalize());scratch.scale.set(w,distance,d);scratch.updateMatrix();parts.push({shape:'box',matrix:scratch.matrix.clone(),color});
      }
      function finish(){
        if(!parts.length)return group;
        if(low){
          // Low LOD is baked once per named layer, then instanced. Vertex
          // colours retain the material palette in one draw per moving layer.
          const key=ship.id+':'+id+':'+(c.medium?'medium':'low');let baked=BAKED.get(key);
          if(!baked){
            const positions=[],normals=[],colours=[];
            parts.forEach(p=>{
              let g=geo(p.shape,true),source=g.index?g.toNonIndexed():g;
              const a=source.attributes.position,n=source.attributes.normal,normalMatrix=new T.Matrix3().getNormalMatrix(p.matrix),colour=new T.Color(COLORS[p.color]===undefined?COLORS.olive:COLORS[p.color]);
              for(let i=0;i<a.count;i++){v0.fromBufferAttribute(a,i).applyMatrix4(p.matrix);positions.push(v0.x,v0.y,v0.z);v1.fromBufferAttribute(n,i).applyMatrix3(normalMatrix).normalize();normals.push(v1.x,v1.y,v1.z);colours.push(colour.r,colour.g,colour.b);}
              if(source!==g)source.dispose();
            });
            baked=new T.BufferGeometry();baked.setAttribute('position',new T.Float32BufferAttribute(positions,3));baked.setAttribute('normal',new T.Float32BufferAttribute(normals,3));baked.setAttribute('color',new T.Float32BufferAttribute(colours,3));baked.computeBoundingBox();baked.computeBoundingSphere();BAKED.set(key,baked);
          }
          const mesh=new T.InstancedMesh(baked,material('olive',true),1);mesh.setMatrixAt(0,new T.Matrix4());mesh.name=group.name+'-low';mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);batches.push(mesh);
        }else{
          const byKey=new Map();parts.forEach(p=>{const key=p.shape+':'+p.color;if(!byKey.has(key))byKey.set(key,[]);byKey.get(key).push(p);});
          byKey.forEach(list=>{
            const first=list[0],mesh=new T.InstancedMesh(geo(first.shape,false),material(first.color),list.length);mesh.name=group.name+'-'+first.shape+'-'+first.color;mesh.castShadow=mesh.receiveShadow=true;
            list.forEach((p,i)=>{mesh.setMatrixAt(i,p.matrix);if(p.motion)dynamic.trackGroups.push({mesh,index:i,matrix:p.matrix.clone(),motion:p.motion});});mesh.computeBoundingBox();mesh.computeBoundingSphere();group.add(mesh);batches.push(mesh);
          });
        }
        return group;
      }
      return {group,parts,add,beam,finish,
        box:(x,y,z,l,h,w,c='olive',rx=0,ry=0,rz=0)=>add('box',x,y,z,l,h,w,c,rx,ry,rz),
        plate:(x,y,z,l,h,w,c='olive',rx=0,ry=0,rz=0)=>add('plate',x,y,z,l,h,w,c,rx,ry,rz),
        cyl:(x,y,z,r,h,c='metal',rx=0,ry=0,rz=0)=>add('cylinder',x,y,z,r*2,h,r*2,c,rx,ry,rz),
        ring:(x,y,z,r,c='brass',rx=0,ry=0,rz=0)=>add('torus',x,y,z,r*2,r*2,r*2,c,rx,ry,rz)
      };
    }
    const fixed=layer();
    const c={root,content,dynamic,low,medium,fixed,layer,batches,moving};
    return c;
  }
  function detail(c,fn){if(!c.low||c.medium)fn();}
  function windows(c,b,x,y,z,n,step=.35,axis='x',color='light'){
    if(c.low){b.box(x+(n-1)*step*.5,y,z,axis==='x'?n*step:.04,.065,axis==='z'?n*step:.04,color);return;}
    for(let i=0;i<n;i++)b.box(x+(axis==='x'?i*step:0),y,z+(axis==='z'?i*step:0),axis==='x'?step*.57:.045,.08,axis==='z'?step*.57:.045,color);
  }
  function ribs(c,b,x,y,z,l,h,w,n,color='metal'){
    detail(c,()=>{for(let i=0;i<n;i++)b.plate(x-l/2+(i+.5)*l/n,y,z,.055,h,w,color);});
  }
  function track(c,b,x,z,l=5,w=1.1,h=1.05,y=0){
    b.add('track',x,y+h*.5,z,l,h,w,'track');b.plate(x,y+h+.03,z,l+.13,.16,w+.12,'olive');
    if(c.low)return;
    const n=Math.max(3,Math.ceil(l/.7)),r=h*.33;
    for(let i=0;i<n;i++){
      const wx=x-l*.42+i*l*.84/(n-1);b.cyl(wx,y+h*.47,z+w*.52,r,.065,'metal',PI/2);b.cyl(wx,y+h*.47,z-w*.52,r,.065,'metal',PI/2);
      for(const side of [-1,1]){
        b.cyl(wx,y+h*.47,z+side*w*.57,r*.33,.09,'brass',PI/2);
        const pos=new T.Vector3(wx,y+h*.47,z+side*w*.6);
        for(let k=0;k<2;k++)b.add('box',pos.x,pos.y,pos.z,r*1.65,.045,.05,'dark',0,0,k*PI/2,{axis:'z',position:pos.clone(),phase:k*PI/2,speed:1.1});
      }
    }
    for(let i=0;i<Math.ceil(l/.23);i++)for(const yy of [.07,h-.06])b.box(x-l*.47+i*.23,y+yy,z,.10,.095,w*1.01,'metal');
  }
  function tracks(c,b,length,width,n=3,podLength=4.8){
    for(const side of [-1,1])for(let i=0;i<n;i++)track(c,b,-length/2+podLength/2+.3+i*(length-podLength-.6)/Math.max(1,n-1),side*width/2,podLength,1.05,1.08);
  }
  function habitat(c,b,x,y,z,l,h,w,color='pale'){
    b.plate(x,y+h/2,z,l,h,w,color);b.add('wedge',x,y+h+.1,z,l*.98,.22,w*.98,'dark',0,0,0);
    windows(c,b,x-l*.4,y+h*.57,z+w*.51,Math.max(2,Math.floor(l/.36)),.32,'x');
    detail(c,()=>{windows(c,b,x-l*.4,y+h*.57,z-w*.51,Math.max(2,Math.floor(l/.36)),.32,'x');b.box(x-l*.25,y+h+.25,z,l*.2,.18,w*.35,'metal');});
  }
  function mast(c,b,x,y,z,h){
    b.add('taper',x,y+h/2,z,.15,h,.15,'dark');
    detail(c,()=>{for(let i=0;i<3;i++)b.box(x,y+h*(.4+i*.2),z,.9-i*.2,.04,.05,'brass');});
    b.add('sphere',x,y+h,z,.15,.15,.15,'light');
  }
  function radar(c,x,y,z,size=1,kind='panel'){
    const b=c.layer(c.content,'radar-'+c.dynamic.radars.length),g=b.group;g.position.set(x,y,z);
    if(kind==='dish'){b.add('dish',0,.24,0,size*1.4,size*.65,size*1.4,'pale',.35,0,0);b.beam([0,0,0],[0,.55,0],.09,'brass');}
    else {b.plate(0,.1,0,size,.18,size*.62,'dark');b.box(0,.3,0,size,.10,size*.7,'pale',0,0,.45);detail(c,()=>{for(let i=0;i<4;i++)b.box(-size*.35+i*size*.23,.37,0,.02,.025,size*.5,'brass',0,0,.45);});}
    b.finish();g.userData.baseY=0;c.dynamic.radars.push(g);return g;
  }
  function greenhouse(c,b,x,y,z,l,w,h=1.25){
    b.plate(x,y+.1,z,l+.12,.2,w+.12,'pale');b.add('vault',x,y+h*.5+.1,z,l,h,w,'glass');
    detail(c,()=>{for(let j=0;j<5;j++){const xx=x-l*.43+j*l*.215;const pts=[[-w*.5,.0],[-w*.5,h*.54],[-w*.34,h*.84],[0,h], [w*.34,h*.84],[w*.5,h*.54],[w*.5,0]];for(let k=0;k<pts.length-1;k++)b.beam([xx,y+pts[k][1]+.1,z+pts[k][0]],[xx,y+pts[k+1][1]+.1,z+pts[k+1][0]],.025,'brass');}for(let j=0;j<3;j++)b.box(x,y+.25,z-w*.32+j*w*.32,l*.83,.03,w*.11,'crop');});
  }
  function dome(c,b,x,y,z,r){
    b.cyl(x,y+.08,z,r*1.05,.16,'pale');b.add('dome',x,y+r*.5+.15,z,r*2,r*2,r*2,'glass');
    detail(c,()=>{b.ring(x,y+.16,z,r,'brass',PI/2);for(let k=0;k<4;k++){let prev=null;for(let j=0;j<=8;j++){const a=j/8*PI,angle=k*PI/4,p=[x+Math.cos(a)*r*Math.cos(angle),y+.16+Math.sin(a)*r,z+Math.cos(a)*r*Math.sin(angle)];if(prev)b.beam(prev,p,.025,'brass');prev=p;}}});
  }
  function crane(c,b,x,y,z,size=1,cross=5.7){
    for(const side of [-1,1]){
      b.plate(x,y+size*1.8,z+side*cross*.5,.28,size*3.6,.34,'rust');
      b.beam([x-.6*size,y,z+side*cross*.5],[x,y+size*3.6,z+side*cross*.5],.10,'brass');
      detail(c,()=>{for(let j=0;j<4;j++)b.beam([x,y+j*.8*size,z+side*cross*.5-.15],[x,y+(j+1)*.8*size,z+side*cross*.5+.15],.045,'dark');});
    }
    b.box(x,y+size*3.6,z,.55,size*.35,cross+.45,'rust');b.box(x+.29,y+size*3.8,z,.09,.1,cross+.5,'dark');
    b.box(x,y+size*3.18,z,.45,.35,.6,'pale');b.box(x,y+size*2.5,z,.035,size*1.2,.035,'dark');b.add('torus',x,y+size*1.86,z,.25,.25,.25,'brass');
  }
  function pipe(c,b,a,d,r=.09,color='metal'){
    v0.set(...a);v1.set(...d);const len=v0.distanceTo(v1);scratch.position.copy(v0).add(v1).multiplyScalar(.5);scratch.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v1.sub(v0).normalize());scratch.scale.set(r*2,len,r*2);scratch.updateMatrix();b.parts.push({shape:'cylinder',matrix:scratch.matrix.clone(),color});
  }
  function gun(c,b,x,y,z,{size=1,length=3,barrels=1,elevation=.12,rail=false}={}){
    b.cyl(x,y+.1,z,size*.65,.22,'dark');
    const p=c.layer(c.content,'gun-'+c.dynamic.guns.length),pivot=p.group;pivot.position.set(x,y+.18,z);
    p.add('plate',0,size*.3,0,size*1.25,size*.65,size,'olive');p.finish();
    const r=c.layer(pivot,'recoil'),recoil=r.group;recoil.position.y=size*.45;recoil.rotation.z=elevation;
    for(let i=0;i<barrels;i++){
      const zz=(i-(barrels-1)*.5)*size*.35;
      r.add(rail?'box':'cylinder',length*.5,0,zz,rail?length:size*.21,rail?size*.20:length,rail?size*.20:size*.21,'dark',0,0,rail?0:-PI/2);
      if(rail){r.box(length*.5,size*.15,zz,length*.92,.075,size*.22,'brass');r.box(length*.5,-size*.15,zz,length*.92,.075,size*.22,'brass');}
      else {r.cyl(length*.86,0,zz,size*.15,size*.30,'brass',0,0,-PI/2);r.cyl(length,0,zz,size*.105,.045,'soot',0,0,-PI/2);}
      const flash=new T.Mesh(geo('cone',true),material('light'));flash.name='muzzle-flash';flash.rotation.z=-PI/2;flash.position.set(length+.35,0,zz);flash.scale.set(.5,.95,.5);flash.visible=false;flash.userData.restScale=flash.scale.clone();recoil.add(flash);c.dynamic.flash.push(flash);
    }
    r.finish();c.dynamic.guns.push({pivot,recoil,elevation,recoilRest:recoil.position.clone(),recoilDirection:new T.Vector3(Math.cos(elevation),Math.sin(elevation),0)});return {pivot,recoil};
  }
  function drone(c,x,y,z,phase=0){
    const b=c.layer(c.content,'drone-'+c.dynamic.drones.length),g=b.group;g.position.set(x,y,z);
    b.add('wedge',0,0,0,.62,.18,.32,'dark');b.box(0,.03,0,.13,.04,1.08,'pale');
    if(!c.low)for(const side of [-1,1]){b.ring(0,.08,side*.42,.16,'brass',PI/2);b.box(0,.09,side*.42,.32,.015,.035,'dark');}
    b.finish();c.dynamic.drones.push({group:g,base:g.position.clone(),phase});
  }
  function ringGroup(c,x,y,z,r,rx=0,ry=0){
    const b=c.layer(c.content,'ring-'+c.dynamic.rings.length);b.group.position.set(x,y,z);b.group.rotation.set(rx,ry,0);b.ring(0,0,0,r,'brass');b.finish();c.dynamic.rings.push({group:b.group,base:b.group.rotation.clone()});
  }
  // ------------------------------------------------------------------
  // The twenty builders deliberately own their hull and load-bearing form.
  // Shared helpers describe components, never a universal rectangular ship.
  // ------------------------------------------------------------------
  const BUILDERS={
    'LSS-01'(c){
      const b=c.fixed;tracks(c,b,19.4,5.8,4,4.4);
      b.add('hex',-.4,2.15,0,21.5,2.35,6.7,'pale');b.add('hex',-.7,3.3,0,18.8,.55,6.25,'olive');
      b.add('hex',-1.6,3.8,0,14.9,.55,4.7,'pale');b.add('hex',-2.2,4.37,0,10.4,.6,3.1,'ivory');
      b.add('wedge',9.4,2.5,0,3.4,2.6,5.8,'ivory');
      for(const side of [-1,1]){
        for(let i=0;i<6;i++)habitat(c,b,-7.7+i*2.4,3.55,side*2.1,1.8,.48+(i%3)*.24,1.13,'pale');
        windows(c,b,-9,2.58,side*3.34,24,.72);ribs(c,b,-1,2.0,side*3.35,18,1.65,.16,23,'metal');
      }
      habitat(c,b,-3.4,4.6,-.65,2.3,1.65,1.45,'ivory');habitat(c,b,-3.4,4.6,.95,2.3,1.65,1.45,'ivory');
      b.box(-3.4,6.1,.15,2.5,.35,3.55,'dark');windows(c,b,-4.3,6.15,1.96,7,.31);
      b.add('pyramid',-3.4,6.92,.15,1.25,1.25,1.25,'brass');mast(c,b,-3.4,7.35,.15,1.3);
      dome(c,b,1.3,4.15,0,1.32);dome(c,b,5.8,3.65,.15,1.05);dome(c,b,-7,4.6,0,.85);
      habitat(c,b,-.6,4.6,0,1.0,1.5,.85,'pale');b.add('pyramid',-.6,6.55,0,1.15,.9,.95,'dark');
      detail(c,()=>{for(let i=0;i<4;i++)b.cyl(-9+i*.42,4.38,-1.2,.11,.8,'dark');for(let i=0;i<10;i++)b.box(-7.5+i*1.45,3.84,.1,.07,.06,4.8,'brass');});
      radar(c,-6.8,5.2,1.5,.85);
    },
    'LST-07'(c){
      const b=c.fixed;for(const side of [-1,1]){track(c,b,-4.4,side*3.15,6.3,1.7,1.38);track(c,b,3.2,side*3.15,6.3,1.7,1.38);}
      b.add('wedge',-.6,2.0,0,17.5,2.15,7.8,'olive');b.add('wedge',8.6,1.45,0,4.0,1.9,8.4,'rust');
      b.add('wedge',9.65,.95,0,1.85,.8,8.6,'brass');b.plate(-4.5,2.95,0,5.3,.55,5.2,'pale');
      for(const side of [-1,1])for(let i=0;i<(c.low?3:8);i++)b.add('wedge',-6+i*(c.low?3.1:1.25),2.0,side*3.82,.9,.7,.31,'pale',0,side*.12,0);
      gun(c,b,1.0,2.7,0,{size:1.55,length:4.5,barrels:2,elevation:.16,rail:true});habitat(c,b,-5.4,3.0,0,2.6,.85,2.2,'dark');
      mast(c,b,-5.6,3.9,-.5,1.1);detail(c,()=>{for(const side of [-1,1]){pipe(c,b,[6,.9,side*2.6],[9,.9,side*2.6],.15,'metal');for(let i=0;i<8;i++)b.box(-3.3+i*.55,3.31,side*2.0,.15,.05,.6,'soot');}});
    },
    'LSR-03'(c){
      const b=c.fixed;b.add('arrow',-.2,1.5,0,20,1.05,2.5,'ivory');b.add('wedge',3.8,1.93,0,8.3,.65,1.6,'pale');
      for(const side of [-1,1]){
        b.add('triangle',-2,.95,side*2.25,12,.42,3.1,'metal',0,side*.18,0);
        b.add('arrow',-2.6,.72,side*3.35,13.0,.65,1.25,'dark',0,side*.07,0);
        for(const x of [-6.6,1.35]){b.cyl(x,.64,side*3.35,.81,.48,'dark');b.cyl(x,.91,side*3.35,.72,.12,'brass');b.cyl(x,.99,side*3.35,.59,.055,'soot');detail(c,()=>{for(let k=0;k<5;k++)b.box(x,1.05,side*3.35,1.0,.025,.12,'metal',0,k*PI/5,0);});}
      }
      b.add('wedge',-2.8,2.25,0,4.2,1.1,1.65,'glass');b.add('wedge',-6.2,1.7,0,2.5,.55,2.1,'olive');
      b.add('triangle',-7,2.35,0,2.2,1.7,.09,'dark',PI/2);mast(c,b,-3.1,2.9,0,.8);
      gun(c,b,3.0,2.03,0,{size:.48,length:2.3,rail:true,elevation:.04});
    },
    'LSC-05'(c){
      const b=c.fixed;for(const x of [-5.6,5.6])for(const side of [-1,1])track(c,b,x,side*2.75,4.7,1.2,1.1);
      b.add('plate',0,1.85,0,16.8,1.8,7.8,'olive');b.add('plate',-1.9,3.0,0,7.8,.65,5.8,'pale');
      for(const x of [-4.8,3.0])for(const side of [-1,1]){
        b.plate(x,3.0,side*2.0,3.0,.55,1.8,'dark');
        if(c.low)b.box(x,3.3,side*2.0,2.55,.05,1.42,'soot');else for(let i=0;i<4;i++)for(let j=0;j<4;j++)b.plate(x-1.05+i*.7,3.33,side*2-.6+j*.4,.48,.08,.28,'metal');
      }
      b.add('taper',-1.8,4.45,0,2.8,3.2,2.8,'pale');
      for(const a of [0,PI/2,PI,PI*1.5]){const x=-1.8+Math.sin(a)*1.29,z=Math.cos(a)*1.29;b.add('plate',x,5.4,z,1.95,1.7,.12,'dark',0,a,0);detail(c,()=>{for(let i=0;i<5;i++)b.box(x,4.83+i*.28,z,1.6,.026,.14,'brass',0,a);});}
      mast(c,b,-1.8,6,0,1.3);radar(c,-1.8,7.3,0,.85);
      gun(c,b,6.1,2.83,0,{size:.7,length:1.8,barrels:2,elevation:.3});
      detail(c,()=>{gun(c,b,-6.6,2.9,0,{size:.46,length:1.3,barrels:2,elevation:.4});});
    },
    'LSG-02'(c){
      const b=c.fixed;for(const side of [-1,1]){
        for(const x of [-5,3.7])track(c,b,x,side*2.8,7.3,1.35,1.05);
        b.add('arrow',-.9,1.7,side*2.75,19.3,1.4,2.7,'white');habitat(c,b,-1.6,2.5,side*2.75,15.3,1.7,2.35,'white');
        b.add('vault',-2.1,4.33,side*2.75,12.4,.5,1.9,'ivory');
        windows(c,b,-8.2,3.25,side*3.96,27,.48,'x','glass');
        b.box(-4,3.65,side*3.98,.9,.19,.035,'red');b.box(-4,3.65,side*3.98,.19,.9,.035,'red');
      }
      for(const x of [-5.4,-.3,4.9]){b.plate(x,3.46,0,1.4,.64,4.4,'white');windows(c,b,x+.73,3.49,-1.75,6,.58,'z','glass');}
      b.plate(8.1,2.8,0,4.0,.3,4.8,'white');b.plate(8.1,2.99,0,3.55,.08,3.9,'dark');
      b.box(8.1,3.05,0,1.65,.025,.22,'white');b.box(7.35,3.05,0,.2,.025,1.65,'white');b.box(8.85,3.05,0,.2,.025,1.65,'white');
      habitat(c,b,-7.0,4.4,0,2.8,.85,1.3,'white');mast(c,b,-7.0,5.25,0,.95);
    },
    'LSQ-09'(c){
      const b=c.fixed;for(const side of [-1,1]){track(c,b,-3.4,side*2.6,6.5,1.45,1.25);track(c,b,3.5,side*2.6,5.5,1.45,1.25);b.add('plate',-.2,2.1,side*2.7,16.0,1.3,1.5,'olive');}
      b.plate(-6.1,1.72,0,4.0,.8,4.8,'dark');b.plate(5.7,1.68,0,3.0,.65,4.8,'pale');b.plate(-.2,1.37,0,11.5,.22,4.2,'soot');
      const g=gun(c,b,.0,1.6,0,{size:2.0,length:5.4,elevation:55*PI/180});
      b.beam([-3.5,2.0,-1.5],[.2,3.7,-1.2],.26,'metal');b.beam([-3.5,2.0,1.5],[.2,3.7,1.2],.26,'metal');
      for(const x of [-5.5,4.8])for(const side of [-1,1]){
        b.beam([x,1.65,side*2.8],[x+1.2,.25,side*4.55],.24,'brass');b.add('wedge',x+1.2,.14,side*4.55,1.9,.28,1.5,'dark');
      }
      b.add('wedge',-5.1,2.3,0,4,.65,2.4,'metal',0,0,-.1);
      for(let i=0;i<(c.low?4:8);i++)b.add('cylinder',-6.5+i*(c.low?.8:.4),2.92+i*.06,0,.35,1.9,.35,'brass',PI/2);
      detail(c,()=>{for(let i=0;i<10;i++)b.box(-6.8+i*.38,2.7,0,.12,.15,2.4,'dark');});
    },
    'LSF-12'(c){
      const b=c.fixed;tracks(c,b,19.8,5.6,3,5.5);b.plate(-.3,1.55,0,21.0,.7,6.6,'soot');
      for(const x of [-4.8,1.4]){
        b.add('taper',x,3.1,-.45,3.0,2.6,3.0,'rust');b.add('taper',x,4.65,-.45,2.0,1.0,2.0,'metal');b.cyl(x,5.21,-.45,.89,.08,'soot');b.cyl(x,5.25,-.45,.58,.06,'orange');
        b.ring(x,4.2,-.45,1.21,'brass',PI/2);detail(c,()=>{for(let k=0;k<6;k++){const a=k/6*TAU;b.beam([x+Math.cos(a)*1.5,1.9,-.45+Math.sin(a)*1.5],[x+Math.cos(a)*.9,4.8,-.45+Math.sin(a)*.9],.08,'dark');}});
      }
      for(let i=0;i<3;i++){b.cyl(-8.3+i*1.45,3.4+i*.65,-1.55,.28,3.6+i*1.3,'rust');b.ring(-8.3+i*1.45,5.2+i*1.3,-1.55,.33,'dark',PI/2);}
      b.plate(6.1,2.25,1.7,5.3,1.4,2.6,'olive');crane(c,b,5.4,2.9,.5,.82,4.5);
      detail(c,()=>{for(let i=0;i<4;i++){pipe(c,b,[-7.2,2.4+i*.23,2.65],[4,2.4+i*.23,2.65],.08,i%2?'brass':'metal');pipe(c,b,[-4.6+i*1.9,2.3,2.65],[-4.6+i*1.9,4,-.2],.12,'dark');}for(let i=0;i<7;i++)b.add('wedge',-7.5+i*1.45,1.95,2.1,1,.32,.8,'rust');});
    },
    'LSH-14'(c){
      const b=c.fixed;for(const side of [-1,1]){track(c,b,-3.1,side*2.25,10.6,1.15,1.3);b.plate(-2,1.95,side*2.38,13.3,.55,.68,'olive');}
      b.add('cylinder',-2,2.55,0,4.25,13.6,4.25,'pale',0,0,-PI/2);
      for(let i=0;i<(c.low?3:8);i++)b.ring(-7.7+i*(c.low?5.3:1.52),2.55,0,2.16,'dark',0,PI/2);
      b.add('cylinder',4.65,2.55,0,5.05,.85,5.05,'metal',0,0,-PI/2);
      const d=c.layer(c.content,'helical-drill');d.group.position.set(5.1,2.55,0);d.add('cone',1.7,0,0,4.8,4.2,4.8,'dark',0,0,-PI/2);d.add('helix',1.7,0,0,4.15,4.8,4.8,'brass');d.finish();c.dynamic.drills.push(d.group);
      b.add('wedge',-7.1,3.7,0,3.15,1.3,2.3,'olive');b.add('wedge',-6.8,4.0,0,2.0,.55,2.45,'glass');
      detail(c,()=>{for(const side of [-1,1])for(let i=0;i<3;i++)pipe(c,b,[-7.8,2.2+i*.3,side*2.2],[3.8,2.2+i*.3,side*2.2],.085,i%2?'brass':'metal');});
    },
    'LSM-06'(c){
      const b=c.fixed;for(const side of [-1,1]){tracksSingle(c,b,side*2.7,19.7,3,5.4);b.add('arrow',0,1.62,side*2.5,21.1,1.15,2.6,'olive');b.add('arrow',.1,2.46,side*2.5,21.6,.38,2.7,'dark');
        for(let i=0;i<(c.low?3:7);i++){const x=-7.5+i*(c.low?6.4:2.3);b.plate(x,1.8,side*3.85,1.45,.66,.08,'soot');detail(c,()=>{b.box(x,2.16,side*3.89,1.46,.04,.05,'light');});}
        for(let i=0;i<6;i++)b.box(-7.8+i*2.7,2.69,side*2.6,1.3,.025,.08,'ivory');
      }
      b.plate(-7.8,1.65,0,2.7,1.1,3.6,'dark');b.plate(8.6,1.48,0,2.3,.8,3.6,'pale');
      habitat(c,b,-4.6,2.65,-2.6,4.1,1.6,1.45,'pale');mast(c,b,-5.4,4.25,-2.6,1.6);radar(c,-3.7,4.4,-2.6,.95);
      const n=c.low?1:3;for(let i=0;i<n;i++)drone(c,1+i*2.2,3.35+(i%2)*.6,i%2?2.5:-.4,i*2.3);
      detail(c,()=>{for(let i=0;i<9;i++){b.box(-7.6+i*1.7,1.3,0,.14,.1,3.8,'brass');b.box(-7.6+i*1.7,2.12,0,.06,.05,2.1,'metal');}});
    },
    'LSO-04'(c){
      const b=c.fixed;
      for(let i=0;i<3;i++){
        const x=-7.3+i*7.1,z=i===0?.35:i===2?-.25:0;
        for(const side of [-1,1])track(c,b,x,side*1.72+z,5.5,1.0,1.0);
        b.plate(x,1.4,z,6.1,.52,4.0,'dark');b.add('cylinder',x,2.48,z,3.15,5.8,3.15,'pale',0,0,-PI/2);
        for(const j of [-1,1])b.ring(x+j*2.1,2.48,z,1.62,'brass',0,PI/2);
        detail(c,()=>{for(let k=0;k<4;k++)b.box(x-2.3+k*1.55,2.65,z+1.59,.45,.08,.04,'rust');pipe(c,b,[x-2.2,3.98,z],[x+2.2,3.98,z],.075,'dark');});
        if(i<2){b.add('cylinder',x+3.45,1.7,z,1.0,1.3,1.0,'soot',0,0,-PI/2);b.box(x+3.5,1.2,z,1.5,.22,1.1,'metal');}
        b.beam([x,1.6,z+1.6],[x,1.45,z+2.45],.15,'brass');b.add('torus',x,1.39,z+2.55,.6,.6,.6,'dark',0,PI/2);
      }
      habitat(c,b,8.1,3.1,-.25,3.3,1.0,2.05,'olive');b.add('wedge',9.1,3.8,-.25,1.5,.6,2.15,'glass');mast(c,b,7.7,4.1,-.25,.8);
    },
    'LSP-02'(c){
      const b=c.fixed;for(const side of [-1,1])track(c,b,-.3,side*1.6,16.1,.95,.95);
      b.add('arrow',-.2,1.42,0,18.0,1.0,3.25,'olive');b.add('wedge',4.4,1.89,0,7.2,.45,2.75,'pale');
      b.plate(-4.6,2.24,0,5.7,1.35,2.35,'rust');for(let i=0;i<4;i++)b.plate(-6.8+i*1.5,2.28,0,.13,1.54,2.5,'dark');
      b.add('wedge',-.8,2.2,0,3.6,1.0,1.9,'glass');gun(c,b,4.15,2.1,0,{size:.54,length:2.0,elevation:.09});
      mast(c,b,-.8,2.8,-.4,1.35);detail(c,()=>{b.beam([-1.5,2.5,.6],[-2.0,4.0,.6],.05,'dark');b.box(-2,4.0,.6,.54,.13,.34,'brass');});
    },
    'LSE-08'(c){
      const b=c.fixed;track(c,b,3.5,0,6.5,1.65,1.0);for(const side of [-1,1])track(c,b,-5.4,side*3.25,5.6,1.22,1.05);
      b.add('triangle',-.6,1.65,0,18.8,1.0,8.6,'pale');b.add('triangle',-2.1,2.2,0,11.8,.35,6.1,'olive');
      const baseX=-2.7,baseY=2.4,h=6.9;
      for(let i=0;i<3;i++){const a=i/3*TAU,dx=Math.cos(a),dz=Math.sin(a);b.beam([baseX+dx*2.3,baseY,dz*2.3],[baseX+dx*.45,baseY+h,dz*.45],.22,'dark');}
      for(let j=0;j<4;j++)for(let i=0;i<3;i++){
        const a=i/3*TAU,aa=(i+1)/3*TAU,r=2.3-j*.49,rr=2.3-(j+1)*.49,y=baseY+j*h/4,yy=baseY+(j+1)*h/4;
        b.beam([baseX+Math.cos(a)*r,y,Math.sin(a)*r],[baseX+Math.cos(aa)*r,y,Math.sin(aa)*r],.08,'brass');
        detail(c,()=>b.beam([baseX+Math.cos(a)*r,y,Math.sin(a)*r],[baseX+Math.cos(aa)*rr,yy,Math.sin(aa)*rr],.06,'metal'));
      }
      b.cyl(baseX,baseY+h+.1,0,.93,.28,'dark');b.cyl(baseX,baseY+h+.55,0,.67,.65,'light');b.add('cone',baseX,baseY+h+1.1,0,2.0,.5,2.0,'pale');
      radar(c,baseX,baseY+h+1.5,0,.9);habitat(c,b,-5.5,2.1,0,3.4,.8,2.4,'olive');
      detail(c,()=>{for(const side of [-1,1])for(let i=0;i<3;i++)mast(c,b,-1.9+i*1.3,2.5,side*1.5,1.6+i*.5);});
    },
    'LSD-13'(c){
      const b=c.fixed;tracks(c,b,18,5.0,3,5.3);b.add('hex',-.1,1.95,0,20,1.7,6.5,'olive');b.add('hex',-.8,2.96,0,15.4,.5,4.7,'pale');
      for(const side of [-1,1])for(let i=0;i<6;i++){
        const x=-7.4+i*2.6;b.plate(x,2.45,side*2.84,2.12,1.05,1.0,i%3===1?'rust':'pale');b.plate(x,2.55,side*3.37,1.65,.54,.045,'dark');
        detail(c,()=>{b.box(x-.64,2.92,side*3.41,.18,.08,.05,'brass');b.box(x+.64,2.92,side*3.41,.18,.08,.05,'brass');});
      }
      habitat(c,b,-4.9,3.24,0,4.2,1.12,2.25,'olive');radar(c,-5.3,4.55,0,.82);gun(c,b,4.4,3.2,0,{size:.95,length:2.7,barrels:2,elevation:.13});
    },
    'LSA-15'(c){
      const b=c.fixed;tracks(c,b,21.2,6.0,4,4.9);b.add('leaf',0,1.8,0,24.0,1.6,8.6,'olive');b.add('leaf',-.4,2.7,0,22.5,.35,8.2,'pale');
      for(const side of [-1,1])for(let i=0;i<6;i++){
        const x=-8.3+i*3.22,z=side*(2.18+(i>0&&i<5?.25:0));greenhouse(c,b,x,2.95,z,2.84,2.35,1.18+(i%2)*.18);
        detail(c,()=>{b.box(x,3.05,z+side*1.4,2.6,.05,.3,'metal');});
      }
      b.add('vault',-.4,4.0,0,16.5,2.3,1.7,'glass');b.add('wedge',-.5,4.75,0,15.5,.38,2.1,'ivory',0,0,0);
      for(const x of [-5.9,.0,5.8]){b.add('pyramid',x,5.23,0,1.5,1.1,1.5,'brass');b.box(x,4.0,0,.18,2.5,2.2,'pale');}
      b.add('hex',-9.1,3.5,0,2.8,1.35,2.4,'pale');mast(c,b,-9,4.3,0,1.1);
      detail(c,()=>{for(let i=0;i<15;i++)b.box(-8+i*1.1,3.25,0,.08,.1,2.6,'brass');});
    },
    'LSW-16'(c){
      const b=c.fixed;
      for(const side of [-1,1]){tracksSingle(c,b,side*3.75,21.0,4,4.7);b.add('arrow',0,2.0,side*3.8,23,1.9,2.7,'pale');b.add('arrow',.1,3.12,side*3.8,22.4,.4,2.9,'olive');
        for(let i=0;i<(c.low?3:8);i++)b.plate(-8+i*(c.low?8:2.3),2.6,side*2.28,1.6,.55,.09,'dark');
      }
      b.plate(-9.0,2.4,0,3.3,2.0,6.7,'olive');habitat(c,b,-9,3.5,0,2.7,1.7,2.8,'pale');radar(c,-9,5.5,0,.8);
      b.box(-1.2,1.2,0,15.5,.24,5.0,'dark');for(const side of [-1,1])b.box(-.8,1.44,side*1.6,16.8,.12,.14,'brass');
      for(const x of [-4.8,5.1])crane(c,b,x,3.25,0,1.0,8.8);
      for(let i=0;i<(c.low?3:7);i++)b.add('wedge',-6+i*(c.low?5:1.9),1.75,0,.65,.5,3.3,'metal');
      detail(c,()=>{for(const side of [-1,1])for(let i=0;i<8;i++)b.box(-7.5+i*2.0,3.45,side*2.4,1.5,.08,.4,'rust');});
    },
    'LSN-17'(c){
      const b=c.fixed;tracks(c,b,23,7.0,5,4.25);
      for(let d=0;d<4;d++){
        const y=1.55+d*.96,l=24-d*1.55,w=8.7-d*.9;b.plate(-d*.45,y,0,l,.7,w,d%2?'pale':'olive');
        for(const side of [-1,1]){windows(c,b,-l*.42-d*.45,y+.18,side*w*.505,c.low?4:17,c.low?l*.22:l*.051,'x','light');detail(c,()=>{for(let i=0;i<11;i++)b.box(-l*.43+i*l*.086-d*.45,y+.1,side*w*.5,.12,.84,.17,'dark');});}
      }
      for(const x of [-7.0,5.5])for(const side of [-1,1]){
        const z=side*2.65;b.plate(x,5.35,z,1.5,.5,1.5,'dark');
        b.box(x,6.85,z,.25,2.75,.25,'rust');b.box(x+1.2,8.1,z,3.1,.25,.26,'rust');b.beam([x,8.0,z],[x+2.4,7.1,z],.08,'brass');b.box(x+2.25,7.05,z,.035,1.8,.035,'dark');
      }
      for(const x of [-3.9,1]){b.add('taper',x,5.45,0,2.5,1.3,2.5,'rust');b.cyl(x,6.15,0,.75,.12,'soot');b.cyl(x,6.2,0,.43,.04,'orange');}
      habitat(c,b,-8.6,5.0,0,2.5,1.6,2.2,'pale');mast(c,b,-8.6,6.6,0,1.15);
      detail(c,()=>{for(const side of [-1,1]){b.box(-.7,3.2,side*3.72,1.05,3.75,.24,'dark');for(let i=0;i<5;i++)b.box(-.7,1.5+i*.72,side*3.92,.7,.1,.2,'brass');}});
    },
    'LSX-11'(c){
      const b=c.fixed;tracks(c,b,15.8,4.5,3,4.5);b.add('hex',-1.1,1.85,0,17.8,1.55,5.6,'dark');
      for(const side of [-1,1]){b.box(-.6,.7,side*4.2,3.6,.55,5.6,'metal');b.plate(-.6,.30,side*6.6,3.2,.42,2.3,'dark');}
      for(const x of [-9.1,8.3]){b.box(x,.65,0,4.6,.45,2.3,'metal');b.plate(x+(x>0?1.5:-1.5),.25,0,2,.35,3.4,'dark');}
      b.plate(-2,2.65,0,6.0,.6,4.0,'olive');
      const g=gun(c,b,-1.25,2.9,0,{size:1.45,length:9.4,elevation:78*PI/180,rail:true});
      const coils=c.layer(g.recoil,'accelerator-coils');for(let i=0;i<(c.low?4:8);i++){const x=1+i*(c.low?2.3:1.05);coils.ring(x,0,0,.62,'brass',0,PI/2);coils.box(x,0,0,.12,1.4,.12,'metal');}coils.finish();
      for(const side of [-1,1])b.add('plate',-5.8,2.7,side*1.5,4.5,1.1,1.1,'rust');
      detail(c,()=>{b.beam([-4.7,2.5,-1.1],[0.2,6.1,-.75],.17,'pale');b.beam([-4.7,2.5,1.1],[0.2,6.1,.75],.17,'pale');});
    },
    'LSX-12'(c){
      const b=c.fixed;tracks(c,b,18.3,4.6,3,5.3);b.add('arrow',-.3,1.6,0,20.5,1.0,5.7,'dark');b.add('hex',-.6,2.35,0,17.0,.55,4.2,'olive');
      for(let j=0;j<3;j++){
        const x=-5.7+j*5.3,y=2.65,h=4.1+(j%2)*1.1;
        b.plate(x,y+.3,0,3.2,.6,3.3,'metal');
        for(const side of [-1,1]){b.add('plate',x,y+h*.54,side*1.0,.58,h, .6,'pale',0,0,side*.015);b.add('plate',x,y+h+.25,side*1.0,.95,.45,.95,'brass');}
        b.plate(x,y+.95,0,.65,.48,2.35,'pale');b.add('crystal',x,y+h*.65,0,.8,2.3,.8,'cold');
        detail(c,()=>{for(let k=0;k<6;k++)b.box(x-.34,y+1.3+k*.4,1.32,.8,.04,.1,'brass');});
      }
      habitat(c,b,-8.4,2.42,0,2.1,.7,2.2,'dark');
      detail(c,()=>{for(const side of [-1,1])for(let i=0;i<13;i++)b.plate(-7.6+i*1.18,2.0,side*2.5,.13,1.4,.6,'metal',0,side*.2);});
    },
    'LSX-13'(c){
      const b=c.fixed;
      b.add('hex',-.65,1.7,0,15.7,1.2,7.4,'pale');
      for(let i=0;i<6;i++){
        const a=i/6*TAU,x=Math.cos(a)*5.2,z=Math.sin(a)*4.0;
        b.beam([0,1.4,0],[x,.7,z],.65,'dark',.8);track(c,b,x,z,3.2,.9,.95);
      }
      b.cyl(-.4,2.43,0,2.25,.42,'dark');b.add('dish',-.4,3.8,0,5.9,3.0,5.9,'glass');b.ring(-.4,3.88,0,2.93,'brass',PI/2);
      for(let i=0;i<6;i++){
        const a=i/6*TAU,x=-.4+Math.cos(a)*3.35,z=Math.sin(a)*3.35;
        b.add('petal',x,3.05,z,4.25,.24,2.2,'metal',0,-a,0);b.add('petal',x,3.2,z,3.72,.09,1.65,'glass',0,-a,0);
        detail(c,()=>{b.beam([-.4,2.2,0],[x,3.03,z],.12,'brass');});
      }
      b.add('arrow',5.4,1.8,0,7.2,.72,2.3,'olive');habitat(c,b,6.8,2.16,0,2.9,.85,1.8,'dark');
      mast(c,b,-.4,4.0,0,2.6);
    },
    'LSX-14'(c){
      const b=c.fixed;tracks(c,b,19.0,4.8,3,5.3);b.add('hex',0,1.8,0,20.5,1.45,6.4,'dark');b.add('hex',0,2.63,0,17.3,.35,4.5,'metal');
      for(const side of [-1,1])for(let i=0;i<(c.low?7:17);i++)b.add('plate',-8.0+i*(c.low?2.5:1.0),2.0,side*2.9,.16,2.1,1.0,'metal',0,side*.2,0);
      for(let i=0;i<3;i++){
        const x=-5.6+i*5.3,size=i===1?3.8:2.9,h=i===1?3.2:2.2;
        b.add('pyramid',x,2.9+h/2,0,size,h,size,'pale');b.add('pyramid',x,2.9+h*.84,0,size*.42,h*.5,size*.42,'glass');
        detail(c,()=>{for(let j=0;j<4;j++)b.plate(x,3.0+j*h*.18,0,size*(1-j*.17),.055,size*(1-j*.17),'brass');});
      }
      ringGroup(c,-.3,5.0,0,2.25,.8,.4);if(!c.low)ringGroup(c,-.3,5.0,0,2.55,-.6,.7);
      habitat(c,b,8.0,2.6,0,2.7,.7,2.1,'olive');b.add('wedge',8.6,3.2,0,1.6,.45,2.0,'glass');
    }
  };
  function tracksSingle(c,b,z,length,n,pod){for(let i=0;i<n;i++)track(c,b,-length/2+pod/2+i*(length-pod)/Math.max(1,n-1),z,pod,1.12,1.05);}
  function build(ship,options={}){
    if(typeof ship==='string')ship=global.FLEET && global.FLEET.ships.find(s=>s.id===ship);
    if(!ship || !BUILDERS[ship.id])throw new RangeError('Unsupported landship id: '+(ship && ship.id));
    const profile=PROFILES[ship.id],lod=['low','medium'].includes(options.lod)?options.lod:'high',c=context(ship,lod!=='high',lod==='medium');
    BUILDERS[ship.id](c);c.fixed.finish();
    c.content.updateMatrixWorld(true);
    const bounds=new T.Box3().setFromObject(c.content);const size=bounds.getSize(new T.Vector3()),centre=bounds.getCenter(new T.Vector3());
    const scale=profile.length/size.x;
    c.content.scale.setScalar(scale);c.content.position.set(-centre.x*scale,-bounds.min.y*scale,-centre.z*scale);
    c.root.name=ship.id+' / '+ship.alias+' / '+lod;
    c.root.userData={s:ship,length:profile.length,width:size.z*scale,height:size.y*scale,dynamic:c.dynamic,features:profile.features.slice(),signature:ship.id+' / '+profile.silhouette,lod,silhouette:profile.silhouette,content:c.content,batches:c.batches,modelState:{motion:0,lastT:null,disposed:false}};
    c.root.updateMatrixWorld(true);
    update(c.root,0,0,{running:false,fireAge:Infinity});
    return c.root;
  }
  function update(root,t=0,dt,options={}){
    const u=root && root.userData,state=u && u.modelState;if(!state||state.disposed)return;
    const running=options.running!==false;
    const elapsed=Number.isFinite(dt)?Math.max(0,Math.min(dt,.1)):state.lastT===null?0:Math.max(0,Math.min(t-state.lastT,.1));
    state.lastT=t;if(running)state.motion+=elapsed;
    const clock=state.motion,d=u.dynamic;
    if(running){
      if(d.trackGroups.length){const touched=new Set();
      d.trackGroups.forEach(item=>{
        const m=item.motion;scratch.position.copy(m.position);scratch.rotation.set(0,0,m.phase-clock*m.speed*(u.s.speed||32)/32);scratch.scale.setFromMatrixScale(item.matrix);scratch.updateMatrix();item.mesh.setMatrixAt(item.index,scratch.matrix);touched.add(item.mesh);
      });touched.forEach(mesh=>mesh.instanceMatrix.needsUpdate=true);}
      d.radars.forEach((g,i)=>{g.rotation.y=clock*.28+(g.userData.baseY||0)+i*.7;});
      d.drills.forEach(g=>g.rotation.x=-clock*.7);
      d.drones.forEach(({group,base,phase})=>{group.position.y=base.y+Math.sin(clock*1.4+phase)*.15;group.position.x=base.x+Math.cos(clock*.4+phase)*.12;group.rotation.y=Math.sin(clock*.4+phase)*.12;});
      d.rings.forEach(({group,base},i)=>{group.rotation.set(base.x,base.y,base.z+clock*.1*(i%2?-1:1));});
    }
    const fireAge=Number.isFinite(options.fireAge)?options.fireAge:Infinity;
    const kick=fireAge>=0&&fireAge<.75?Math.sin(Math.min(1,fireAge/.09)*PI*.5)*Math.max(0,1-fireAge/.75):0;
    d.guns.forEach(g=>{g.recoil.position.copy(g.recoilRest).addScaledVector(g.recoilDirection,-kick*.36);});
    d.flash.forEach((flash,i)=>{const age=fireAge-i*.018;flash.visible=age>=0&&age<.16;if(flash.visible){const k=1-age/.16;flash.scale.copy(flash.userData.restScale).multiplyScalar(.5+k*.85);}});
  }
  function dispose(root){
    if(!root || !root.userData.modelState || root.userData.modelState.disposed)return;
    root.userData.modelState.disposed=true;
    // Do not dispose geometry or materials here. Another ship can be using
    // the same cached primitives, low-LOD layers and material objects.
    root.traverse(obj=>{if(obj.isInstancedMesh)obj.dispose();});
    root.removeFromParent();
    if(root.userData.content)root.userData.content.clear();
    root.clear();root.userData.content=null;
    root.userData.batches.length=0;
    Object.values(root.userData.dynamic).forEach(value=>{if(Array.isArray(value))value.length=0;});
  }
  global.LANDSHIP_MODELS={build,update,dispose,traits};
})(typeof window!=='undefined'?window:globalThis);
