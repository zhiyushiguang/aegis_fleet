/* Gaia exhibition environments. THREE r152 global; no network assets or animation loop. */
(function () {
  'use strict';
  const T = window.THREE;
  if (!T) return;
  const MODES = ['auto', 'desert', 'ocean', 'settlement', 'orbit'];
  const PRESETS = {
    desert: { sky: 0x213e59, horizon: 0xe89558, fog: 0xd68150, density: .0038, sun: 0xffba78, power: 2.95, sunPosition: [-49, 24, -26], hemi: 0xc4d3e4, ground: 0x995039, ambient: 1.05, fill: 0xa9d6ef, fillPower: .78, rim: 0xffdf9c, rimPower: 1.05, exposure: .96 },
    ocean: { sky: 0x125085, horizon: 0xadd7db, fog: 0x83b6c4, density: .0032, sun: 0xffedce, power: 2.65, sunPosition: [-28, 38, -47], hemi: 0xc0e6ff, ground: 0x267681, ambient: 1.25, fill: 0x91c6ec, fillPower: .76, rim: 0xb2ebff, rimPower: .82, exposure: .98 },
    settlement: { sky: 0x040c26, horizon: 0x475785, fog: 0x273963, density: .0049, sun: 0x93baff, power: 1.72, sunPosition: [-38, 39, 22], hemi: 0x7397d5, ground: 0x233652, ambient: .82, fill: 0xff9950, fillPower: 1.12, rim: 0x4bdcff, rimPower: 1.42, exposure: 1 },
    orbit: { sky: 0x010412, horizon: 0x071222, fog: 0x020610, density: 0, sun: 0xffe1ba, power: 2.55, sunPosition: [-46, 21, 12], hemi: 0x7597cc, ground: 0x122050, ambient: 1, fill: 0x719bff, fillPower: .84, rim: 0x88dfff, rimPower: 1.96, exposure: 1.02 }
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function random(seed) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }; }
  const shaderOutput = '\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n';
  // Bake one tile for the entire installation: turbulent density, independent grain,
  // and two signed derivatives for ripples. No image loads or per-frame CPU uploads.
  function weatherTile() {
    const size = 256, count = size * size, rand = random(48571);
    const data = new Uint8Array(count * 4), field = new Float32Array(count);
    for (let cells = 4, gain = .46; cells <= 128; cells *= 2, gain *= .56) {
      const lattice = Float32Array.from({ length: cells * cells }, () => rand() - .5);
      const mask = cells - 1, scale = cells / size;
      for (let y = 0; y < size; y++) {
        const iy = Math.floor(y * scale), a = iy * cells, b = ((iy + 1) & mask) * cells;
        let fy = y * scale - iy; fy *= fy * (3 - 2 * fy);
        for (let x = 0; x < size; x++) {
          const ix = Math.floor(x * scale), j = (ix + 1) & mask;
          let fx = x * scale - ix; fx *= fx * (3 - 2 * fx);
          field[y * size + x] += gain * ((1 - fy) * (lattice[a + ix] * (1 - fx) + lattice[a + j] * fx) + fy * (lattice[b + ix] * (1 - fx) + lattice[b + j] * fx));
        }
      }
    }
    for (let i = 0; i < count; i++) {
      const row = i & ~255, x = i & 255;
      data[i * 4] = clamp(128 + 295 * field[i], 0, 255);
      data[i * 4 + 1] = rand() * 256;
      data[i * 4 + 2] = clamp(128 + 1850 * (field[row + ((x + 1) & 255)] - field[row + ((x - 1) & 255)]), 0, 255);
      data[i * 4 + 3] = clamp(128 + 1850 * (field[(i + size) & 65535] - field[(i - size) & 65535]), 0, 255);
    }
    const map = new T.DataTexture(data, size, size);
    map.wrapS = map.wrapT = T.RepeatWrapping; map.generateMipmaps = true;
    map.minFilter = T.LinearMipmapLinearFilter; map.magFilter = T.LinearFilter; map.needsUpdate = true;
    return map;
  }
  const skyVertex = `varying vec3 ray;
    void main(){ray=position;vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=clip.xyww;}`;

  function create(config) {
    config = config || {};
    const { scene, renderer, camera, hemi, sun, fill } = config;
    if (!scene || !renderer) throw new Error('GAIA_ENVIRONMENT.create requires scene and renderer.');
    const original = { background: scene.background, fog: scene.fog, exposure: renderer.toneMappingExposure };
    const originals = [hemi, sun, fill].filter(Boolean).map(light => ({ light, color: light.color.clone(), intensity: light.intensity, position: light.position.clone(), groundColor: light.groundColor && light.groundColor.clone() }));
    const owner = new T.Group(); owner.name = 'GAIA environment'; owner.userData.gaiaEnvironment = true; scene.add(owner);
    const rim = new T.DirectionalLight(0xffffff, 0); rim.name = 'GAIA environmental rim'; rim.position.set(32, 14, 28); owner.add(rim);
    const tile = weatherTile();
    const background = new T.Color();
    const fog = new T.FogExp2(0xffffff, .002);
    let mode = 'auto', activeMode = null, world = null, disposed = false, dirty = true, running = false, settling = false, clock = 0, latest = {}, changes = 0;
    let exposureFactor = Number.isFinite(config.exposure) ? clamp(config.exposure, .1, 4) : 1;
    let lastExposure = original.exposure;
    const lastLightValues = new Map();

    function build(name) {
      const root = new T.Group(); root.name = 'GAIA ' + name;
      const geometries = new Set(), materials = new Set(), updaters = [];
      const rng = random({ desert: 7193, ocean: 4331, settlement: 1229, orbit: 9077 }[name]);
      const geometry = g => { geometries.add(g); return g; };
      const material = m => { materials.add(m); return m; };
      const standard = (color, extra) => material(new T.MeshStandardMaterial(Object.assign({ color, roughness: .85, metalness: .08 }, extra)));
      const basic = (color, extra) => material(new T.MeshBasicMaterial(Object.assign({ color }, extra)));
      const tick = { value: 0 }, weather = { value: tile };
      updaters.push(t => { tick.value = t; });
      const shader = (vertexShader, fragmentShader, extra) => material(new T.ShaderMaterial({
        uniforms: { tick, weather }, vertexShader, fragmentShader, ...extra
      }));
      // A parallax-free sky box. Render at far depth so opaque
      // surfaces reject expensive fragments before cloud/planet texture reads.
      function skyBox(fragment) {
        const o = mesh(box, shader(skyVertex, fragment, { side: T.BackSide, depthWrite: false }));
        o.frustumCulled = false; o.renderOrder = 900;
      }
      const box = geometry(new T.BoxGeometry(1, 1, 1));
      const rock = geometry(new T.IcosahedronGeometry(1, 1));
      function mesh(g, m, p, scale) {
        const o = new T.Mesh(g, m); if (p) o.position.set(...p); if (scale) o.scale.set(...scale);
        o.receiveShadow = !m.isShaderMaterial && !m.isMeshBasicMaterial; root.add(o); return o;
      }
      function instances(g, m, rows, shadows) {
        if (!rows.length) return null;
        const o = new T.InstancedMesh(g, m, rows.length), transform = new T.Object3D(), color = new T.Color();
        for (let i = 0; i < rows.length; i++) {
          const row = rows[i]; transform.position.set(...row.p); transform.rotation.set(...(row.r || [0, 0, 0])); transform.scale.set(...(row.s || [1, 1, 1])); transform.updateMatrix(); o.setMatrixAt(i, transform.matrix);
          if (row.c !== undefined) o.setColorAt(i, color.set(row.c));
        }
        o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true;
        o.castShadow = !!shadows; o.receiveShadow = !m.isMeshBasicMaterial && !m.isShaderMaterial; o.computeBoundingSphere(); root.add(o); return o;
      }
      function ring(radius, width, m, x, z, y, start, arc) {
        const g = geometry(new T.RingGeometry(radius - width, radius, 96, 1, start || 0, arc === undefined ? Math.PI * 2 : arc));
        const o = mesh(g, m, [x || 0, y === undefined ? .035 : y, z || 0]); o.rotation.x = -Math.PI / 2; return o;
      }
      function terrain(size, divisions, height, baseColor, darkColor) {
        const g = geometry(new T.PlaneGeometry(size, size, divisions, divisions)); g.rotateX(-Math.PI / 2);
        const p = g.attributes.position, colors = new Float32Array(p.count * 3), c = new T.Color(), a = new T.Color(baseColor), b = new T.Color(darkColor);
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), z = p.getZ(i), y = height(x, z); p.setY(i, y);
          const n = .5 + .22 * Math.sin(x * .065 + z * .09) + .14 * Math.sin(x * .49 - z * .3) + .08 * Math.sin(y * 5 + z * .8);
          c.copy(a).lerp(b, clamp(n, 0, 1)); c.toArray(colors, i * 3);
        }
        g.setAttribute('color', new T.BufferAttribute(colors, 3)); g.computeVertexNormals();
        return mesh(g, standard(0xffffff, { vertexColors: true, roughness: 1, metalness: 0 }));
      }
      function sky() {
        const p = PRESETS[name];
        const rgb = value => 'vec3(' + new T.Color(value).toArray().map(v => v.toFixed(6)).join(',') + ')';
        skyBox(`varying vec3 ray;uniform sampler2D weather;uniform float tick;
          void main(){
            vec3 d=normalize(ray);
            float h=max(0.,d.y+.13);
            vec3 c=mix(${rgb(p.horizon)},${rgb(p.sky)},1.-exp(-h*5.));
            vec2 u=d.xz/max(.12,h+.16)*vec2(.24,.42)+vec2(.001*tick,0.);
            float a=texture2D(weather,u).r;
            float wisps=texture2D(weather,u*3.1+a*.32).r;
            float vapor=smoothstep(.48,.77,a*.75+wisps*.25)*smoothstep(0.,.13,h);
            ${name === 'desert' ? `
              vec3 sunDir=normalize(vec3(-.877,-.082,-.48));
              float r=length(d-sunDir);
              c=mix(c,mix(vec3(.29,.092,.067),vec3(.95,.51,.22),wisps),vapor*.75);
              c+=vec3(1.,.38,.085)*(.38*exp(-4.*r)+.85*exp(-21.*r));
              c+=vec3(2.8,1.48,.48)*(1.-smoothstep(.030,.032,r))*(1.-vapor*.72);
            ` : name === 'ocean' ? `
              c=mix(c,vec3(.77,.88,.9),vapor*.8);
              c+=vec3(1.,.87,.57)*.56*exp(-6.*length(d-normalize(vec3(-.46,.024,-.89))));
            ` : `
              c=mix(c,vec3(.037,.055,.14),vapor*.6);
              c+=vec3(.26,.056,.032)*exp(-9.*abs(d.y+.097))*(.45+.55*a);
            `}
            gl_FragColor=vec4(c,1.);${shaderOutput}}`);
      }
      // Keep the standard shadow receiver, modifying only its linear albedo.
      function surface(m, fragment) {
        m.customProgramCacheKey = () => 'gaia-' + name + '-surface';
        m.onBeforeCompile = s => {
          Object.assign(s.uniforms, { tick, weather });
          s.vertexShader = 'varying vec3 terrainP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nterrainP=(modelMatrix*vec4(position,1.)).xyz;');
          s.fragmentShader = 'varying vec3 terrainP;uniform sampler2D weather;uniform float tick;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + fragment);
        };
      }
      // More tessellation around the vessel, without stitching LOD rings.
      function groundGrid(n, halfWidth, linear) {
        const g = geometry(new T.PlaneGeometry(2, 2, n, n)); g.rotateX(-Math.PI / 2);
        const p = g.attributes.position, stretch = v => v * (linear + v * v * (halfWidth - linear));
        for (let i = 0; i < p.count; i++) p.setXYZ(i, stretch(p.getX(i)), 0, stretch(p.getZ(i)));
        return g;
      }
      function desert() {
        // Compress the far horizon into the upper strip of a downward 33° lens.
        const fall = r => Math.max(0, r - 115) * .22;
        function height(x, z) {
          const r = Math.hypot(x, z), edge = clamp((Math.hypot(x * .73, z) - 17) / 37, 0, 1);
          const phase = .106 * z - .071 * x + 1.8 * Math.sin(.037 * x + .024 * z);
          const crest = .5 + .5 * Math.sin(phase - .56 * Math.cos(phase));
          const swell = 4.2 * Math.sin(x * .04 + z * .026) + 1.6 * Math.sin(z * .111 + x * .046);
          return -.045 + edge * edge * (3 - 2 * edge) * (crest * 5.7 + swell + .32 * Math.sin(phase * 3.1)) - fall(r);
        }
        const g = groundGrid(174, 365, 65), pos = g.attributes.position;
        for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)));
        g.computeVertexNormals();
        const sand = standard(0xffffff, { roughness: 1, metalness: 0 });
        surface(sand, `
          vec2 q=terrainP.xz; float dist=length(q-cameraPosition.xz);
          vec2 wind=vec2(dot(q,vec2(.82,.57)),dot(q,vec2(-.57,.82)));
          float field=texture2D(weather,q*.012).r;
          float eddy=texture2D(weather,wind*vec2(.025,.093)+field*.24).r;
          vec4 grit=texture2D(weather,q*.159);
          float slip=wind.y+field*2.7+eddy*.48;
          float ripples=sin(slip*10.+sin(slip*3.))*smoothstep(.14,.6,eddy)*(1.-smoothstep(32.,91.,dist));
          float veil=texture2D(weather,wind*vec2(.019,.12)+vec2(tick*.012,0.)).r;
          vec3 dune=mix(vec3(.175,.031,.017),vec3(.52,.217,.062),smoothstep(.19,.81,field*.72+eddy*.28+terrainP.y*.024));
          dune*=.92+.095*ripples+.24*(grit.g-.5)+.16*grit.r;
          dune+=vec3(.095,.045,.019)*smoothstep(.54,.8,veil);
          // Dual continuous tread imprint and individual transverse cleats.
          float belt=abs(abs(q.y)-4.56);
          float path=(1.-smoothstep(.59,.84,belt))*smoothstep(-68.,-24.,q.x)*(1.-smoothstep(15.,17.,q.x));
          float cleat=smoothstep(.15,.7,sin((q.x+tick*.16+abs(belt)*.18)*16.));
          dune*=1.-path*(.19+cleat*.19);
          float ao=length(max(abs(q)-vec2(16.8,4.4),vec2(0.)));
          diffuseColor.rgb=dune*(.52+.48*smoothstep(.03,3.1,ao));`);
        mesh(g, sand);
        // Flat beds, undercuts, talus and a fluted cap, not scaled boulders.
        const strata = [.0,.22,.35,.42,.48,.71,.78,.92,.955,1], widths = [1.35,1,.83,.82,.71,.65,.58,.55,.61,.53];
        const beds = [0x70332c,0xaf5333,0x813b30,0xd67e46,0x642f29,0xa8482e,0xc76b3b,0x80392d,0xc57645,0xe79551];
        const mesa = geometry(new T.CylinderGeometry(1, 1, 1, 28, strata.length - 1, true));
        const mp = mesa.attributes.position, colors = [], tint = new T.Color();
        for (let i = 0; i < mp.count; i++) {
          const k = strata.length - 1 - Math.floor(i / 29), a = (i % 29) / 28 * Math.PI * 2;
          const flute = .1 * Math.sin(a * 7) + .09 * Math.sin(a * 11 + .4) + .12 * Math.sin(a * 3);
          const radius = widths[k] * (1 + flute + .045 * Math.sin(a * 9 + k * 3));
          mp.setXYZ(i, mp.getX(i) * radius, strata[k] * (1 + .025 * Math.sin(5 * a)) - .5, mp.getZ(i) * radius);
          tint.set(beds[k]).multiplyScalar(.82 + flute).toArray(colors, i * 3);
        }
        mesa.setAttribute('color', new T.Float32BufferAttribute(colors, 3)); mesa.computeVertexNormals();
        const cliffs = [], debris = [], spans = [], steel = [], paint = [];
        const outcrop = (x, z, w, h) => {
          const floor = -fall(Math.hypot(x, z)) - 10;
          cliffs.push({ p: [x, floor + (h + 10) * .5, z], s: [w,h + 10,w * (.38 + rng() * .45)], r: [0,rng() * 6,0] });
        };
        for (let i = 0; i < 40; i++) {
          const a = i * 2.39996, r = 139 + rng() * 122, x = Math.cos(a) * r, z = Math.sin(a) * r;
          if (x < 0 && Math.abs(z - x * .54) < 61) continue; // gap for the setting sun
          outcrop(x, z, 16 + rng() * 39, 17 + rng() * 40);
        }
        for (const row of [[-52,-129,25,27],[-28,-118,8,18],[-84,-125,13,21],[-130,-108,19,20],[-118,-4,10,18],[-126,12,22,28],[-178,-42,8,14]]) outcrop(...row);
        instances(mesa, standard(0xffffff, { vertexColors: true, flatShading: true, roughness: 1 }), cliffs);
        // Viaduct running across the right-hand vanishing point; broken cantilevers,
        // surviving guard rails, split hammerheads and dropped road segments.
        for (let i = 0; i < 12; i++) {
          const x = -84 + 13 * i, z = -63 - .16 * x, y = 10.8 + .028 * x;
          if (i === 4 || i === 5 || i === 9) continue;
          const pitch = i === 3 ? -.19 : i === 6 ? .12 : .028;
          spans.push({ p:[x,y,z], s:[13.1,.87,6.2], r:[0,.159,pitch] }, { p:[x,y-1.03,z], s:[3.6,1.24,5.6],r:[0,.159,0] });
          for (const side of [-1,1]) {
            spans.push({ p:[x,y*.5-3,z+side*1.7], s:[1.15,y+4,1.22],r:[side*.055,.159,0] });
            steel.push({ p:[x,y+.97,z+side*2.9], s:[13,.105,.11],r:[0,.159,pitch] });
            for (let j=-5;j<=5;j+=2.5) steel.push({ p:[x+j,y+.67+j*pitch,z+side*2.9-j*.16],s:[.09,.77,.09] });
          }
          paint.push({ p:[x,y-1.17,z+2.83],s:[3.36,.36,.08],r:[0,.159,0] });
        }
        spans.push({p:[-31,3,-56],s:[12,1,6],r:[.3,.2,-.61]},{p:[-16,2.6,-59],s:[10,1,6],r:[.19,.33,.56]});
        for (let i=0;i<9;i++) {
          const x=-61-rng()*23, z=-38+rng()*52, h=3+rng()*9;
          spans.push({p:[x,h*.5-2,z],s:[2,h+4,1.2],r:[.14,0,-.09]},{p:[x+1,h*.7,z],s:[6,.5,3],r:[0,.22,-.09]});
          for (let j=0;j<4;j++) steel.push({p:[x+j*.32,h,z],s:[.07,1+rng()*2,.07],r:[rng()*.5,0,.2]});
        }
        instances(box,standard(0x875c45),spans); instances(box,standard(0x432f30),steel); instances(box,standard(0xfca13e),paint);
        const shard = geometry(new T.IcosahedronGeometry(1,0));
        for (let i=0;i<66;i++) {
          const a=rng()*6.283, r=15+rng()*106, x=Math.cos(a)*r,z=Math.sin(a)*r;
          if (Math.abs(z)<10 && Math.abs(x)<25) continue;
          for(let j=0;j<8;j++) {
            const u=x+rng()*6,v=z+rng()*4, w=(.08+rng()**3*Math.min(2.1,r*.024))/(1+j*.45);
            debris.push({p:[u,height(u,v)+w*.12,v],s:[w*1.48,w*.75,w],r:[rng(),rng()*6,rng()],c:j%3?0x74382c:0xc57743});
          }
        }
        instances(shard,standard(0xffffff,{flatShading:true}),debris,true);
        // Soft billboards in two scale bands. Origins sit just outside the tread shoes.
        const puffs=[];
        for(let i=0;i<175;i++) {
          const side=i%2?1:-1, station=i%16;
          puffs.push({p:[-17.5+station*2.22+rng(),rng(),side*((station%3===0?4.72:4.44)+.69)],s:[1.6+rng()*2.1,.68+rng()*.8,1]});
        }
        for(let i=0;i<58;i++) {
          const a=rng()*6.283,r=43+rng()*85,x=Math.cos(a)*r,z=Math.sin(a)*r;
          puffs.push({p:[x,height(x,z)+1+rng()*2,z],s:[21+rng()*27,4+rng()*8,1]});
        }
        const dust=shader(`uniform float tick;varying vec2 v;varying float alpha,seed;
          void main(){vec3 p=instanceMatrix[3].xyz;vec2 size=vec2(instanceMatrix[0].x,instanceMatrix[1].y);
            seed=fract(p.x*.318+p.y*.92);float local=1.-step(9.,size.x);float age=fract(seed+tick*mix(.061,.31,local));
            p.x-=age*mix(17.,4.,local); p.z+=sign(p.z)*age*(.35+seed);
            p.y=mix(p.y,.09+age*(.22+p.y*.46),local);
            vec4 mv=modelViewMatrix*vec4(p,1.);mv.xy+=position.xy*size*(.65+.67*age);
            alpha=sin(age*3.14159)*mix(.32,.37,local)*smoothstep(3.,14.,-mv.z);v=uv-.5;
            gl_Position=projectionMatrix*mv;}`,
          `uniform sampler2D weather;uniform float tick;varying vec2 v;varying float alpha,seed;
          void main(){float n=texture2D(weather,v*.59+vec2(seed+tick*.026,seed)).r;
            float a=alpha*(1.-smoothstep(.05,.5,length(v)))*smoothstep(.17,.71,n);
            gl_FragColor=vec4(mix(vec3(.42,.124,.04),vec3(.92,.48,.17),n),a);${shaderOutput}}`,
          { transparent:true, depthWrite:false });
        instances(geometry(new T.PlaneGeometry()),dust,puffs).frustumCulled=false;
      }
      if (name !== 'orbit') sky();
      if (name === 'desert') desert();

      if (name === 'ocean') {
        const waterGeo = groundGrid(172, 940, 48);
        const waterMat = shader(`uniform float tick;varying vec3 oceanP;varying vec2 slope;varying float wave;
          void main(){vec3 p=position;float rough=smoothstep(16.,54.,length(p.xz));
            float a=p.x*.23+p.z*.15+tick*.96,b=p.x*.17-p.z*.42+tick*1.43;
            float c=p.x*.093+p.z*.051+tick*.79;
            wave=.19*sin(a)+.081*sin(b)+.32*sin(c);
            slope=vec2(.044,.029)*cos(a)+vec2(.014,-.034)*cos(b)+vec2(.03,.016)*cos(c);
            p.y=.48+wave*(.14+.86*rough);oceanP=p;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
          `uniform sampler2D weather;uniform float tick;varying vec3 oceanP;varying vec2 slope;varying float wave;
          void main(){
            vec2 p=oceanP.xz; vec3 viewDir=normalize(cameraPosition-oceanP);
            float d=distance(cameraPosition,oceanP);
            vec4 chop=texture2D(weather,p*vec2(.029,.054)+vec2(.012,-.018)*tick);
            vec4 small=texture2D(weather,p.yx*vec2(.093,.061)+vec2(.037,.021)*tick+chop.r*.11);
            vec2 ripple=(chop.ba-.5)*.46+(small.ab-.5)*.33;
            vec3 n=normalize(vec3(-slope.x+ripple.x,1.,-slope.y+ripple.y));
            vec3 refl=reflect(-viewDir,n); float fresnel=pow(1.-max(0.,dot(n,viewDir)),3.6);
            float shoal=texture2D(weather,p*.005+chop.r*.07).r;
            vec3 c=mix(vec3(.003,.043,.102),vec3(.009,.28,.25),smoothstep(.13,.82,shoal+.17*wave));
            c=mix(c,mix(vec3(.063,.19,.33),vec3(.44,.69,.74),exp(-5.*abs(refl.y))),fresnel*.83);
            float flare=max(0.,dot(refl,normalize(vec3(-.49,.32,-.83))));
            c+=vec3(1.,.86,.57)*(.19*pow(flare,42.)+2.1*pow(flare,540.));
            c*=.43+.57*smoothstep(0.,4.,length(max(abs(p)-vec2(17.,7.),vec2(0.))));
            // Curling bow waves follow the outer pontoons. The two streams split
            // at the stern and diffuse into a wider, churned turquoise trail.
            float stern=max(0.,-p.x-14.5), aft=smoothstep(0.,8.,stern)*(1.-smoothstep(29.,89.,stern));
            vec2 stream=vec2(p.x+tick*2.6,abs(p.y)-.18*stern);
            float turbulence=texture2D(weather,stream*vec2(.055,.11)+chop.r*.22).r;
            float offset=(turbulence-.5)*(1.65+.085*stern)+.19*sin(2.2*p.x+2.7*tick);
            float beam=8.73+.23*stern-max(0.,p.x-13.)*.72;
            float line=abs(abs(p.y)-beam+offset)/(.76+.061*stern);
            float crest=exp(-line*line)*(1.-smoothstep(14.,19.,p.x))*(1.-smoothstep(28.,68.,stern));
            float boil=exp(-abs(p.y)/max(1.,6.+.16*stern))*aft;
            float foam=clamp(crest*(.64+turbulence)+boil*(1.28+chop.r),0.,1.);
            c+=vec3(.055,.22,.17)*boil;
            c=mix(c,vec3(.81,.99,1.05),foam*smoothstep(.25,.67,.49*turbulence+.28*small.r+.23*chop.r+foam*.12));
            c+=vec3(.5,.74,.8)*smoothstep(.48,.57,wave)*smoothstep(.53,.8,small.r);
            c=mix(c,vec3(.28,.51,.60),1.-exp(-.000009*d*d));
            gl_FragColor=vec4(c,1.);${shaderOutput}}`);
        mesh(waterGeo,waterMat);
        const cliff = standard(0x5d716b, { roughness: 1 }), sand = standard(0xb5b28d), vegetation = standard(0x4b6956), islandRows = [], coastRows = [], greenRows = [];
        for (let i = 0; i < 23; i++) {
          const x = -219 + i * 15, z = -138 - rng() * 44, s = 10 + rng() * 18, h = 4 + rng() ** 2 * 21;
          if (i > 6 && i < 11) continue;
          coastRows.push({ p: [x, -2.5, z], s: [s * 1.5, 4.1, s * 1.3], r: [0, rng() * 6, 0] });
          islandRows.push({ p: [x, h * .18, z - 4], s: [s, h, s * .8], r: [0, rng() * 6, .1] });
          greenRows.push({ p: [x, h * .47, z - 4], s: [s * .84, h * .58, s * .73], r: [0, rng() * 6, .1] });
        }
        instances(rock, sand, coastRows); instances(rock, cliff, islandRows, true); instances(rock, vegetation, greenRows);
        const buoyG = geometry(new T.CylinderGeometry(.4, .8, .6, 10)), postG = geometry(new T.CylinderGeometry(.075, .075, 2.2, 6));
        const buoyRows = [], mastRows = [], red = [], green = [], moorings = [], white = [];
        for (let i = 0; i < 14; i++) {
          const x = -98 + i * 16, side = i % 2 ? 1 : -1, z = side * (24 + Math.max(0, x) * .13);
          buoyRows.push({ p: [x, .65, z], s: [1, 1, 1] }); mastRows.push({ p: [x, 1.6, z] });
          (side > 0 ? red : green).push({ p: [x, 2.7, z], s: [.2, .32, .2] }); white.push({ p: [x, 2, z], s: [.26, .13, .26] });
        }
        const buoy = instances(buoyG, standard(0xe1b558), buoyRows, true), masts = instances(postG, standard(0x405257, { metalness: .6 }), mastRows);
        const r = instances(box, basic(0xff775d), red), g = instances(box, basic(0x69f4c8), green), bands = instances(box, basic(0xe5e7d3), white);
        updaters.push(t => { const y = Math.sin(t * .9) * .065; buoy.position.y = y; masts.position.y = y; r.position.y = y; g.position.y = y; bands.position.y = y; });
        // Distant breakwater and a lit navigation beacon anchor the horizon.
        for (let i = 0; i < 18; i++) moorings.push({ p: [-123 + i * 4, .65, -42], s: [3.8, 1.5, 4.5], r: [0, (rng() - .5) * .15, 0] });
        instances(box, standard(0x6d827e), moorings, true);
        mesh(geometry(new T.CylinderGeometry(.8, 1.1, 9, 10)), standard(0xe4dfbf), [-105, 5, -42]);
        mesh(geometry(new T.CylinderGeometry(1.2, 1.2, .6, 10)), basic(0xffc06b), [-105, 9.4, -42]);
      }

      if (name === 'settlement') {
        terrain(520, 80, (x, z) => -.15 + clamp((Math.hypot(x, z) - 70) / 100, 0, 1) * (Math.sin(x * .045) * Math.sin(z * .033) * 3.5 + 2), 0x24304a, 0x0c1727);
        const paving = standard(0x374960, { roughness: .94 }), dark = standard(0x122135), whiteMat = standard(0x7d94a1, { metalness: .25, roughness: .65 }), trim = standard(0x546f70, { metalness: .6 }), accent = basic(0x449fae), amber = basic(0xff9734), emissive = basic(0x56ddff);
        mesh(geometry(new T.CylinderGeometry(49, 49, .16, 96)), paving, [0, -.09, 0]);
        surface(paving, `
          vec2 pad=terrainP.xz;
          vec2 seam=abs(fract(pad/3.)-.5);
          diffuseColor.rgb*=.71+.36*texture2D(weather,pad*.095).r-.29*smoothstep(.47,.5,max(seam.x,seam.y));
          float aisle=abs(abs(pad.y)-14.8);
          float lightPool=exp(-1.24*aisle)*exp(-.87*abs(mod(pad.x+2.,4.)-2.));
          diffuseColor.rgb+=mix(vec3(.0,.73,.99),vec3(1.,.24,.027),step(0.,pad.x))*lightPool;
          diffuseColor.rgb*=.52+.48*smoothstep(5.,11.,abs(pad.y)+max(0.,abs(pad.x)-15.));`);
        ring(46, 5, dark); ring(48.5, .12, accent); ring(40.4, .16, amber);
        // All buildings start outside |x|<25, |z|<16; the ship's full deployment stays clear.
        const pads = [], buildings = [], beams = [], stripes = [], lights = [], panels = [], foliage = [], cargo = [];
        for (let i = 0; i < 64; i++) {
          const a = i / 64 * Math.PI * 2, x = Math.cos(a) * 43.5, z = Math.sin(a) * 43.5;
          stripes.push({ p: [x, .025, z], s: [.13, .015, 1.1], r: [0, -a, 0] });
          if (i % 4 === 0) lights.push({ p: [Math.cos(a) * 47.5, .22, Math.sin(a) * 47.5], s: [.18, .36, .18] });
        }
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2, x = Math.cos(a) * 35, z = Math.sin(a) * 35;
          pads.push({ p: [x, .018, z], s: [11, .05, 3.4], r: [0, -a, 0] });
        }
        // Docking couplers stop well outside the six expanding petals.
        for (const z of [-18.5, 18.5]) {
          pads.push({ p: [-6, .2, z], s: [15, .45, 3] });
          buildings.push({ p: [-12, 1.3, z], s: [2.7, 2.1, 2.6] });
          beams.push({ p: [-6, 1.1, z], s: [11, .22, .2] }, { p: [-6, 1.1, z + (z > 0 ? 1 : -1)], s: [11, .22, .2] });
          lights.push({ p: [-.6, 1.1, z], s: [.2, .22, .22] });
        }
        // Modular command/supply block on the aft quarter, with roof solar arrays.
        for (let i = 0; i < 6; i++) {
          const x = -37 + (i % 2) * 8, z = -11 + Math.floor(i / 2) * 10;
          buildings.push({ p: [x, 1.8, z], s: [6.7, 3.5, 7.6] });
          beams.push({ p: [x, 3.65, z], s: [7, .22, 7.9] });
          panels.push({ p: [x, 3.95, z], s: [5.8, .12, 5.9], r: [0, 0, .11] });
          for (let j = 0; j < 3; j++) lights.push({ p: [x + 3.37, 2.05, z - 2.4 + j * 2.3], s: [.04, .7, 1.5] });
        }
        for (let i = 0; i < 16; i++) {
          const x = -22 + i % 4 * 4.5, z = 29 + Math.floor(i / 4) * 3.4;
          cargo.push({ p: [x, .85, z], s: [3.8, 1.7, 2.7], c: i % 3 ? 0x889e91 : 0xc6a46a });
          for (let k = 0; k < 3; k++) beams.push({ p: [x - 1.3 + k * 1.3, .87, z + 1.37], s: [.055, 1.55, .04] });
        }
        // Greenhouse barrels: opaque green interiors and tinted roofs avoid layers of glass.
        const dome = geometry(new T.CylinderGeometry(3, 3, 12, 20, 1, true, 0, Math.PI)); dome.rotateZ(Math.PI / 2);
        const greenhouseMat = standard(0x357883, { emissive:0x0a454a, metalness: .25, roughness: .3, side: T.DoubleSide });
        const archRows = [];
        const arch = geometry(new T.TorusGeometry(3.04, .065, 4, 16, Math.PI));
        for (const x of [-12, 4, 20]) {
          mesh(dome, greenhouseMat, [x, .35, -32]);
          pads.push({ p: [x, .2, -32], s: [13, .4, 6.8] });
          for (let j = 0; j < 6; j++) archRows.push({ p: [x - 5.5 + j * 2.2, .35, -32], r: [0, Math.PI / 2, 0] });
          for (let j = 0; j < 12; j++) foliage.push({ p: [x - 5 + j % 6 * 2, .55, -33.4 + Math.floor(j / 6) * 2.8], s: [1.3, .65, .9] });
        }
        instances(arch, whiteMat, archRows); instances(box, paving, pads); instances(box, whiteMat, buildings, true); instances(box, trim, beams, true); instances(box, accent, stripes); instances(box, emissive, lights); instances(box, standard(0x244d67, { metalness: .65, roughness: .32 }), panels); instances(box, standard(0xffffff), cargo, true); instances(rock, standard(0x527b49), foliage);
        // Forward landing apron, offset from the bow and raised only two centimetres.
        const padX = 34, padZ = 10;
        ring(8, 7.95, dark, padX, padZ, .018); ring(7, .22, amber, padX, padZ, .035);
        const landingMarks = [{ p: [padX - 1.7, .045, padZ], s: [.35, .02, 4.5] }, { p: [padX + 1.7, .045, padZ], s: [.35, .02, 4.5] }, { p: [padX, .045, padZ], s: [3.4, .02, .35] }];
        instances(box, accent, landingMarks);
        const tanks = [];
        for (let i = 0; i < 5; i++) tanks.push({ p: [19 + i * 4.2, 2, 30], s: [1.5, 4, 1.5] });
        instances(geometry(new T.CylinderGeometry(1, 1, 1, 14)), whiteMat, tanks, true);
        const mastRows = [], headRows = [];
        for (const p of [[-42, -23], [36, -25], [11, 45], [-33, 31]]) {
          mastRows.push({ p: [p[0], 4.5, p[1]], s: [.15, 9, .15] }); headRows.push({ p: [p[0], 9, p[1]], s: [1.6, .16, .5] });
        }
        const skyline=[], windows=[], lamps=[], cones=[];
        for(let i=0;i<124;i++) {
          const a=i*2.4, r=69+rng()*108, x=r*Math.cos(a), z=r*Math.sin(a);
          const h=6+rng()**2*(r*.28), w=3+rng()*7;
          skyline.push({p:[x,h*.5-2,z],s:[w,h+4,w],c:i%2?0x253754:0x162037},
                       {p:[x,h,z],s:[w*.68,1+rng()*3,w*.66],c:0x203459});
          for(let j=0;j<h-2;j+=1.85) {
            if(rng()<.22)continue;
            const c=rng()<.35?0xff822c:0x50cde7;
            windows.push({p:[x,h-1-j,z+w*.5],s:[w*(.3+rng()*.68),.29,.11],c},
                         {p:[x+w*.5,h-1-j,z],s:[.1,.24,w*.7],c});
          }
          if(i%4===0)lamps.push({p:[x,h+2.1,z],s:[.38,.48,.38],c:0xff5932});
        }
        for(const side of [-1,1])for(let x=-32;x<=32;x+=4){
          lamps.push({p:[x,.075,side*14.8],s:[1.29,.09,.19],c:x<0?0x3bedff:0xff8028});
          lamps.push({p:[x,.07,side*16],s:[.12,.08,.78],c:0x419db9});
        }
        for(const [x,z] of [[-29,-22],[-39,-9],[-26,21],[-7,-39],[23,-32],[38,-14]]){
          cones.push({p:[x,9,z],s:[2.8,18,2.8]});
          lamps.push({p:[x,.21,z],s:[.73,.41,.73],c:0x83ecff});
        }
        instances(box,standard(0xffffff),skyline);instances(box,basic(0xffffff),windows);
        instances(box,basic(0xffffff,{fog:false}),lamps);
        const beamMat=shader(`varying float v;uniform float tick;
          void main(){v=uv.y;vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
            p.x+=v*4.*sin(tick*.23+p.z);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
          `varying float v;void main(){gl_FragColor=vec4(.084,.56,.99,.27*(1.-v)*(1.-v));${shaderOutput}}`,
          {transparent:true,blending:T.AdditiveBlending,depthWrite:false});
        instances(geometry(new T.CylinderGeometry(1,.07,1,16,1,true)),beamMat,cones);
        instances(box, trim, mastRows, true); instances(box, emissive, headRows);
      }

      if (name === 'orbit') {
        // Ray/sphere intersection fixes the planet at astronomical distance, even
        // on a moving close-up camera. The sloping limb crosses the default view.
        const globe = `const vec3 pole=vec3(-.414,-.904,-.104);const float limb=.625;`;
        skyBox(`uniform sampler2D weather;uniform float tick;varying vec3 ray;${globe}
          void main(){
            vec3 d=normalize(ray);float axis=dot(d,pole);float inset=axis-limb;
            vec3 c=vec3(.001,.002,.008);
            float dawn=smoothstep(-.8,.8,dot(d,vec3(-.76,.25,.54)));
            if(inset<0.){
              vec2 u=vec2(d.x+.37*d.z,d.y-.41*d.z)*1.47;
              float neb=texture2D(weather,u).r;
              float filaments=texture2D(weather,u*4.7+vec2(.38,.23)*neb).r;
              float strand=abs(d.y-.39*d.x-.112+(neb-.5)*.18);
              float lane=exp(-9.*strand)*smoothstep(.23,.69,neb*.57+filaments*.43);
              c+=mix(vec3(.012,.065,.18),vec3(.129,.032,.16),filaments)*lane;
              c+=vec3(.05,.13,.28)*exp(-39.*strand)*lane;
              c+=vec3(.024,.082,.214)*(.29+dawn)*exp(36.*inset);
            }else{
              float z=sqrt(max(0.,axis*axis-limb*limb));
              vec3 n=normalize(d*(axis-z)-pole);
              float light=dot(n,normalize(vec3(-.69,.70,-.17)));
              float terminator=smoothstep(-.15,.18,light);
              vec2 u=vec2(n.x-.3*n.y,n.z+.24*n.y)+vec2(tick*.00046,0.);
              vec4 pattern=texture2D(weather,u*1.53);
              vec2 flow=u+vec2(pattern.r-.5,texture2D(weather,u.yx*2.07).r-.5)*.092;
              float terrain=texture2D(weather,flow*2.6+pattern.r*.21).r;
              float land=smoothstep(.48,.54,pattern.r*.56+terrain*.44);
              vec2 bands=flow*vec2(2.28,4.2)+vec2(.00069*tick,0.);
              float low=texture2D(weather,bands).r;
              float high=texture2D(weather,bands*3.58+low*.34).r;
              float cirrus=texture2D(weather,bands*12.+high*.27).r;
              float clouds=smoothstep(.385,.678,low*.52+high*.32+cirrus*.16);
              vec3 water=mix(vec3(.003,.026,.091),vec3(.018,.156,.245),terrain);
              c=mix(water,vec3(.118,.167,.145)*(.58+terrain),land);
              c*=1.-.37*smoothstep(.47,.65,texture2D(weather,bands+.015).r);
              c=mix(c,vec3(.52,.71,.88)*(.43+.64*high+.22*cirrus),clouds*.89);
              c*=.045+terminator*(.12+.72*max(light,0.));
              c+=vec3(1.,.49,.125)*land*(1.-terminator)*smoothstep(.62,.8,cirrus)*.28;
              c+=vec3(.032,.139,.37)*exp(-inset*10.)*(.34+dawn);
            }
            c+=vec3(.155,.53,1.15)*(.35+dawn)*exp(-abs(inset)*188.);
            c+=vec3(.77,1.06,1.3)*(.25+dawn)*exp(-abs(inset)*821.);
            gl_FragColor=vec4(c,1.);${shaderOutput}}`);
        const stars=[], starColors=[], sizes=[], lines=[], color=new T.Color();
        function star(direction, size, hue) {
          if(direction.dot(axis)>.621) return;
          stars.push(...direction.toArray()); sizes.push(size); color.set(hue).toArray(starColors,starColors.length);
        }
        const axis=new T.Vector3(-.414,-.904,-.104);
        for (let i=0;i<10600;i++) {
          const y=rng()*2-1, a=rng()*Math.PI*2, r=Math.sqrt(1-y*y);
          star(new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r),.84+Math.pow(rng(),8)*3.1,i%7===0?0x94c3ff:i%11===0?0xffbb8a:0xd8e9ff);
        }
        for(const path of [ [[.54,-.049],[.60,-.083],[.69,-.069],[.75,-.125],[.81,-.126],[.83,-.061],[.69,-.069]],
                           [[.94,-.18],[1.03,-.147],[1.06,-.065],[1.14,-.123],[1.18,-.077]],
                           [[2.8,.18],[2.91,.22],[3.06,.12],[3.13,.17],[3.20,.05]] ]) {
          let prev=null;
          for(const [a,y] of path){
            const dir=new T.Vector3(-Math.cos(a),y,-Math.sin(a)).normalize();
            star(dir,5.7,0xa2d7ff);
            if(prev && prev.dot(axis)<.61 && dir.dot(axis)<.61) lines.push(...prev.toArray(),...dir.toArray());
            prev=dir;
          }
        }
        const starGeo=geometry(new T.BufferGeometry());
        starGeo.setAttribute('position',new T.Float32BufferAttribute(stars,3));
        starGeo.setAttribute('color',new T.Float32BufferAttribute(starColors,3));
        starGeo.setAttribute('size',new T.Float32BufferAttribute(sizes,1));
        const starMat=shader(`attribute float size;varying vec3 hue;varying float intensity;uniform float tick;
            void main(){vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=clip.xyww;
              hue=color;gl_PointSize=max(1.4,size*1.75);intensity=(.42+.12*sin(tick*1.14+position.x*73.))*min(2.,size);}`,
          `varying vec3 hue;varying float intensity;
            void main(){float r=length(gl_PointCoord-.5);float a=exp(-57.*r*r)+.21*exp(-13.*r*r);
              gl_FragColor=vec4(hue*1.4,a*intensity);${shaderOutput}}`,
          { transparent:true,depthWrite:false,vertexColors:true,blending:T.AdditiveBlending });
        const lineGeo=geometry(new T.BufferGeometry());lineGeo.setAttribute('position',new T.Float32BufferAttribute(lines,3));
        const lineMat=shader(skyVertex,`void main(){gl_FragColor=vec4(.17,.48,.91,.15);${shaderOutput}}`,
          { transparent:true,depthWrite:false,blending:T.AdditiveBlending });
        for(const layer of [new T.Points(starGeo,starMat),new T.LineSegments(lineGeo,lineMat)]) {
          layer.frustumCulled=false;layer.renderOrder=-2;root.add(layer);
        }
        // Faceted moon and a sparse debris belt supply parallax without obscuring the vessel.
        const moonMat = standard(0x8f98a5, { roughness: 1, flatShading: true });
        mesh(geometry(new T.IcosahedronGeometry(1, 3)), moonMat, [170, 83, -285], [23, 23, 23]);
        const asteroids = [];
        for (let i = 0; i < 66; i++) {
          const a = rng() * Math.PI * 2, r = 95 + rng() * 180, s = .25 + rng() ** 3 * 3.6;
          asteroids.push({ p: [Math.cos(a) * r, -24 - rng() * 45, Math.sin(a) * r], s: [s, s * .66, s * 1.3], r: [rng() * 3, rng() * 6, rng() * 3] });
        }
        instances(rock, standard(0x687381, { flatShading: true, roughness: 1 }), asteroids);
      }
      root.updateMatrixWorld(true);
      const counts = { roots: 1, objects: 0, meshes: 0, instancedMeshes: 0, instances: 0, points: 0, drawCalls: 0, triangles: 0, geometries: geometries.size, materials: materials.size };
      root.traverse(o => {
        counts.objects++;
        if (o.isMesh || o.isPoints || o.isLine) {
          counts.drawCalls++; if (o.isMesh) counts.meshes++;
          const position = o.geometry.getAttribute('position');
          if (o.isPoints) counts.points += position.count;
          else if (o.isMesh) counts.triangles += (o.geometry.index ? o.geometry.index.count : position.count) / 3 * (o.isInstancedMesh ? o.count : 1);
          if (o.isInstancedMesh) { counts.instancedMeshes++; counts.instances += o.count; }
        }
      });
      return { root, counts, updaters, dispose() { root.removeFromParent(); root.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); root.clear(); } };
    }

    function resolve(options) {
      if (mode !== 'auto') return mode;
      const state = options.state && typeof options.state === 'object' ? options.state.state : options.state;
      const states = { land: 'desert', sea: 'ocean', deploy: 'settlement', star: 'orbit' };
      if (states[state]) return states[state];
      if (options.star > .5) return 'orbit'; if (options.deploy > .5) return 'settlement'; if (options.sea > .5) return 'ocean'; return 'desert';
    }
    function activate(name) {
      if (activeMode === name) return false;
      // Construct before disposing, so a failed build cannot remove the last valid scene.
      const next = build(name);
      if (world) world.dispose();
      world = next; owner.add(next.root); activeMode = name; dirty = true; settling = true; changes++; return true;
    }
    function lights(instant, dt) {
      const p = PRESETS[activeMode], alpha = instant ? 1 : 1 - Math.exp(-Math.max(.001, dt) * 6);
      let error = 0;
      function color(target, value) { const dest = new T.Color(value); target.lerp(dest, alpha); error += Math.abs(target.r - dest.r) + Math.abs(target.g - dest.g) + Math.abs(target.b - dest.b); }
      function light(target, colorValue, intensity, position) {
        if (!target) return; color(target.color, colorValue); target.intensity += (intensity - target.intensity) * alpha; error += Math.abs(intensity - target.intensity);
        if (position) { const dest = new T.Vector3(...position); target.position.lerp(dest, alpha); error += target.position.distanceTo(dest) * .01; }
      }
      light(hemi, p.hemi, p.ambient); if (hemi && hemi.groundColor) color(hemi.groundColor, p.ground);
      light(sun, p.sun, p.power, p.sunPosition); light(fill, p.fill, p.fillPower, [22, 17, -26]); light(rim, p.rim, p.rimPower);
      color(background, p.sky); fog.color.set(p.fog); fog.density = p.density;
      scene.background = background; scene.fog = activeMode === 'orbit' ? null : fog;
      const desiredExposure = p.exposure * exposureFactor;
      renderer.toneMappingExposure += (desiredExposure - renderer.toneMappingExposure) * alpha; error += Math.abs(desiredExposure - renderer.toneMappingExposure); lastExposure = renderer.toneMappingExposure;
      settling = error > .001;
      for (const entry of originals) lastLightValues.set(entry.light, { color: entry.light.color.clone(), intensity: entry.light.intensity, position: entry.light.position.clone(), groundColor: entry.light.groundColor && entry.light.groundColor.clone() });
    }
    function setMode(value) {
      if (!MODES.includes(value)) throw new RangeError('Unknown Gaia environment: ' + value);
      if (disposed) return false;
      const changed = mode !== value; mode = value; const switched = activate(resolve(latest)); dirty = dirty || changed; return changed || switched;
    }
    function update(time, dt, options) {
      if (disposed) return false;
      latest = options || {}; const switched = activate(resolve(latest));
      dt = Number.isFinite(dt) ? clamp(dt, 0, .1) : 0;
      const instant = !!latest.instant, wasRunning = running; running = latest.running !== false && !instant;
      const multiplier = Number.isFinite(latest.exposure) ? clamp(latest.exposure, .1, 4) : Number.isFinite(config.exposure) ? clamp(config.exposure, .1, 4) : 1;
      if (multiplier !== exposureFactor) { exposureFactor = multiplier; dirty = true; settling = true; }
      const seeking = Number.isFinite(latest.seekTime);
      const changed = seeking || dirty || switched || settling || wasRunning !== running || (running && world.updaters.length > 0);
      if (seeking) clock = latest.seekTime;
      else if (running) clock += dt;
      if (changed) { world.updaters.forEach(fn => fn(clock, latest)); lights(seeking || instant || changes === 1 && dirty, dt); }
      dirty = false; return changed;
    }
    function getState() {
      const p = activeMode ? PRESETS[activeMode] : null;
      return { mode, activeMode, resolvedMode: activeMode, disposed, running, transitioning: settling, elapsed: clock, switches: changes, exposure: lastExposure, exposureMultiplier: exposureFactor, groundVisible: activeMode !== 'orbit' && !disposed, lightPreset: p ? { name: activeMode, sunColor: p.sun, sunIntensity: p.power, sunPosition: p.sunPosition.slice(), hemisphereIntensity: p.ambient, fillIntensity: p.fillPower, rimIntensity: p.rimPower, fogDensity: p.density, exposure: p.exposure } : null, counts: world ? Object.assign({}, world.counts) : { roots: 0, objects: 0, meshes: 0, instancedMeshes: 0, instances: 0, points: 0, drawCalls: 0, triangles: 0, geometries: 0, materials: 0 }, budget: 'Counts cover this environment only; drawCalls exclude shadow passes and renderer culling.' };
    }
    function dispose() {
      if (disposed) return;
      disposed = true; if (world) { world.dispose(); world = null; } owner.removeFromParent(); owner.clear(); rim.dispose(); tile.dispose();
      if (scene.background === background) scene.background = original.background;
      if (scene.fog === fog || activeMode === 'orbit' && scene.fog === null) scene.fog = original.fog;
      if (renderer.toneMappingExposure === lastExposure) renderer.toneMappingExposure = original.exposure;
      // Restore only known attributes that are still at our last written value.
      for (const entry of originals) {
        const last = lastLightValues.get(entry.light); if (!last) continue;
        if (entry.light.color.equals(last.color)) entry.light.color.copy(entry.color);
        if (entry.light.intensity === last.intensity) entry.light.intensity = entry.intensity;
        if (entry.light.position.equals(last.position)) entry.light.position.copy(entry.position);
        if (entry.groundColor && entry.light.groundColor.equals(last.groundColor)) entry.light.groundColor.copy(entry.groundColor);
      }
      lastLightValues.clear(); running = false; settling = false; dirty = false;
    }
    return { setMode, update, getState, dispose, needsUpdate: () => !disposed && (dirty || settling || !!(running && world && world.updaters.length)) };
  }
  window.GAIA_ENVIRONMENT = { create };
})();
