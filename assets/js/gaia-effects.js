/* Gaia exhibition propulsion: nozzle-local effects, shared materials, no private clock. */
(function(){
  'use strict';
  const T=window.THREE;if(!T)return;
  function create(model){
    const root=new T.Group();root.name='gx-propulsion-light';model.add(root);
    const light=new T.PointLight(0x79bfff,0,42,2);light.position.set(-21,3,0);root.add(light);
    const outer=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
      uniforms:{time:{value:0},power:{value:0},core:{value:0}},
      vertexShader:'varying vec2 vUv;varying vec3 vNormal;varying vec3 vEye;void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vNormal=normalize(normalMatrix*normal);vEye=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}',
      fragmentShader:'uniform float time,power,core;varying vec2 vUv;varying vec3 vNormal,vEye;void main(){float a=vUv.y;float grain=.83+.17*sin(vUv.x*62.+a*37.-time*15.);float bands=.65+.35*pow(.5+.5*cos(a*48.-time*9.),5.);float rim=pow(1.-abs(dot(normalize(vNormal),normalize(vEye))),.7);float fade=pow(1.-a,1.35)*smoothstep(0.,.045,a);vec3 c=mix(vec3(.13,.38,1.),vec3(.58,.90,1.),pow(1.-a,2.));c=mix(c,vec3(.88,.98,1.),core*.65);float alpha=fade*grain*(.3+.7*rim)*(.5+.5*bands)*power*(.62+core*.25);gl_FragColor=vec4(c,alpha);}' });
    const inner=outer.clone();inner.uniforms.core.value=1;
    const glow=new T.MeshBasicMaterial({color:0xa5e6ff,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending});
    const cone=new T.ConeGeometry(1,1,28,5,true),ring=new T.TorusGeometry(.39,.025,6,36),jets=[];
    (model.userData.gaia?.petals||[]).forEach((petal,i)=>{
      const mount=new T.Group();mount.name='gx-nozzle-light-'+i;mount.position.set(-3.5,.13,0);petal.g.add(mount);
      const length=6.8+(i%3)*.6,radius=.43;
      const sheath=new T.Mesh(cone,outer),core=new T.Mesh(cone,inner);sheath.rotation.z=core.rotation.z=Math.PI/2;
      mount.add(sheath,core);const lip=new T.Mesh(ring,glow);lip.rotation.y=Math.PI/2;mount.add(lip);
      jets.push({mount,sheath,core,length,radius});
    });
    let power=0,phase=0;
    function update(t,dt,options={}){
      power=options.star||0;if(Number.isFinite(options.seekTime))phase=options.seekTime;else if(options.running!==false)phase+=Math.min(dt||0,.08);
      outer.uniforms.time.value=inner.uniforms.time.value=phase;outer.uniforms.power.value=inner.uniforms.power.value=power;
      glow.opacity=power*.8;light.intensity=power*17;
      jets.forEach(({mount,sheath,core,length,radius},i)=>{
        mount.visible=power>.005;const pulse=1+Math.sin(phase*10+i*.83)*.035,L=length*Math.max(.01,power)*pulse;
        sheath.scale.set(radius*pulse,L,radius*pulse);sheath.position.x=-L/2;
        core.scale.set(radius*.46,L*.72,radius*.46);core.position.x=-L*.36;
      });
    }
    function getState(){model.updateWorldMatrix(true,true);return jets.map(({mount,sheath})=>{const anchor=mount.getWorldPosition(new T.Vector3()),base=sheath.localToWorld(new T.Vector3(0,-.5,0));return {visible:mount.visible,anchor:anchor.toArray(),base:base.toArray(),error:anchor.distanceTo(base)};});}
    function dispose(){jets.forEach(j=>j.mount.removeFromParent());root.removeFromParent();[cone,ring,outer,inner,glow].forEach(x=>x.dispose());}
    update(0,0);return {update,getState,dispose};
  }
  window.GAIA_EFFECTS={create};
})();
