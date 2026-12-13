/* GX / photographic finish. The same pipeline drives the interactive camera and master frames. */
(function(){
 'use strict';
 const T=window.THREE;if(!T)return;
 const vertexShader=`varying vec2 coord;
 void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`;
 function create(renderer){
  const size=new T.Vector2(),gl=renderer.getContext();
  if(!renderer.capabilities.isWebGL2||!gl.getExtension('EXT_color_buffer_float'))return null;
  const makeTarget=(depthBuffer=false)=>new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,depthBuffer,stencilBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
  const beauty=makeTarget(true),a=makeTarget(),b=makeTarget(),wide=makeTarget();
  const plane=new T.PlaneGeometry(2,2),camera=new T.OrthographicCamera(-1,1,1,-1,0,1),quad=new T.Mesh(plane);quad.frustumCulled=false;quad.material.dispose();
  const mat=(uniforms,fragmentShader)=>new T.ShaderMaterial({vertexShader,uniforms,fragmentShader:'varying vec2 coord;\n'+fragmentShader,depthWrite:false,depthTest:false,toneMapped:false});
  const down=mat({image:{value:beauty.texture},px:{value:new T.Vector2()}},`uniform sampler2D image;uniform vec2 px;
    vec3 sampleBright(vec2 p){vec3 c=texture2D(image,p).rgb;float m=max(max(c.r,c.g),c.b);return min(c,vec3(7.))*smoothstep(1.05,2.65,m);}
    void main(){vec2 d=px*.88;vec3 c=sampleBright(coord+d)+sampleBright(coord-d)+sampleBright(coord+vec2(d.x,-d.y))+sampleBright(coord+vec2(-d.x,d.y));gl_FragColor=vec4(c*.25,1.);}`);
  const blur=mat({image:{value:null},delta:{value:new T.Vector2()}},`uniform sampler2D image;uniform vec2 delta;
    void main(){vec3 c=texture2D(image,coord).rgb*.227027;
    c+=(texture2D(image,coord+delta*1.384615).rgb+texture2D(image,coord-delta*1.384615).rgb)*.316216;
    c+=(texture2D(image,coord+delta*3.230769).rgb+texture2D(image,coord-delta*3.230769).rgb)*.070270;
    gl_FragColor=vec4(c,1.);}`);
  const final=mat({image:{value:beauty.texture},halo:{value:a.texture},wash:{value:wide.texture},exposure:{value:1},space:{value:0},amount:{value:1},pixel:{value:new T.Vector2()}},`
   uniform sampler2D image,halo,wash;uniform float exposure,space,amount;uniform vec2 pixel;
   vec3 aces(vec3 v){return clamp((v*(2.51*v+.03))/(v*(2.43*v+.59)+.14),0.,1.);}
   float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
   void main(){
    vec2 st=coord;vec2 q=st-.5;
    vec3 c=texture2D(image,st).rgb;
    vec3 n=texture2D(image,st+vec2(0.,pixel.y)).rgb,s=texture2D(image,st-vec2(0.,pixel.y)).rgb;
    vec3 e=texture2D(image,st+vec2(pixel.x,0.)).rgb,w=texture2D(image,st-vec2(pixel.x,0.)).rgb;
    vec2 contour=vec2(luma(n-s),luma(w-e));float edge=length(contour);
    vec2 offset=contour/(.001+edge)*pixel*.64;
    vec3 aa=.5*(texture2D(image,st+offset).rgb+texture2D(image,st-offset).rgb);
    c=mix(c,aa,smoothstep(.07,.48,edge)*.46);
    vec3 bloom=texture2D(halo,st).rgb*.24+texture2D(wash,st).rgb*.195;
    vec3 grade=aces(max(vec3(0.),c+bloom*amount)*exposure*.69);
    float y=luma(grade);grade=mix(vec3(y),grade,1.09);
    grade+=vec3(-.006,.001,.009)*smoothstep(0.,.32,1.-y)*(1.-space*.64);
    grade*=1.-smoothstep(.085,.55,dot(q,q))*.42;
    grade=mix(grade*12.92,1.055*pow(max(grade,vec3(0.)),vec3(1./2.4))-.055,step(vec3(.0031308),grade));
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
    gl_FragColor=vec4(grade+grain*.009,1.);
   }`);
  let failed=false;
  function draw(pass,target){quad.material=pass;renderer.setRenderTarget(target);renderer.render(quad,camera);}
  function render(scene,view,{quality='balanced',star=0,deploy=0}={}){
   renderer.getDrawingBufferSize(size);const W=size.x,H=size.y;
   if(failed||!W||!H||W*H>10000000)return renderer.render(scene,view);
   const hi=quality==='high',msaa=hi&&W*H<4200000&&renderer.capabilities.maxSamples>=4?4:0;
   if(beauty.samples!==msaa){beauty.dispose();beauty.samples=msaa;}
   const dw=Math.max(2,Math.floor(W/3)),dh=Math.max(2,Math.floor(H/3));
   beauty.setSize(W,H);a.setSize(dw,dh);b.setSize(dw,dh);wide.setSize(Math.ceil(dw/3),Math.ceil(dh/3));
   const prev=renderer.getRenderTarget();
   try{
    renderer.setRenderTarget(beauty);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){failed=true;renderer.setRenderTarget(prev);return renderer.render(scene,view);}
    renderer.render(scene,view);const metrics={...renderer.info.render};
    down.uniforms.px.value.set(1/W,1/H);draw(down,a);
    const smudge=(from,to,x,y)=>{blur.uniforms.image.value=from.texture;blur.uniforms.delta.value.set(x/dw,y/dh);draw(blur,to);};
    smudge(a,b,1.35,0);smudge(b,a,0,1);smudge(a,b,4.8,0);smudge(b,wide,0,2.9);
    final.uniforms.exposure.value=renderer.toneMappingExposure;final.uniforms.space.value=star;final.uniforms.amount.value=.65+star*.72+deploy*.52;final.uniforms.pixel.value.set(1/W,1/H);
    draw(final,prev);return {...metrics,calls:metrics.calls+6,triangles:metrics.triangles+12};
   }finally{renderer.setRenderTarget(prev);}
  }
  return {render,dispose(){[beauty,a,b,wide,plane,down,blur,final].forEach(o=>o.dispose());},get active(){return !failed;}};
 }
 window.GAIA_OPTICS={create};
})();
