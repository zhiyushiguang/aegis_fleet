/* Existing GAIA_MODEL integration + always-available, operable SVG section. */
(function () {
  'use strict';
  var ns = 'http://www.w3.org/2000/svg';
  var panelOrder = ['damage', 'aux', 'cooling', 'core', 'habitat', 'biosphere', 'medbay', 'archive'];
  var names = ['损管总线', '应急辅机', '冷却水路', '双脊主堆', '居住城域', '生物圈', '医疗节点', '文明档案'];
  var codes = ['FAULT / BUS A', 'AUX / 44 MW', 'WATER / LOOP', 'CORE / GX-01', 'CITY / 12 MW', 'ECO / 14 MW', 'MED / 08 MW', 'VAULT / 06 MW'];
  var svg, onSelect = function () {}, selected = 'damage', renderer, scene, camera, root, T, mount;
  var yaw = -0.50, pitch = 0.38, drag = null, needsRender = true, currentState, has3D = false;
  var pointLights = [], strips = [], luminous = [], localMaterials = [];
  function createSVG() {
    var el = document.getElementById('sectionMap');
    var icons = [
      '<path d="M15 0v22m18-22v22M9 3l12 16m6-16l12 16M11 27h26"/>',
      '<path d="M5 8h40v24H5zM14 3v5m20-5v5M15 17h20m-15 8h10M2 13v14m46-14v14"/>',
      '<path d="M8 7h28v22H8zM36 12h8v12h-8M8 18H2m17-5a7 7 0 1 0 1 0m-1-9v8m0 14v7"/>',
      '<path d="M12 7c-10 4-10 20 0 24m26-24c10 4 10 20 0 24M15 3v32m8-32v32m8-32v32m-24-15h36"/>',
      '<path d="M3 31V13h11v18m4 0V3h13v28m4 0V10h11v21M0 34h49M7 18h3m-3 7h3m12-16h5m-5 7h5m-5 7h5m12-6h3m-3 7h3"/>',
      '<path d="M2 31h46M6 29a19 19 0 0 1 38 0M25 11v19M12 16c11 2 16 7 13 14m13-14c-9 2-14 7-13 14M25 30c-12-5-17-11-15-15"/>',
      '<path d="M7 4h35v29H7zM21 11h8v6h6v8h-6v5h-8v-5h-6v-8h6z"/>',
      '<path d="M8 3h34v31H8zM13 10h24m-24 8h24m-24 8h24M17 6v7m14 2v6m-13 2v7"/>'
    ];
    el.innerHTML = '<svg viewBox="0 0 720 310" role="group" aria-label="盖亚舰内可操作剖面，八个系统可通过触摸、点击或键盘选择"><path class="hull" d="M4 45L27 23H657L713 94v167l-48 32H27L4 273z"/><path class="hull-detail" d="M4 156h709M19 20v275m675-244v234M31 13h610m-603 291h601"/><path class="bus" d="M101 142v21h514v-21M270 142v21m170-21v21M101 163v15m169-15v15m170-15v15m175-15v15"/>' + panelOrder.map(function (id, i) {
      var x = 30 + (i % 4) * 169, y = i < 4 ? 32 : 181;
      return '<g id="map-' + id + '" class="node' + (i === 0 ? ' selected' : '') + '" data-panel="' + id + '" role="button" tabindex="0" aria-label="' + names[i] + '，选择操作面板" aria-pressed="' + (i === 0) + '"><rect class="selection" x="' + (x - 6) + '" y="' + (y - 6) + '" width="151" height="112" rx="1"/><rect class="zone-fill" x="' + x + '" y="' + y + '" width="139" height="100"/><g class="diagram" transform="translate(' + (x + 12) + ' ' + (y + 10) + ') scale(.65)">' + icons[i] + '</g><rect class="zone-light" x="' + (x + 119) + '" y="' + (y + 13) + '" width="7" height="3"/><text class="node-code" x="' + (x + 12) + '" y="' + (y + 52) + '">' + codes[i] + '</text><text class="node-text" x="' + (x + 12) + '" y="' + (y + 73) + '">' + names[i] + '</text><text class="node-value" data-map-value="' + id + '" x="' + (x + 12) + '" y="' + (y + 90) + '">待恢复</text></g>';
    }).join('') + '</svg>';
    svg = el.querySelector('svg');
    svg.addEventListener('click', function (e) { var g = e.target.closest('[data-panel]'); if (g) onSelect(g.dataset.panel); });
    svg.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { var g = e.target.closest('[data-panel]'); if (g) { e.preventDefault(); onSelect(g.dataset.panel); } }
    });
  }
  function init3D() {
    T = window.THREE; mount = document.getElementById('modelMount');
    if (!T || !window.GAIA_MODEL) return false;
    try {
      renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
      renderer.outputColorSpace = T.SRGBColorSpace;
      renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.16;
      renderer.setClearColor(0x071b15, 0);
      renderer.domElement.setAttribute('aria-hidden', 'true');
      renderer.domElement.setAttribute('tabindex', '-1');
      mount.appendChild(renderer.domElement);
      scene = new T.Scene();
      if (window.AEGIS_MATERIALS) scene.environment = AEGIS_MATERIALS.environment();
      camera = new T.PerspectiveCamera(37, 1, 0.1, 250);
      scene.add(new T.HemisphereLight(0xbdd4af, 0x13291d, 1.2));
      var key = new T.DirectionalLight(0xd0c3a0, 1.6); key.position.set(-10, 18, 12); scene.add(key);
      var rim = new T.DirectionalLight(0x8ecdb6, 0.8); rim.position.set(12, 10, -9); scene.add(rim);
      root = window.GAIA_MODEL.build();
      window.GAIA_MODEL.setCutaway(root, true);
      window.GAIA_MODEL.update(root, 0, 0, { running: false, instant: true });
      var materialMap = new Map();
      root.traverse(function (obj) {
        if (!obj.isMesh) return;
        var original = obj.material;
        if (!materialMap.has(original)) {
          var mat = original.clone();
          if (mat.emissive && mat.emissiveIntensity > 0.1) { luminous.push(mat); mat.emissiveIntensity = 0.025; }
          materialMap.set(original, mat); localMaterials.push(mat);
        }
        obj.material = materialMap.get(original);
      });
      scene.add(root);
      var positions = [[-13, 4, 2], [-7, 4, 1], [0, 4, 0], [6, 4, 0], [11, 5, 0], [-5, 6, -3], [7, 5, -5]];
      var stripGeometry = new T.BoxGeometry(3.8, 0.07, 0.12);
      positions.forEach(function (p, i) {
        var mat = new T.MeshBasicMaterial({ color: 0x244333 });
        var strip = new T.Mesh(stripGeometry, mat); strip.position.set(p[0], p[1] - 0.2, p[2] + 1.6); root.add(strip); strips.push(strip);
        var light = new T.PointLight(i === 0 ? 0xe7aa66 : 0xacebd0, 0, 9, 1.6); light.position.set(p[0], p[1] + 0.5, p[2]); root.add(light); pointLights.push(light);
      });
      strips[0].geometry.userData.blackstartOwned = true;
      renderer.domElement.addEventListener('webglcontextlost', function (e) { e.preventDefault(); has3D = false; document.getElementById('modelNote').textContent = '三维上下文中断 · 下方 SVG 剖面保持完整可操作'; setView(false); });
      renderer.domElement.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY }; });
      renderer.domElement.addEventListener('pointermove', function (e) {
        if (!drag) return;
        var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (e.pointerType === 'touch' && Math.abs(dy) > Math.abs(dx) * 1.2) { drag = null; return; }
        yaw += dx * 0.008; pitch = Math.max(0.12, Math.min(0.75, pitch + dy * 0.003));
        drag = { x: e.clientX, y: e.clientY }; needsRender = true;
      });
      window.addEventListener('pointerup', function () { drag = null; });
      window.addEventListener('pointercancel', function () { drag = null; });
      if (window.ResizeObserver) new ResizeObserver(resize).observe(mount);
      window.addEventListener('resize', resize);
      has3D = true; resize(); return true;
    } catch (e) {
      if (renderer) renderer.dispose();
      if (root) window.GAIA_MODEL.dispose(root);
      mount.replaceChildren(); return false;
    }
  }
  function resize() {
    if (!has3D) return;
    var r = mount.getBoundingClientRect();
    if (!r.width || !r.height) return;
    renderer.setSize(Math.round(r.width), Math.round(r.height), false);
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix(); needsRender = true;
  }
  function setView(show3D) {
    var show = !!show3D && has3D;
    document.getElementById('vesselStage').classList.toggle('is-schematic', !show);
    document.getElementById('schematicCaption').hidden = show;
    document.getElementById('view3D').setAttribute('aria-pressed', String(show));
    document.getElementById('viewSchematic').setAttribute('aria-pressed', String(!show));
    if (!has3D) document.getElementById('view3D').textContent = '3D 不可用';
    resize();
  }
  function update(s, panel) {
    currentState = s; selected = panel || selected;
    panelOrder.forEach(function (id) {
      var g = document.getElementById('map-' + id), on = false, fault = false, text;
      if (s.zones[id]) { on = s.zones[id].on; text = on ? '在线 · ' + Math.round(s.zones[id].health) + '%' : '断路器断开'; }
      if (id === 'damage') { fault = !!s.faults.length || s.leak > 0; on = !fault; text = s.faults.length ? '短路 · 待隔离' : s.leak > 0 ? '失压 · 待封堵' : '母线隔离正常'; }
      if (id === 'aux') { on = s.aux.status === 'online'; fault = s.aux.clogged; text = fault ? '进气堵塞 72%' : on ? (s.aux.mode === 'boost' ? '44 MW' : '26 MW') : s.aux.status === 'starting' ? '起动 ' + Math.round(s.aux.progress / 32 * 100) + '%' : '应急待机'; }
      if (id === 'cooling') { on = s.cooling.mode !== 'off'; fault = s.cooling.obstructed || s.faults.includes('coolant'); text = fault ? '水路故障' : on ? '灌注 ' + Math.round(s.cooling.prime) + '%' : '冷却泵停机'; }
      if (id === 'core') { on = s.reactor.status === 'online'; fault = s.reactor.status === 'scrammed'; text = on ? Math.round(s.reactor.output) + ' MW · 在线' : s.reactor.status === 'starting' ? '启动 ' + Math.round(s.reactor.progress / 132 * 100) + '%' : fault ? '保护停堆' : '主堆离线'; }
      g.classList.toggle('is-on', on); g.classList.toggle('is-fault', fault); g.classList.toggle('selected', id === selected);
      g.setAttribute('aria-pressed', String(id === selected)); g.setAttribute('aria-label', names[panelOrder.indexOf(id)] + '，' + text + '，选择操作面板');
      g.querySelector('[data-map-value]').textContent = text;
    });
    var lights = [s.aux.status === 'online', s.cooling.mode !== 'off', s.reactor.status === 'online', s.zones.habitat.on, s.zones.archive.on, s.zones.medbay.on, s.zones.biosphere.on];
    document.querySelectorAll('.stage-lights>span').forEach(function (el, i) { el.classList.toggle('on', lights[i]); });
    if (has3D) {
      var fraction = lights.filter(Boolean).length / lights.length;
      luminous.forEach(function (mat) { mat.emissiveIntensity = 0.025 + fraction * 0.42; });
      strips.forEach(function (strip, i) { strip.material.color.setHex(lights[i] ? 0xb2ebc9 : 0x244333); pointLights[i].intensity = lights[i] ? 1.6 : 0; });
      needsRender = true;
    }
  }
  function render() {
    if (!has3D || !needsRender || document.hidden || document.getElementById('vesselStage').classList.contains('is-schematic')) return;
    var r = mount.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var distance = Math.max(39, 27 / Math.max(0.7, camera.aspect) / 0.33);
    camera.position.set(Math.sin(yaw) * distance, 4 + distance * Math.sin(pitch), Math.cos(yaw) * distance);
    camera.lookAt(0, 3.5, 0); renderer.render(scene, camera); needsRender = false;
  }
  function dispose() {
    if (root) window.GAIA_MODEL.dispose(root);
    if (strips[0]) strips[0].geometry.dispose();
    strips.forEach(function (x) { x.material.dispose(); }); localMaterials.forEach(function (m) { m.dispose(); });
    if (renderer) renderer.dispose();
  }
  window.BlackstartScene = {
    init: function (select) { onSelect = select; createSVG(); if (!init3D()) { document.getElementById('modelNote').textContent = 'WebGL 不可用 · SVG 剖面完整可操作'; setView(false); } },
    update: update, render: render, setView: setView, resize: resize, dispose: dispose,
    has3D: function () { return has3D; }
  };
})();
