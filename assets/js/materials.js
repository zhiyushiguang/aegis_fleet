/* Deterministic, shared PBR detail maps. No downloads and no additional draw calls. */
(function(){
 'use strict';
 const T=window.THREE;if(!T)return;
 const maps=new Map(),size=256;
 const seedRandom=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 function texture(data,color=false){const tex=new T.DataTexture(data,size,size,T.RGBAFormat);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.anisotropy=4;if(color)tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true;return tex;}
 function generate(kind){
  if(maps.has(kind))return maps.get(kind);
  const rand=seedRandom(2187+kind.charCodeAt(0)*13),height=new Float32Array(size*size),albedo=new Uint8Array(size*size*4),rough=new Uint8Array(size*size*4),normal=new Uint8Array(size*size*4);
  const ground=kind==='ground',metal=kind==='metal',glass=kind==='glass',track=kind==='track',crop=kind==='crop';
  const scratch=new Float32Array(size);for(let y=0;y<size;y++)scratch[y]=rand()>.91?rand():0;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const i=y*size+x,n=rand(),wave=Math.sin(x*.16+Math.sin(y*.036)*3)*Math.sin(y*.098),grain=metal?Math.sin(y*2.7)*.3+n*.18:ground?wave*.25+n*.6:glass?n*.025:n*.22;
   const seam=!ground&&!glass&&!crop&&(x<2||y<2),wear=!ground&&!glass&&(x<6||x>250||y<5||y>251);
   height[i]=grain-(seam?.38:0)-(metal?scratch[y]*.11:0);
   let v=glass?251:ground?183+wave*18+n*27:track?190+n*22:crop?177+n*43:226+n*22;
   if(seam)v*=.62;else if(wear)v*=.91;
   const k=i*4;albedo[k]=Math.min(255,v+(ground?4:0));albedo[k+1]=Math.min(255,v+(crop?3:0));albedo[k+2]=Math.min(255,v-(ground?11:0));albedo[k+3]=255;
   const r=glass?123+n*10:metal?150+n*55:track?220+n*30:ground?232+n*22:202+n*42;
   rough[k]=rough[k+1]=rough[k+2]=r;rough[k+3]=255;
  }
  const strength=ground?1.2:metal?.6:glass?.12:.65;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const i=y*size+x,k=i*4,dx=(height[y*size+(x+1)%size]-height[y*size+(x+size-1)%size])*strength,dy=(height[((y+1)%size)*size+x]-height[((y+size-1)%size)*size+x])*strength,inv=1/Math.hypot(dx,dy,1);
   normal[k]=(-dx*inv*.5+.5)*255;normal[k+1]=(-dy*inv*.5+.5)*255;normal[k+2]=(inv*.5+.5)*255;normal[k+3]=255;
  }
  const value={map:texture(albedo,true),roughnessMap:texture(rough),normalMap:texture(normal)};maps.set(kind,value);return value;
 }
 function apply(mat,name){
  if(['light','cold','orange','energy','burn','water'].includes(name))return mat;
  const kind=name==='glass'?'glass':['metal','brass','steel','copper'].includes(name)?'metal':['ground','ridge','rock'].includes(name)?'ground':name==='track'?'track':['crop','field','leaf'].includes(name)?'crop':'paint';
  const d=generate(kind);if(!mat.map&&kind!=='glass')mat.map=d.map;mat.roughnessMap=d.roughnessMap;mat.normalMap=d.normalMap;mat.normalScale.setScalar(kind==='glass'?.075:kind==='ground'?.34:.22);mat.userData.detailKind=kind;return mat;
 }
 // Add UVs to custom convex primitives by projecting each face on its main axis.
 function uv(geo){if(geo.attributes.uv)return geo;const p=geo.attributes.position,n=geo.attributes.normal,out=new Float32Array(p.count*2);for(let i=0;i<p.count;i++){const nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i)),nz=Math.abs(n.getZ(i));out[i*2]=ny>=nx&&ny>=nz?p.getX(i)+.5:nx>=nz?p.getZ(i)+.5:p.getX(i)+.5;out[i*2+1]=ny>=nx&&ny>=nz?p.getZ(i)+.5:p.getY(i)+.5;}geo.setAttribute('uv',new T.BufferAttribute(out,2));return geo;}
 function environment(){
  if(environment.cached)return environment.cached;
  const w=256,h=128,data=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const t=y/(h-1),az=x/w*Math.PI*2,sun=Math.pow(Math.max(0,Math.cos(az-.8)),36)*Math.exp(-Math.pow((t-.34)/.12,2)),strip=Math.exp(-Math.pow((t-.48)/.027,2))*.17;
   const r=t<.5?124+(t/.5)*63:116-(t-.5)*88,g=t<.5?151+t*70:125-(t-.5)*111,b=t<.5?151+t*60:106-(t-.5)*107,k=(y*w+x)*4;
   data[k]=Math.min(255,r+sun*70+strip*55);data[k+1]=Math.min(255,g+sun*58+strip*49);data[k+2]=Math.min(255,b+sun*40+strip*35);data[k+3]=255;
  }
  const tex=new T.DataTexture(data,w,h,T.RGBAFormat);tex.mapping=T.EquirectangularReflectionMapping;tex.colorSpace=T.SRGBColorSpace;tex.magFilter=T.LinearFilter;tex.needsUpdate=true;environment.cached=tex;return tex;
 }
 window.AEGIS_MATERIALS={apply,uv,environment,getInfo:()=>({detailSets:maps.size,textureSize:size,source:'deterministic local PBR maps'})};
})();
