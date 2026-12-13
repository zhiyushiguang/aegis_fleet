/* Ark Walk — world rendering, input, accessible UI and native WebAudio. */
(function () {
  'use strict';
  const W = window.ARK_WORLD;
  if (!W) return;
  const $ = id => document.getElementById(id);
  const T = window.THREE;
  let state = W.fresh(), storageOK = true;
  try { state = W.sanitize(JSON.parse(localStorage.getItem(W.SAVE_KEY))); } catch (_) { storageOK = false; }
  const mediaMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = mediaMotion.matches, entered = false, textMode = false, renderer, scene, camera, lastFrame = 0, animationTime = 0, saveElapsed = 0;
  let sceneReady = false, nearest = null, readerStation = null, toastTimer = null, drag = null, movingLastFrame = false;
  const visited = new Set(state.visited || [state.room]), keys = new Set(), touchMoves = new Set(), stations3D = [], movingPlants = [], steam = [], irrigationDrops = [], reactorRings = [], flowLights = [], escorts = [], groundMarks = [];
  const lights = [], lightMaterials = [], ownMaterials = [], ownGeometry = [], dynamicBatches = [];
  let worldAmbient, sun, terrainMaterial, reactorLight, footstepTimer = 0;
  let touchSprint = false, sprintActive = false, movementSpeed = 0;
  const pos = { x: state.position.x, z: state.position.z, yaw: state.position.yaw, pitch: state.position.pitch };
  const dialogs = Array.from(document.querySelectorAll('dialog'));
  const anyDialog = () => dialogs.some(d => d.open);
  const stationById = id => W.STATIONS.find(s => s.id === id);
  const roomById = id => W.ROOMS.find(r => r.id === id);
  const isCollected = id => state.records.includes(id) || state.actions.includes(id) || (id === 'finish' && !!state.completedAt);

  function toast(message) {
    $('toast').textContent = message; $('toast').classList.add('visible');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('visible'), 3900);
  }
  function save() {
    state.position = { ...pos }; state.room = W.roomAt(pos.x).id; state.visited = [...visited]; state.complete = !!state.completedAt;
    try { localStorage.setItem(W.SAVE_KEY, JSON.stringify(state)); storageOK = true; } catch (_) { storageOK = false; }
    $('storage-status').textContent = storageOK ? '已自动保存在本机浏览器。环境声需每次点击开启，进度可在设置中重置。' : '浏览器未允许本地存储，本次进度暂存在此页面，关闭后无法恢复。';
  }
  function syncSprint() {
    const requested = touchSprint || keys.has('ShiftLeft') || keys.has('ShiftRight');
    $('sprint-button').setAttribute('aria-pressed', String(touchSprint));
    $('sprint-button').setAttribute('aria-label', touchSprint ? '取消疾跑，恢复步行' : '切换疾跑，当前步行');
    $('sprint-button').textContent = touchSprint ? '⇧ 疾跑已开' : '⇧ 切换疾跑';
    const label = sprintActive ? '疾跑 · 4.16 m/s' : requested ? '疾跑就绪 · 1.85×' : '步行 · 2.25 m/s';
    if ($('locomotion-status').textContent !== label) $('locomotion-status').textContent = label;
    $('locomotion-status').classList.toggle('sprinting', sprintActive);
  }
  function stopInput() {
    keys.clear(); touchMoves.clear(); touchSprint = false; sprintActive = false; movementSpeed = 0; footstepTimer = 0; movingLastFrame = false; drag = null;
    document.querySelectorAll('[data-move]').forEach(b => b.classList.remove('active'));
    $('ark-canvas').classList.remove('dragging'); syncSprint();
  }
  function openDialog(id) {
    stopInput();
    if (document.pointerLockElement) document.exitPointerLock();
    dialogs.forEach(d => { if (d.open && d.id !== id) d.close(); });
    const d = $(id); if (!d.open) d.showModal();
    if (id === 'journal-dialog') updateJournal();
    if (id === 'settings-dialog') syncSettings();
    audio.update(0, false); window.AEGIS_MUSIC?.setHostPaused(true);
  }
  function closeDialogs() { dialogs.forEach(d => { if (d.open) d.close(); }); window.AEGIS_MUSIC?.setHostPaused(!entered || document.hidden); if (entered && !textMode) $('ark-canvas').focus({ preventScroll: true }); }
  function updateHUD() {
    const room = W.roomAt(pos.x); state.room = room.id; visited.add(room.id);
    $('room-code').textContent = room.code; $('room-name').textContent = room.name; $('room-description').textContent = room.description;
    $('task-label').textContent = state.completedAt ? '今日手记 · 已编订' : '今日参观 · ' + W.progress(state) + ' / 7';
    $('task-progress').style.width = (W.progress(state) / 7 * 100) + '%';
    $('journal-count').textContent = state.records.length + '/4';
    document.querySelectorAll('[data-travel]').forEach(b => b.setAttribute('aria-current', String(b.dataset.travel === room.id)));
    const mx = 8 + (pos.x + 8) / 70 * 283, my = 36 + pos.z / 6 * 28;
    $('map-dot').setAttribute('cx', mx.toFixed(2)); $('map-dot').setAttribute('cy', my.toFixed(2));
    $('map-direction').setAttribute('transform', 'translate(' + mx.toFixed(2) + ' ' + my.toFixed(2) + ') rotate(' + (-pos.yaw * 180 / Math.PI).toFixed(1) + ')');
    $('fov-value').textContent = '视角 ' + state.fov + '°';
    $('lighting-button').textContent = state.night ? '☾ 夜间' : '☼ 日间'; $('lighting-button').setAttribute('aria-pressed', String(state.night));
    stations3D.forEach(o => { o.marker.material.color.setHex(isCollected(o.id) ? 0x8bb7a6 : 0xe8ba7a); });
    updateNearest();
  }
  function updateNearest() {
    let distance = Infinity; nearest = null;
    W.STATIONS.forEach(s => {
      if (s.room !== W.roomAt(pos.x).id) return;
      const d = Math.hypot(pos.x - s.position[0], pos.z - s.position[1]);
      if (d < distance) { distance = d; nearest = s; }
    });
    const available = nearest && distance <= 2.45;
    $('interact-button').disabled = !available;
    $('crosshair').classList.toggle('active', !!available);
    $('interaction-kicker').textContent = available ? (isCollected(nearest.id) ? '已记下 · 可以再次阅读' : nearest.label || '航行日常 / 待收集') : '沿着暖铜灯带，走进今天的日常';
    $('interaction-title').textContent = available ? nearest.title : '靠近发光的记录台';
    $('interaction-distance').textContent = nearest ? (available ? '点击 / E 交互' : nearest.title + ' · ' + distance.toFixed(1) + ' m') : '四间舱室 · 四份记录 · 一段共同航行';
  }
  function travel(id) {
    const room = roomById(id); if (!room) return false;
    stopInput(); pos.x = room.spawn[0]; pos.z = room.spawn[1]; pos.yaw = room.yaw; pos.pitch = 0;
    visited.add(id); updateCamera(); updateHUD(); save();
    if (textMode) $('text-' + id).scrollIntoView({ behavior: 'auto', block: 'start' });
    toast('已抵达 ' + room.name + ' · 中央通道'); return true;
  }
  function setFov(value) {
    if (!Number.isFinite(value)) return false;
    state.fov = WClamp(value, 50, 90); updateCamera(); syncSettings(); updateHUD(); save(); return state.fov;
  }
  function zoomFov(step) { return setFov(state.fov + step); }
  function resetView() { pos.yaw = W.roomAt(pos.x).yaw; pos.pitch = 0; setFov(70); toast('视线已朝向本舱通道，FOV 70°'); }
  function syncSettings() {
    $('fov-range').value = state.fov; $('fov-output').textContent = state.fov + '°';
    $('volume-range').value = Math.round(state.volume * 100); $('volume-output').textContent = Math.round(state.volume * 100) + '%';
    $('mute-button').setAttribute('aria-pressed', String(state.muted)); $('mute-button').textContent = state.muted ? '取消静音' : '静音';
    $('reduced-motion').checked = reducedMotion;
    $('motion-note').textContent = mediaMotion.matches ? '检测到系统“减少动态效果”偏好，已默认简化动态。切换标签页时场景、音频和参观计时都会暂停。' : '切换标签页时场景、音频和参观计时都会暂停。方向控制与设施交互不受简化动态影响。';
    $('sound-enable').textContent = audio.started ? '环境声已开启' : '点击开启环境声';
    $('audio-button').textContent = !audio.started ? '♫ 开启环境声' : state.muted ? '♫ 已静音' : '♫ 环境声已开';
    $('audio-button').setAttribute('aria-pressed', String(audio.started && !state.muted));
  }
  function showStation(id, bypassDistance) {
    const s = stationById(id); if (!s) return false;
    if (!bypassDistance && (s.room !== W.roomAt(pos.x).id || Math.hypot(pos.x - s.position[0], pos.z - s.position[1]) > 2.45)) { toast('请先走近「' + s.title + '」的发光标记'); return false; }
    if (id === 'finish') { openDialog('journal-dialog'); return true; }
    readerStation = s;
    const room = roomById(s.room), record = W.RECORDS.some(r => r.id === id);
    $('reader-index').textContent = room.code; $('reader-location').textContent = room.name;
    $('reader-kicker').textContent = s.kicker || '方舟日常 / 设施观察';
    $('reader-title').textContent = s.title; $('reader-author').textContent = s.author || s.label;
    $('reader-content').replaceChildren();
    s.paragraphs.forEach(text => { const p = document.createElement('p'); p.textContent = text; $('reader-content').appendChild(p); });
    $('reader-action').innerHTML = record ? (isCollected(id) ? '已收入手记，再读一次 <span>✓</span>' : '收进航行手记 <span>＋</span>') : (isCollected(id) ? '再次' + s.title + ' <span>↗</span>' : s.title + ' <span>↗</span>');
    $('reader-feedback').textContent = record ? '阅读后点击收录，即可在“航行手记”中随时重读。' : id === 'irrigation' ? '点击执行后，灌溉会在舱内持续运行一段时间。' : '点击下方按钮确认完成观察。';
    openDialog('reader-dialog'); $('reader-dialog').scrollTop = 0; return true;
  }
  function collectCurrent() {
    if (!readerStation) return;
    const id = readerStation.id; W.collect(state, id); save(); updateHUD();
    if (id === 'irrigation') {
      irrigationUntil = animationTime + 18; audio.waterPulse();
      if (!textMode) closeDialogs();
    }
    $('reader-action').innerHTML = '已记入今日航行 <span>✓</span>';
    $('reader-feedback').textContent = W.ready(state) ? '四份记录与三项日常已完成。请到动力观察室东侧书写台，编订今日航行手记。' : '已记录。关闭此页，继续沿中央通道参观。';
    renderTextRooms(); toast(id === 'irrigation' ? '定量灌溉已启动 · 观察喷头与回水渠' : '已收入今日航行手记');
  }
  function updateJournal() {
    $('journal-checklist').replaceChildren();
    W.RECORDS.concat(W.ACTIONS).forEach(s => {
      const done = isCollected(s.id), row = document.createElement('div'); row.className = 'check-item' + (done ? ' is-done' : '');
      const inner = document.createElement('div'), symbol = document.createElement('span'), label = document.createElement('div'), small = document.createElement('small'), button = document.createElement('button');
      symbol.className = 'check-symbol'; symbol.textContent = done ? '✓' : '';
      label.textContent = s.title; small.textContent = roomById(s.room).name + ' / ' + (W.RECORDS.includes(s) ? '航行记录' : '日常行动'); label.appendChild(small); inner.append(symbol, label);
      button.type = 'button'; button.textContent = done ? '重读 ↗' : '前往 ↗'; button.addEventListener('click', () => { if (done) showStation(s.id, true); else { closeDialogs(); travel(s.room); } });
      row.append(inner, button); $('journal-checklist').appendChild(row);
    });
    const done = !!state.completedAt, atDesk = textMode || (W.roomAt(pos.x).id === 'engine' && Math.hypot(pos.x - W.FINISH.position[0], pos.z - W.FINISH.position[1]) <= 2.45);
    $('journal-intro').textContent = done ? '你把今天的四处日常装订成册。方舟还在前进，今天已经有了归处。' : '带回四份记录，完成三次日常观察，再到动力观察室东侧书写台编订手记。建议慢慢读，参观约 5—10 分钟。';
    $('finish-journal').disabled = !W.ready(state) || (!atDesk && !done);
    $('finish-journal').textContent = done ? '手记已编订 · 继续自由参观' : !W.ready(state) ? '尚有未完成的日常（' + W.progress(state) + '/7）' : atDesk ? '编订今日航行手记 ↗' : '请到动力观察室东侧书写台完成编订';
    $('journal-finale').hidden = !done;
    if (done) {
      $('journal-finale').replaceChildren();
      const h = document.createElement('h3'); h.textContent = '2187.09.29 / 今天，照常生活'; $('journal-finale').appendChild(h);
      [
        '早晨，我在观景长廊看见盐白荒原向后退去。「壁垒」与「惊鸿」在窗外调整队形，铜窗框传来稳定的振动。我们把这叫作航行，因为一座城市正带着生活走向远方。',
        '我给温室做了一次定量灌溉。水经过生菜的根，沿回水渠回到净化箱。乔禾保存种子，也保存故乡那棵树的画。午后食堂飘着南瓜汤的热气，布告上有人找围巾，有人约旧歌排练。晚班的那一碗，仍然温着。',
        '最后，我核对了动力观察台的冷却回路。磁环在转，余热沿暖铜管流向温室、食堂和每一间有人等待的屋子。所谓航迹，不只有地图上的线，也有这条从心脏抵达餐桌的路。',
        '今日巡访完毕：四处日常，三次参与，一册手记。愿明天的我们，也能在移动的城市里，照常生活。'
      ].forEach(text => { const p = document.createElement('p'); p.textContent = text; $('journal-finale').appendChild(p); });
      const seal = document.createElement('p'); seal.className = 'finish-seal'; seal.textContent = 'AEGIS / FIELD NOTES COMPLETE · 记录员：你'; $('journal-finale').appendChild(seal);
    }
  }
  function finishJournal() {
    if (state.completedAt) { closeDialogs(); return; }
    const atDesk = textMode || Math.hypot(pos.x - W.FINISH.position[0], pos.z - W.FINISH.position[1]) <= 2.45;
    if (!W.ready(state) || !atDesk) return;
    W.collect(state, 'finish'); save(); updateHUD(); updateJournal(); renderTextRooms();
    $('journal-finale').scrollIntoView({ behavior: 'auto', block: 'nearest' }); toast('今日航行手记已编订 · 愿明天，也照常生活'); audio.chime();
  }
  function reset() {
    stopInput(); state = W.fresh(); visited.clear(); visited.add('promenade'); Object.assign(pos, state.position); irrigationUntil = 0;
    save(); applyLighting(); syncSettings(); updateHUD(); renderTextRooms(); updateJournal(); updateCamera();
    $('reset-confirmation').hidden = true; closeDialogs(); toast('本机参观进度已重置，回到观景长廊'); return getState();
  }
  function getState() {
    return { room: W.roomAt(pos.x).id, position: { ...pos }, visited: [...visited], records: [...state.records], actions: [...state.actions], complete: !!state.completedAt, completedAt: state.completedAt,
      progress: W.progress(state), seconds: Math.floor(state.seconds), night: state.night, fov: state.fov, volume: state.volume, muted: state.muted, audioEnabled: audio.started, reducedMotion,
      mode: textMode ? 'text' : '3d', webgl: sceneReady, storage: storageOK, paused: document.hidden || !entered || anyDialog(),
      interactions: W.STATIONS.map(s => ({ id: s.id, room: s.room, title: s.title, position: { x: s.position[0], z: s.position[1] }, collected: !!isCollected(s.id) })),
      locomotion: { sprinting: sprintActive, requested: touchSprint || keys.has('ShiftLeft') || keys.has('ShiftRight'), touchToggle: touchSprint, speed: movementSpeed, walkSpeed: W.WALK_SPEED, sprintMultiplier: W.SPRINT_MULTIPLIER },
      rendering: sceneReady ? { drawCalls: renderer.info?.render.calls || 0, triangles: renderer.info?.render.triangles || 0, batching: { ...scene.userData.batching } } : null,
      collision: { radius: W.RADIUS, obstacles: W.OBSTACLES.length }, saveKey: W.SAVE_KEY };
  }

  /* Sound is synthesized locally after an explicit click. No fetched media. */
  const audio = {
    context: null, master: null, started: false, sources: [],
    async start() {
      try {
        if (!this.context) {
          const Context = window.AudioContext || window.webkitAudioContext; if (!Context) { toast('此浏览器不支持 WebAudio，仍可安静参观'); return false; }
          this.context = new Context(); this.master = this.context.createGain(); this.master.gain.value = 0; this.master.connect(this.context.destination);
          this.makeDrone(52, 'sine', .045, [54, -2]); this.makeDrone(79, 'triangle', .014, [54, -2]); this.makeDrone(130, 'sine', .006, [0, -5]);
          const buffer = this.context.createBuffer(1, this.context.sampleRate * 2, this.context.sampleRate), data = buffer.getChannelData(0);
          let last = 0; for (let i = 0; i < data.length; i++) { last = (last + (Math.random() * 2 - 1) * .02) / 1.02; data[i] = last * 3.5; }
          const noise = this.context.createBufferSource(); noise.buffer = buffer; noise.loop = true;
          const filter = this.context.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 320;
          const gain = this.context.createGain(); gain.gain.value = .08;
          noise.connect(filter); filter.connect(gain); gain.connect(this.master); noise.start(); this.sources.push(noise);
          this.makeDrone(360, 'sine', .006, [18, -3.6]);
        }
        await this.context.resume(); this.started = true; state.muted = false; this.update(0, true); syncSettings(); save(); return true;
      } catch (_) { toast('声音暂时未能开启，可继续安静参观'); return false; }
    },
    panner(x, z) {
      const p = this.context.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 5; p.maxDistance = 80; p.rolloffFactor = .8;
      if (p.positionX) { p.positionX.value = x; p.positionY.value = 1; p.positionZ.value = z; } else p.setPosition(x, 1, z);
      p.connect(this.master); return p;
    },
    makeDrone(frequency, type, level, position) { const o = this.context.createOscillator(), g = this.context.createGain(); o.type = type; o.frequency.value = frequency; g.gain.value = level; o.connect(g); g.connect(this.panner(...position)); o.start(); this.sources.push(o); },
    update(dt, active) {
      if (!this.started || !this.context || !this.master) return;
      this.master.gain.setTargetAtTime(active && !document.hidden && !state.muted ? state.volume * .8 : 0, this.context.currentTime, .15);
      const l = this.context.listener;
      if (l.positionX) { l.positionX.value = pos.x; l.positionY.value = 1.68; l.positionZ.value = pos.z; l.forwardX.value = -Math.sin(pos.yaw); l.forwardY.value = 0; l.forwardZ.value = -Math.cos(pos.yaw); l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; }
      else { l.setPosition(pos.x, 1.68, pos.z); l.setOrientation(-Math.sin(pos.yaw), 0, -Math.cos(pos.yaw), 0, 1, 0); }
    },
    step() { if (!this.started || state.muted || document.hidden) return; const c = this.context, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(105, c.currentTime); o.frequency.exponentialRampToValueAtTime(36, c.currentTime + .13); g.gain.setValueAtTime(.055, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .16); o.connect(g); g.connect(this.master); o.start(); o.stop(c.currentTime + .18); },
    waterPulse() { if (!this.started || state.muted) return; const c = this.context, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(440, c.currentTime); o.frequency.exponentialRampToValueAtTime(180, c.currentTime + .8); g.gain.setValueAtTime(.018, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + 1); o.connect(g); g.connect(this.panner(18, -3.6)); o.start(); o.stop(c.currentTime + 1.1); },
    chime() { if (!this.started || state.muted) return; [330, 440, 550].forEach((f, i) => { const c = this.context, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * .2; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.018, t + .03); g.gain.exponentialRampToValueAtTime(.001, t + 1); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 1.1); }); }
  };

  /* Scene construction. Shared landship API is used only for exterior escorts. */
  let irrigationUntil = 0;
  function material(color, roughness = .65, metalness = .1, extra) { const m = new T.MeshStandardMaterial({ color, roughness, metalness, ...extra }); ownMaterials.push(m); return m; }
  let M = {};
  const boxGeo = () => { const g = new T.BoxGeometry(1, 1, 1); ownGeometry.push(g); return g; };
  let sharedBox;
  function mesh(geometry, mat, x = 0, y = 0, z = 0, parent = scene) { const m = new T.Mesh(geometry, mat); m.position.set(x, y, z); parent.add(m); return m; }
  function box(x, y, z, w, h, d, mat, parent = scene) { const m = mesh(sharedBox, mat, x, y, z, parent); m.scale.set(w, h, d); return m; }
  function cylinder(x, y, z, r, h, mat, parent = scene, segments = 16) { const g = new T.CylinderGeometry(r, r, h, segments); ownGeometry.push(g); return mesh(g, mat, x, y, z, parent); }
  function beam(a, b, width, mat, parent = scene) { const p = new T.Vector3(...a), q = new T.Vector3(...b), m = box(0, 0, 0, width, p.distanceTo(q), width, mat, parent); m.position.copy(p).add(q).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), q.sub(p).normalize()); return m; }
  function ring(x, y, z, r, tube, mat, rotationX = 0, parent = scene) { const g = new T.TorusGeometry(r, tube, 6, 40); ownGeometry.push(g); const m = mesh(g, mat, x, y, z, parent); m.rotation.x = rotationX; return m; }
  function wall(a, b, y, h, thickness, mat) { const dx = b[0] - a[0], dz = b[1] - a[1], m = box((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, Math.hypot(dx, dz), h, thickness, mat); m.rotation.y = -Math.atan2(dz, dx); return m; }
  function label(text, sub, width = 2.5, height = .8, background = '#173a39', color = '#e7d9bc') {
    const c = document.createElement('canvas'); c.width = 768; c.height = Math.round(768 * height / width); const ctx = c.getContext('2d');
    ctx.fillStyle = background; ctx.fillRect(0, 0, c.width, c.height); ctx.strokeStyle = '#ba956665'; ctx.lineWidth = 3; ctx.strokeRect(9, 9, c.width - 18, c.height - 18);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = color; ctx.font = '500 58px "Microsoft YaHei", sans-serif'; ctx.fillText(text, c.width / 2, c.height * (sub ? .4 : .5), c.width - 50);
    if (sub) { ctx.fillStyle = '#b69d77'; ctx.font = '22px "Segoe UI", sans-serif'; ctx.fillText(sub, c.width / 2, c.height * .75, c.width - 40); }
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 2;
    const mat = new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }); ownMaterials.push(mat);
    const g = new T.PlaneGeometry(width, height); ownGeometry.push(g); return new T.Mesh(g, mat);
  }
  function sign(text, sub, x, y, z, w = 2.5, h = .8, ry = 0) { const s = label(text, sub, w, h); s.position.set(x, y, z); s.rotation.y = ry; scene.add(s); return s; }
  function lightStrip(x, y, z, w, d = .055) { return box(x, y, z, w, .035, d, M.glow); }
  function pointLight(color, intensity, x, y, z, distance = 12) { const l = new T.PointLight(color, intensity, distance, 1.5); l.position.set(x, y, z); scene.add(l); lights.push({ light: l, intensity }); return l; }
  function floorTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 512; const ctx = c.getContext('2d'); ctx.fillStyle = '#5b6962'; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 8000; i++) { const v = 75 + Math.random() * 70; ctx.fillStyle = 'rgba(' + v + ',' + (v + 8) + ',' + v + ',.08)'; ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 1); }
    ctx.strokeStyle = '#263e39'; ctx.lineWidth = 3; ctx.strokeRect(0, 0, 512, 512); ctx.strokeStyle = '#a6ad8a55'; ctx.lineWidth = 1; ctx.strokeRect(7, 7, 498, 498);
    for (const x of [15, 497]) for (const y of [15, 497]) { ctx.fillStyle = '#a6aa93'; ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill(); }
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(.35, .35); return tex;
  }
  // A small, deterministic texture set carries detail without extra geometry.
  // Grayscale albedo keeps each material tint; roughness and tangent normals
  // remain linear data. All rooms share these 128 px maps.
  function surfaceTextures(kind, repeat = 1) {
    const size = 128, heights = new Float32Array(size * size), colors = new Uint8Array(size * size * 4), rough = new Uint8Array(size * size * 4), normals = new Uint8Array(size * size * 4);
    const noise = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7 + kind.length * 17.3) * 43758.5453; return v - Math.floor(v); };
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const n = noise(x, y), i = y * size + x, edge = x < 2 || y < 2;
      let h = .5, color = .94, r = .8;
      if (kind === 'metal') { h += Math.sin(y * 2.4) * .025 + (n - .5) * .025; color = .88 + n * .1 + Math.sin(y * 2.4) * .025; r = .56 + n * .25; }
      if (kind === 'paint') { h += (n - .5) * .035 - (edge ? .2 : 0); color = edge ? .66 : .9 + n * .09; r = .84 + n * .12; }
      if (kind === 'wood') { const grain = Math.sin(x * .23 + Math.sin(y * .045) * 2 + Math.sin(x * .062) * 1.6); h += grain * .075 + n * .025; color = .82 + grain * .09 + n * .05; r = .8 + n * .15; }
      if (kind === 'cloth') { h += ((x % 4 < 2) !== (y % 4 < 2) ? .08 : -.08) + n * .02; color = .85 + n * .1; r = .98; }
      if (kind === 'soil') { h = .25 + n * .48 + Math.sin(x * .4) * Math.sin(y * .37) * .11; color = .6 + n * .35; r = .94; }
      if (kind === 'leaf') { const vein = Math.abs(y - 64) < 2 || Math.abs(((x + Math.abs(y - 64) * 1.6) % 26) - 13) < 1.1; h = vein ? .65 : .46 + n * .02; color = vein ? .98 : .82 + n * .08; r = vein ? .68 : .87; }
      heights[i] = h;
      for (let channel = 0; channel < 3; channel++) { colors[i * 4 + channel] = Math.round(color * 255); rough[i * 4 + channel] = Math.round(r * 255); }
      colors[i * 4 + 3] = rough[i * 4 + 3] = 255;
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const at = (a, b) => heights[((b + size) % size) * size + (a + size) % size];
      const nx = (at(x - 1, y) - at(x + 1, y)) * 2, ny = (at(x, y - 1) - at(x, y + 1)) * 2, length = Math.hypot(nx, ny, 1), i = (y * size + x) * 4;
      normals[i] = Math.round((nx / length * .5 + .5) * 255); normals[i + 1] = Math.round((ny / length * .5 + .5) * 255); normals[i + 2] = Math.round((1 / length * .5 + .5) * 255); normals[i + 3] = 255;
    }
    const make = (data, color) => { const texture = new T.DataTexture(data, size, size, T.RGBAFormat); texture.wrapS = texture.wrapT = T.RepeatWrapping; texture.repeat.set(repeat, repeat); texture.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace; texture.anisotropy = 4; texture.needsUpdate = true; return texture; };
    return { map: make(colors, true), roughnessMap: make(rough, false), normalMap: make(normals, false), normalScale: new T.Vector2(.28, .28) };
  }
  function rivet(x, y, z, face = 'z', mat = M.copper) {
    const bolt = cylinder(x, y, z, .028, .022, mat, scene, 6);
    if (face === 'z') bolt.rotation.x = Math.PI / 2;
    else if (face === 'x') bolt.rotation.z = Math.PI / 2;
  }
  function pipe(a, b, radius = .055, mat = M.copper) {
    const p = new T.Vector3(...a), q = new T.Vector3(...b), m = cylinder(0, 0, 0, radius, p.distanceTo(q), mat, scene, 8);
    m.position.copy(p).add(q).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), q.sub(p).normalize()); return m;
  }
  function createRoom(r) {
    const polygon = W.roomPolygon(r.cx), shape = new T.Shape(); polygon.forEach((p, i) => { if (!i) shape.moveTo(p[0], -p[1]); else shape.lineTo(p[0], -p[1]); }); shape.closePath();
    const geometry = new T.ShapeGeometry(shape); geometry.rotateX(-Math.PI / 2); ownGeometry.push(geometry); mesh(geometry, M.floor, 0, -.015, 0);
    polygon.forEach((a, i) => {
      const b = polygon[(i + 1) % polygon.length];
      const north = a[1] === -6 && b[1] === -6, south = a[1] === 6 && b[1] === 6;
      const end = a[0] === b[0] && (a[0] === r.cx - 8 || a[0] === r.cx + 8);
      if (north) {
        wall(a, b, .47, .94, .2, M.ivory); wall(a, b, 3.94, 1.55, .2, M.ink);
        wall(a, b, 2.05, 2.2, .035, M.glass);
        for (let dx = -6; dx <= 6; dx += 3) { box(r.cx + dx, 2.06, -5.92, .15, 2.28, .24, M.copper); box(r.cx + dx, 1, -5.79, .24, .1, .34, M.copper); }
        beam([r.cx - 6.65, 1, -5.88], [r.cx + 6.65, 1, -5.88], .12, M.copper); beam([r.cx - 6.65, 3.18, -5.88], [r.cx + 6.65, 3.18, -5.88], .12, M.copper);
        sign(r.en, 'LSS-01 / NORTH VIEW', r.cx, 3.56, -5.78, 4.5, .4);
      } else if (end && !((r.id === 'promenade' && a[0] < r.cx) || (r.id === 'engine' && a[0] > r.cx))) {
        wall([a[0], -4.65], [a[0], -1.8], 2.5, 5, .28, M.ivory); wall([a[0], 1.8], [a[0], 4.65], 2.5, 5, .28, M.ivory); wall([a[0], -1.8], [a[0], 1.8], 4.3, 1.4, .28, M.ink);
        for (const z of [-1.83, 1.83]) { box(a[0], 1.8, z, .36, 3.6, .15, M.copper); box(a[0] + (a[0] > r.cx ? -.2 : .2), 1.55, z + (z > 0 ? .15 : -.15), .06, 2.2, .05, M.glow); }
        box(a[0], 3.62, 0, .35, .18, 3.9, M.copper); box(a[0], .035, 0, .5, .07, 3.6, M.copper);
        const exit = a[0] > r.cx, next = W.ROOMS[Number(r.code) - 1 + (exit ? 1 : -1)];
        if (next) sign((exit ? '→ ' : '← ') + next.name, 'DECK 07 / ' + next.code, a[0] + (exit ? -.21 : .21), 3.02, 0, 2.9, .56, exit ? -Math.PI / 2 : Math.PI / 2);
      } else {
        wall(a, b, 2.35, 4.7, .22, south ? M.ivory : M.ink);
        wall(a, b, .25, .5, .28, M.ink);
        if (south) {
          for (const dx of [-4.6, 0, 4.6]) {
            const rim = ring(r.cx + dx, 2.65, 5.83, .64, .07, M.copper);
            const g = new T.CircleGeometry(.56, 32); ownGeometry.push(g); mesh(g, M.porthole, r.cx + dx, 2.65, 5.805);
            for (let j = 0; j < 8; j++) { const a0 = j / 8 * Math.PI * 2; cylinder(r.cx + dx + Math.cos(a0) * .65, 2.65 + Math.sin(a0) * .65, 5.79, .035, .025, M.ink).rotation.x = Math.PI / 2; }
            rim.rotation.y = 0;
          }
        }
      }
    });
    // Faceted barrel ceiling and six structural ribs, never a plain box roof.
    const roof = [[-6, 3.65], [-5.15, 4.72], [-3.6, 5.55], [3.6, 5.55], [5.15, 4.72], [6, 3.65]];
    for (let i = 0; i < roof.length - 1; i++) {
      const a = roof[i], b = roof[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const m = box(r.cx, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2, 16, .16, len, i % 2 ? M.ceiling : M.ink); m.rotation.x = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    }
    const rib = [[-5.75, .2], [-5.75, 3.55], [-5.02, 4.58], [-3.56, 5.39], [3.56, 5.39], [5.02, 4.58], [5.75, 3.55], [5.75, .2]];
    for (const dx of [-6, -3, 0, 3, 6]) for (let i = 0; i < rib.length - 1; i++) {
      const a = rib[i], b = rib[i + 1]; beam([r.cx + dx, a[1], a[0]], [r.cx + dx, b[1], b[0]], .15, M.copper);
    }
    for (const z of [-1.6, 1.6]) { box(r.cx, .012, z, 15.7, .024, .045, M.copper); lightStrip(r.cx, 5.34, z * 2, 15.2, .07); }
    for (const dx of [-6, -2, 2, 6]) { box(r.cx + dx, .026, 0, .02, .018, 2.5, M.ink); box(r.cx + dx, 4.85, 0, .35, .22, 3.5, M.ink); }
    pointLight(r.id === 'greenhouse' ? 0xd5e9bd : 0xf5d7a3, 1.55, r.cx, 4.3, 0, 15);
    pointLight(0xe5bf8a, .65, r.cx - 4.6, 3.7, -3, 8); pointLight(0xa2c8c2, .5, r.cx + 4.6, 3.6, 3, 8);
    sign(r.code + '  /  ' + r.name, 'AEGIS / HABITAT DECK', r.cx - 5.7, 1.9, 5.75, 1.5, .8, Math.PI);
  }
  function createRoomDetails(r) {
    // Flush wall-mounted hardware never intrudes into the navigation footprint.
    for (const dx of [-4.8, -1.6, 1.6, 4.8]) {
      box(r.cx + dx, .98, 5.82, 2.85, 1.38, .055, M.ink);
      box(r.cx + dx, 1.03, 5.775, 2.66, 1.18, .025, M.ivory);
      for (const ox of [-1.22, 1.22]) for (const y of [.56, 1.49]) rivet(r.cx + dx + ox, y, 5.745);
      for (let i = 0; i < 4; i++) box(r.cx + dx - .75 + i * .5, .67, 5.751, .32, .035, .018, M.ink);
    }
    pipe([r.cx - 6.3, .32, 5.68], [r.cx + 6.3, .32, 5.68], .045, M.steel);
    for (const dx of [-6, -3, 0, 3, 6]) {
      box(r.cx + dx, .32, 5.67, .075, .2, .18, M.ink);
      box(r.cx + dx, 2.08, -5.86, .2, 2.15, .035, M.rubber);
      for (const y of [1.05, 1.34, 2.8, 3.1]) rivet(r.cx + dx, y, -5.72);
      const reflection = box(r.cx + dx + .67, 2.15, -5.83, .035, 1.7, .012, M.glassReflection); reflection.rotation.z = -.23;
    }
    for (const y of [1.02, 3.13]) box(r.cx, y, -5.76, 13.1, .035, .08, M.steel);
    // Paired door seals, visible hinges, bolted lintels and inspection lights.
    for (const side of [-1, 1]) {
      if ((side < 0 && r.id === 'promenade') || (side > 0 && r.id === 'engine')) continue;
      const x = r.cx + side * 7.77;
      for (const z of [-1.97, 1.97]) {
        box(x, 1.78, z, .08, 3.48, .06, M.rubber);
        for (const y of [.36, 1.06, 2.16, 3.18]) rivet(x - side * .04, y, z, 'x', M.steel);
        for (const y of [.72, 2.62]) box(x - side * .08, y, z + Math.sign(z) * .12, .15, .32, .22, M.steel);
      }
      for (const z of [-1.4, -.7, 0, .7, 1.4]) rivet(x - side * .05, 3.65, z, 'x', M.steel);
    }
    // Drainage slots and tread marks use the shared unit-box instance batch.
    for (const x of [r.cx - 6.5, r.cx + 6.5]) {
      box(x, .012, 3.1, .72, .02, 2.1, M.ink);
      for (let i = 0; i < 13; i++) box(x, .025, 2.17 + i * .155, .64, .018, .035, M.steel);
    }
  }
  function createConnectors() {
    for (const x of [9, 27, 45]) {
      box(x, -.04, 0, 2.1, .08, 3.6, M.floor); box(x, 3.7, 0, 2.1, .16, 3.6, M.ink);
      for (const z of [-1.8, 1.8]) { box(x, 1.8, z, 2.1, 3.6, .16, M.ink); lightStrip(x, 3.48, z * .8, 2, .05); }
      for (let i = 0; i < 4; i++) for (const z of [-1.65, 1.65]) box(x - .8 + i * .53, 1.75, z, .07, 3.4, .07, M.copper);
    }
  }
  function createPromenade() {
    const bench = (x, length) => { box(x, .47, 4.4, length, .17, 1.2, M.cushion); box(x, .93, 4.92, length, .95, .16, M.cushion); for (const dx of [-length * .38, length * .38]) box(x + dx, .24, 4.4, .14, .48, .9, M.copper); };
    bench(-3.7, 4.1); bench(3.8, 3.2);
    box(2.7, .7, -4.15, 2.5, 1.4, .8, M.ink); const consoleTop = box(2.7, 1.4, -4.15, 2.5, .09, .9, M.copper); consoleTop.rotation.x = -.12;
    const chart = label('今日航线 · 盐白旧河床', 'HEADING 072 / 32 KM/H', 1.8, .55); chart.position.set(2.7, 1.48, -4.02); chart.rotation.x = -Math.PI / 2 + .2; scene.add(chart);
    for (const dx of [-5.5, -2.5, .5, 3.5, 5.5]) { box(dx, .15, -5.55, .18, .3, .5, M.copper); box(dx, .12, -5.35, .08, .06, .08, M.glow); }
    sign('窗外护航 · 壁垒 / 惊鸿', 'KEEP THE HORIZON IN SIGHT', -3.6, 1.3, -5.7, 3.3, .48);
    box(-3.3, .6, 4.3, .6, .04, .4, M.ivory); box(-3.15, .625, 4.3, .24, .01, .16, M.copper); // a book left open
    for (const o of W.OBSTACLES.filter(o => o.id.startsWith('bench-'))) {
      for (let i = 0; i < Math.floor(o.w / .65); i++) box(o.x - o.w / 2 + .4 + i * .65, .566, 4.4, .018, .008, 1.0, M.stem);
      for (const dx of [-o.w / 2 + .1, o.w / 2 - .1]) { box(o.x + dx, .69, 4.42, .11, .08, 1.13, M.wood); box(o.x + dx, .5, 4.8, .07, .5, .07, M.copper); }
    }
    for (const x of [1.63, 3.77]) for (const z of [-4.46, -3.84]) rivet(x, 1.47, z, 'y', M.steel);
    for (let i = 0; i < 5; i++) { box(1.78 + i * .18, 1.46, -4.38, .1, .025, .045, M.blueGlow); box(3.45, .86 + i * .08, -3.735, .48, .018, .018, M.steel); }
    pipe([1.55, .18, -4.25], [3.85, .18, -4.25], .04, M.steel);
  }
  function createPlant(x, z, variant) {
    const g = new T.Group(); g.position.set(x, 1.07, z); scene.add(g);
    const leafGeo = new T.SphereGeometry(.26, 7, 5); ownGeometry.push(leafGeo);
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4 + variant, leaf = mesh(leafGeo, i % 2 ? M.leafLight : M.leafDark, Math.cos(a) * .14, .14 + i * .025, Math.sin(a) * .14, g);
      leaf.scale.set(.57, .24, 1.4); leaf.rotation.set(.3, a, .25);
    }
    beam([0, -.08, 0], [0, .35, 0], .028, M.stem, g);
    for (let i = 0; i < 3; i++) { const a = variant + i * 2.1; beam([0, .15 + i * .035, 0], [Math.cos(a) * .29, .21 + i * .035, Math.sin(a) * .29], .012, M.stem, g); }
    movingPlants.push({ group: g, phase: variant });
  }
  function createGreenhouse() {
    for (const o of W.OBSTACLES.filter(o => o.id.startsWith('hydro-'))) {
      box(o.x, .58, o.z, o.w, .85, o.d, M.ivory); box(o.x, .99, o.z, o.w + .07, .1, o.d + .07, M.steel);
      box(o.x, 1.04, o.z, o.w - .18, .035, o.d - .18, M.soil);
      box(o.x, 1.068, o.z, o.w - .14, .035, .19, M.water);
      for (const side of [-1, 1]) {
        box(o.x, 1.07, o.z + side * .15, o.w - .2, .055, .04, M.ink);
        for (let i = 0; i < 6; i++) { const x = o.x - 1.3 + i * .52; ring(x, 1.068, o.z + side * .42, .11, .018, M.rubber, Math.PI / 2); }
        for (const dx of [-1.55, 1.55]) rivet(o.x + dx, .72, o.z + side * .96, 'z', M.steel);
      }
      for (const side of [-1, 1]) { box(o.x + side * 1.43, .25, o.z, .12, .5, 1.5, M.ink); box(o.x, 1.07, o.z + side * .6, 3.3, .04, .06, M.ivory); }
      for (let i = 0; i < 6; i++) for (const dz of [-.42, .42]) createPlant(o.x - 1.3 + i * .52, o.z + dz, i + o.x + dz);
      for (const dx of [-1.4, 1.4]) beam([o.x + dx, 1, o.z], [o.x + dx, 2.65, o.z], .05, M.copper);
      beam([o.x - 1.6, 2.65, o.z], [o.x + 1.6, 2.65, o.z], .06, M.copper);
      for (let i = 0; i < 4; i++) {
        const nx = o.x - 1.15 + i * .75; cylinder(nx, 2.58, o.z, .075, .1, M.copper);
        for (let j = 0; j < 3; j++) { const drop = cylinder(nx + (j - 1) * .12, 2.2 - j * .3, o.z + (j - 1) * .1, .018, .1, M.water); drop.visible = false; irrigationDrops.push({ mesh: drop, top: 2.5, bottom: 1.15, phase: (i + j) * .27 }); }
      }
      const tag = label('水培 / ' + (o.z < 0 ? '生菜' : '香草'), 'ROOT ZONE / 63%', .85, .25); tag.position.set(o.x, .7, o.z + (o.z < 0 ? .97 : -.97)); tag.rotation.y = o.z < 0 ? 0 : Math.PI; scene.add(tag);
    }
    box(18, .8, -4.4, 1.5, 1.6, 1.1, M.ink); box(18, 1.64, -4.4, 1.55, .08, 1.15, M.copper);
    const screen = label('定量灌溉', '12 L / RETURN 98.6%', 1.1, .5); screen.position.set(18, 1.25, -3.83); scene.add(screen);
    ring(18, 1.2, -3.8, .17, .035, M.copper); cylinder(18, 1.2, -3.77, .11, .05, M.blueGlow).rotation.x = Math.PI / 2;
    for (const x of [12, 24]) { beam([x, .35, -5.45], [x, 3.8, -5.45], .14, M.copper); beam([x, 3.8, -5.45], [x, 3.8, 5.4], .1, M.copper); }
    beam([12, 3.8, -5.45], [24, 3.8, -5.45], .15, M.copper);
    // Wall seed cabinet, terracotta nursery cells and translucent return lines.
    box(18, 1.15, 5.48, 3.1, 1.8, .55, M.ink); box(18, 1.18, 5.16, 2.95, 1.56, .045, M.glass);
    for (const y of [.52, 1.16, 1.8]) {
      box(18, y, 5.43, 3.0, .045, .5, M.steel);
      for (let i = 0; i < 8; i++) { box(16.74 + i * .36, y + .12, 5.35, .25, .19, .26, M.wood); box(16.74 + i * .36, y + .225, 5.35, .21, .025, .21, M.soil); }
    }
    for (const x of [14, 22]) { pipe([x, .3, -4.6], [x, 1, -4.6], .055, M.steel); pipe([x, .3, -4.6], [18, .3, -4.9], .055, M.steel); }
    for (const x of [17.55, 18, 18.45]) { ring(x, .53, -3.835, .065, .012, M.steel); cylinder(x, .53, -3.82, .038, .02, M.blueGlow, scene, 8).rotation.x = Math.PI / 2; }
    sign('把一颗种子，带去明天', 'SEED BANK / CYCLE 637', 18, 2.7, 5.72, 4.2, .8, Math.PI);
    for (let i = 0; i < 5; i++) { const note = label(['故乡的树', '第 637 株', '留给明天', '今日育苗', '乔禾值班'][i], '', .5, .35, '#ded7b7', '#536c4b'); note.position.set(12 + i * .7, 1.8, 5.78); note.rotation.y = Math.PI; scene.add(note); }
  }
  function chair(x, z, rotation) {
    const g = new T.Group(); scene.add(g); g.position.set(x, 0, z); g.rotation.y = rotation;
    box(0, .48, 0, .58, .13, .58, M.cushion, g); box(0, .9, .25, .58, .8, .08, M.cushion, g);
    for (const dx of [-.22, .22]) for (const dz of [-.22, .22]) box(dx, .24, dz, .045, .48, .045, M.copper, g);
  }
  function bowl(x, y, z) {
    cylinder(x, y, z, .19, .1, M.ivory); cylinder(x, y + .06, z, .16, .015, M.soup); ring(x, y + .06, z, .185, .018, M.copper, Math.PI / 2);
    for (let i = 0; i < 3; i++) { const g = new T.SphereGeometry(.04, 5, 4); ownGeometry.push(g); const m = mesh(g, M.steam, x, y + .22 + i * .12, z); steam.push({ mesh: m, x, z, y: y + .13, phase: i * .3 }); }
  }
  function createMess() {
    for (const x of [33.3, 38.6]) for (const z of [-3.5, 3.5]) {
      box(x, .84, z, 2.75, .15, 1.35, M.wood); box(x, .38, z, .22, .76, .7, M.copper); box(x, .06, z, 1.8, .12, .7, M.ink);
      chair(x - .65, z + .95, 0); if (!(x === 33.3 && z > 0)) chair(x + .65, z - .95, Math.PI);
      bowl(x - .5, .99, z - .1); cylinder(x + .55, 1.03, z + .18, .105, .25, M.ivory); ring(x + .68, 1.04, z + .18, .08, .02, M.copper);
      box(x + .4, .94, z - .35, .7, .025, .42, M.paper); box(x + .35, .96, z - .35, .45, .01, .018, M.copper);
      if (x === 33.3 && z < 0) { const scarf = box(x + .7, .99, z + .25, .28, .055, .8, M.cushion); scarf.rotation.y = .35; }
    }
    box(41.2, .62, -4.55, 2.7, 1.24, 1.35, M.ink); box(41.2, 1.29, -4.55, 2.85, .13, 1.5, M.copper); cylinder(41.2, 1.57, -4.55, .46, .48, M.copper); cylinder(41.2, 1.82, -4.55, .43, .015, M.soup); ring(41.2, 1.83, -4.55, .47, .035, M.ivory, Math.PI / 2); bowl(41.95, 1.4, -4.2);
    for (let i = 0; i < 4; i++) { const g = new T.SphereGeometry(.08, 6, 4); ownGeometry.push(g); const m = mesh(g, M.steam, 41.2, 2 + i * .2, -4.55); steam.push({ mesh: m, x: 41.2, z: -4.55, y: 1.85, phase: i * .3 }); }
    sign('热汤留给每一班归来的人', 'PUMPKIN SOUP / OPEN UNTIL LAST SHIFT', 40.5, 2.65, -5.7, 3.1, .65);
    box(31.8, 2, -5.75, 2.6, 1.9, .15, M.wood);
    const notices = [['今晚一起唱歌', '19:45 / COMMON TABLE'], ['失物 / 灰绿围巾', 'PLEASE ASK AH-CHENG'], ['种子交换会', '18:30 / CONSERVATORY'], ['给晚班的你', 'YOUR SOUP IS STILL WARM']];
    notices.forEach((n, i) => { const note = label(n[0], n[1], 1.05, .68, i % 2 ? '#e8dfc6' : '#c9cfb6', '#2f5145'); note.position.set(31.15 + i % 2 * 1.28, 2.42 - Math.floor(i / 2) * .86, -5.65); note.rotation.z = (i % 2 ? -1 : 1) * .045; scene.add(note); });
    // A real serving station: insulated drawers, tap, tray stack, vent hood,
    // pot handles and a ladle. Everything stays inside the counter footprint.
    for (const x of [40.38, 41.2, 42.02]) {
      box(x, .64, -3.861, .73, .9, .035, M.steel); box(x, .94, -3.819, .32, .045, .05, M.ink);
      for (const y of [.28, .52]) box(x, y, -3.83, .5, .025, .018, M.ink);
    }
    box(41.2, 3.1, -4.68, 2.75, .32, 1.25, M.steel); box(41.2, 3.35, -5.27, .68, .5, .4, M.steel);
    for (let i = 0; i < 12; i++) box(40.08 + i * .2, 2.93, -4.68, .045, .018, 1.02, M.ink);
    for (const dx of [-.54, .54]) { box(41.2 + dx, 1.64, -4.55, .2, .07, .15, M.rubber); box(41.2 + dx, 1.64, -4.55, .14, .1, .065, M.steel); }
    pipe([40.2, 1.34, -4.95], [40.2, 1.83, -4.95], .035, M.steel); pipe([40.2, 1.83, -4.95], [40.44, 1.83, -4.95], .035, M.steel);
    for (let i = 0; i < 6; i++) box(42.05, 1.39 + i * .035, -4.82, .48, .023, .45, M.ivory);
    const ladle = pipe([41.55, 1.83, -4.3], [41.83, 2.08, -4.3], .018, M.steel); ladle.name = 'soup-ladle';
    cylinder(41.54, 1.82, -4.3, .09, .025, M.steel, scene, 10);
    for (const x of [33.3, 38.6]) for (const z of [-3.5, 3.5]) {
      // Cutlery, herb flecks and a folded napkin read at close walking distance.
      box(x + .92, .936, z - .18, .28, .018, .36, M.paper);
      box(x + .9, .958, z - .18, .02, .018, .32, M.steel);
      cylinder(x + .9, .969, z - .34, .047, .015, M.steel, scene, 8);
      for (let i = 0; i < 4; i++) box(x - .57 + i * .044, 1.061, z - .12 + Math.sin(i * 2) * .06, .032, .008, .024, M.leafDark);
    }
    sign('今天照常生活', 'LEAVE A SEAT FOR SOMEONE', 36, 3.94, 5.79, 3.8, .65, Math.PI);
  }
  function createEngine() {
    const cx = 56.2, cz = -2.9;
    cylinder(cx, .15, cz, 2.15, .3, M.ink, scene, 32); cylinder(cx, 1.8, cz, 1.1, 3.2, M.ink, scene, 24); cylinder(cx, 1.85, cz, .72, 3.05, M.blueGlow, scene, 24);
    const glass = cylinder(cx, 2, cz, 1.4, 3.8, M.glass, scene, 32); glass.material = M.reactorGlass;
    for (const y of [.5, 1.3, 2.3, 3.4]) { const g = new T.Group(); g.position.set(cx, y, cz); scene.add(g); const r = ring(0, 0, 0, 1.55, .08, M.copper, Math.PI / 2, g); r.rotation.z = .13; box(0, 0, 0, 3.4, .1, .14, M.ink, g); ring(0, 0, 0, 1.37, .035, M.blueGlow, Math.PI / 2, g); reactorRings.push(g); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; beam([cx + Math.cos(a) * 2.1, .1, cz + Math.sin(a) * 2.1], [cx + Math.cos(a) * 2.1, 1.1, cz + Math.sin(a) * 2.1], .055, M.copper); }
    ring(cx, 1.1, cz, 2.1, .045, M.copper, Math.PI / 2);
    reactorLight = pointLight(0x8ddddd, 2.1, cx, 2.6, cz, 8);
    // Visible recirculation pipes and travelling flow indicators.
    for (const z of [-5.3, 4.85]) {
      beam([47, 3.8, z], [61, 3.8, z], .16, M.copper);
      for (const x of [48, 53, 58, 61]) { beam([x, .5, z], [x, 3.8, z], .11, M.copper); ring(x, 1.7, z + (z < 0 ? .1 : -.1), .18, .035, M.copper); }
      for (let i = 0; i < 6; i++) { const g = new T.SphereGeometry(.065, 5, 4); ownGeometry.push(g); const m = mesh(g, M.blueGlow, 47 + i * 2, 3.8, z); flowLights.push({ mesh: m, phase: i / 6, z }); }
    }
    cylinder(60.5, 1.8, -4.4, .8, 3.6, M.copper, scene, 20); for (const y of [.45, 2.95]) ring(60.5, y, -4.4, .82, .07, M.ink, Math.PI / 2);
    for (const o of W.OBSTACLES.filter(o => o.id === 'engine-log' || o.id === 'finish-desk')) { box(o.x, .65, o.z, o.w, 1.3, o.d, M.ink); box(o.x, 1.33, o.z, o.w + .06, .06, o.d + .06, M.copper); }
    const book = label('今日航行手记', 'BIND TODAY / CARRY TOMORROW', 1.1, .65, '#e9dfc7', '#3b5d4e'); book.position.set(60, 1.385, 3.6); book.rotation.x = -Math.PI / 2; scene.add(book);
    box(60.3, 1.4, 3.7, .04, .04, .45, M.copper);
    const panel = label('冷却回路 / 正常', '42% ECO · 31% HOME · 20% WATER', 2.3, .7); panel.position.set(55.5, 2.05, -.55); scene.add(panel);
    for (const x of [54.3, 55.5, 56.7]) box(x, 1.5, -.57, .75, .05, .04, M.blueGlow);
    // Pump skids and service hardware live behind the existing reactor fence.
    for (const x of [55.25, 57.15]) {
      box(x, .38, -4.15, .95, .12, .68, M.steel);
      const pump = cylinder(x, .7, -4.15, .24, .68, M.ink, scene, 12); pump.rotation.z = Math.PI / 2;
      for (let i = 0; i < 6; i++) box(x - .27 + i * .11, .72, -4.15, .035, .47, .5, M.steel);
      pipe([x, .75, -4.45], [x, 1.36, -4.45], .08, M.copper);
      ring(x, 1.39, -4.46, .18, .025, M.copper, Math.PI / 2);
    }
    for (const x of [48, 53, 58, 61]) for (const z of [-5.3, 4.85]) {
      for (const y of [.85, 2.7, 3.8]) box(x, y, z, .25, .09, .26, M.steel);
      const faceZ = z + (z < 0 ? .2 : -.2), rotation = z < 0 ? 0 : Math.PI;
      const dial = cylinder(x, 2.57, faceZ, .13, .035, M.ivory, scene, 12); dial.rotation.x = Math.PI / 2;
      ring(x, 2.57, faceZ, .14, .018, M.steel);
      box(x + .025, 2.61, faceZ + (z < 0 ? .025 : -.025), .018, .1, .02, M.ink).rotation.z = -.5;
      for (const angle of [0, Math.PI / 2]) { const spoke = box(x, 1.7, faceZ, .33, .025, .025, M.ink); spoke.rotation.z = angle; spoke.rotation.y = rotation; }
    }
    for (const y of [.7, 2.7]) for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; rivet(cx + Math.cos(a) * 1.3, y, cz + Math.sin(a) * 1.3, 'y', M.steel); }
    for (let i = 0; i < 8; i++) { const mark = box(54.48 + i * .22, .32, -1.72, .12, .025, .28, i % 2 ? M.ink : M.copper); mark.rotation.y = -.32; }
    box(60.5, 2.05, -3.588, .24, 1.42, .04, M.ink); box(60.5, 1.89, -3.555, .07, 1.02, .02, M.blueGlow);
    sign('动力之下，是每一个人的明天', 'READ ONLY / ENGINE OBSERVATION', 54, 3.6, 5.73, 4.3, .7, Math.PI);
  }
  function createStations() {
    W.STATIONS.forEach(s => {
      const mat = new T.MeshBasicMaterial({ color: 0xe8ba7a, transparent: true, opacity: .85, depthTest: true }); ownMaterials.push(mat);
      const g = new T.OctahedronGeometry(.14, 0); ownGeometry.push(g); const marker = mesh(g, mat, s.position[0], 1.8, s.position[1]);
      ring(s.position[0], .035, s.position[1], .33, .015, M.copper, Math.PI / 2);
      const disc = label(s.id === 'finish' ? '终章 / 手记' : s.id.startsWith('log-') ? '记录 / ' + roomById(s.room).code : s.title, 'E / INTERACT', .95, .32);
      disc.position.set(s.position[0], 2.15, s.position[1]); scene.add(disc);
      stations3D.push({ id: s.id, marker, disc });
    });
  }
  function createExterior() {
    // Terrain lies below deck level; dunes and salt traces move relative to the ship.
    terrainMaterial = material(0xb9a27d, .95, 0); const ground = box(27, -4, -95, 330, 1, 240, terrainMaterial);
    for (let i = 0; i < 32; i++) {
      const g = new T.ConeGeometry(7 + (i % 6) * 2, 3 + (i % 5) * 1.6, 5); ownGeometry.push(g);
      const dune = mesh(g, i % 3 ? M.dune : M.farDune, -110 + i * 9, -2.2, -34 - (i % 5) * 16); dune.scale.z = 1.8; dune.rotation.y = i * 1.9;
    }
    for (let i = 0; i < 45; i++) { const m = box(-100 + i * 5.1, -3.45, -12 - (i % 8) * 5.7, 2.5 + (i % 3), .02, .08, M.salt); m.rotation.y = -.15; groundMarks.push({ mesh: m, baseX: m.position.x }); }
    const sunGeo = new T.SphereGeometry(6, 20, 12); ownGeometry.push(sunGeo); const solar = mesh(sunGeo, new T.MeshBasicMaterial({ color: 0xf5d3a0 }), -45, 23, -130); ownMaterials.push(solar.material);
    if (window.LANDSHIP_MODELS && window.FLEET) {
       const shadowGeometry = new T.PlaneGeometry(1, 1); ownGeometry.push(shadowGeometry);
       const shadowMaterial = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide,
         vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
         fragmentShader: 'varying vec2 vUv; void main(){vec2 p=(vUv-0.5)*2.0;float r=length(p*vec2(1.0,1.18));float a=(1.0-smoothstep(0.2,1.0,r))*0.24;gl_FragColor=vec4(0.025,0.045,0.046,a);}' }); ownMaterials.push(shadowMaterial);

      [['LSC-05', -4, -30, .85], ['LSP-02', 37, -47, .64]].forEach(([id, x, z, scale], index) => {
        const ship = window.FLEET.ships.find(s => s.id === id); if (!ship) return;
        const model = window.LANDSHIP_MODELS.build(ship, { lod: 'low' }); model.position.set(x, -3.5, z); model.scale.setScalar(scale); scene.add(model); escorts.push({ root: model, x, z, phase: index * 2.6 });
      });
    }
    return ground;
  }
  function batchStaticGeometry() {
    // Keep moving layers and the shared-model ownership intact. All repeated
    // static primitives (furniture, hull ribs, plants) become instanced draws.
    const dynamic = new Set([
      ...steam.map(o => o.mesh), ...irrigationDrops.map(o => o.mesh),
      ...flowLights.map(o => o.mesh), ...groundMarks.map(o => o.mesh),
      ...stations3D.flatMap(o => [o.marker, o.disc]),
      ...reactorRings, ...escorts.map(o => o.root)
    ]);
    const groups = new Map(); scene.updateMatrixWorld(true);
    const traverse = object => {
      if (dynamic.has(object)) return;
      if (object.isMesh && !object.isInstancedMesh && !Array.isArray(object.material) && ['BoxGeometry', 'CylinderGeometry', 'TorusGeometry', 'SphereGeometry'].includes(object.geometry.type)) {
        const key = object.geometry.type + JSON.stringify(object.geometry.parameters) + ':' + object.material.uuid;
        if (!groups.has(key)) groups.set(key, []); groups.get(key).push(object);
      }
      object.children.slice().forEach(traverse);
    };
    traverse(scene);
    let batches = 0, parts = 0;
    groups.forEach(objects => {
      if (objects.length < 2) return;
      const combined = new T.InstancedMesh(objects[0].geometry, objects[0].material, objects.length);
      objects.forEach((object, i) => { combined.setMatrixAt(i, object.matrixWorld); object.removeFromParent(); });
      combined.computeBoundingSphere(); combined.name = 'ark-static-batch'; scene.add(combined); batches++; parts += objects.length;
    });
    movingPlants.length = 0;
    scene.userData.batching = { batches, staticParts: parts };
  }
  function batchDynamicGeometry() {
    const groups = new Map();
    [...steam, ...irrigationDrops, ...flowLights, ...groundMarks].forEach(entry => {
      const object = entry.mesh, key = object.geometry.type + JSON.stringify(object.geometry.parameters) + ':' + object.material.uuid;
      if (!groups.has(key)) groups.set(key, []); groups.get(key).push(entry);
    });
    let count = 0;
    groups.forEach(entries => {
      if (entries.length < 2) return;
      const first = entries[0].mesh, batch = new T.InstancedMesh(first.geometry, first.material, entries.length);
      batch.name = 'ark-dynamic-batch'; batch.instanceMatrix.setUsage(T.DynamicDrawUsage); batch.frustumCulled = false;
      entries.forEach(entry => entry.mesh.removeFromParent()); scene.add(batch); dynamicBatches.push({ batch, entries }); count += entries.length;
    });
    scene.userData.batching.dynamicParts = count; scene.userData.batching.dynamicBatches = dynamicBatches.length;
    updateDynamicInstances();
  }
  function updateDynamicInstances() {
    const invisible = new T.Matrix4().makeScale(0, 0, 0);
    dynamicBatches.forEach(({ batch, entries }) => {
      entries.forEach(({ mesh: object }, index) => { object.updateMatrix(); batch.setMatrixAt(index, object.visible ? object.matrix : invisible); });
      batch.instanceMatrix.needsUpdate = true;
    });
  }
  function initScene() {
    if (!T) throw new Error('本地 Three.js 未能加载');
    renderer = new T.WebGLRenderer({ canvas: $('ark-canvas'), antialias: devicePixelRatio < 2, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.45 : 1.7));
    renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.22;
    scene = new T.Scene(); scene.background = new T.Color(0xc4bd9d); scene.fog = new T.Fog(0xc4bd9d, 42, 190);
    camera = new T.PerspectiveCamera(state.fov, 1, .07, 300); camera.rotation.order = 'YXZ';
    sharedBox = boxGeo();
    const brushed = surfaceTextures('metal', 2), painted = surfaceTextures('paint', 2), grain = surfaceTextures('wood', 2), fabric = surfaceTextures('cloth', 5), earth = surfaceTextures('soil', 3), foliage = surfaceTextures('leaf');
    M = {
      ink: material(0x294446, .63, .35, painted), ivory: material(0xd8d7c2, .82, .13, painted), ceiling: material(0x818b7d, .85, .24, painted), copper: material(0xc69c70, .57, .65, brushed),
      glassReflection: material(0xe2f1dd, .12, .25, { transparent: true, opacity: .13, depthWrite: false }),
      steel: material(0xa8b3ad, .5, .8, brushed), rubber: material(0x293331, .97, .02, fabric), soil: material(0x5c4932, .98, 0, earth),
      glass: material(0xb7d7cf, .09, .18, { transparent: true, opacity: .1, side: T.DoubleSide, depthWrite: false }),
      reactorGlass: material(0x86c9c4, .12, .1, { transparent: true, opacity: .18, side: T.DoubleSide, depthWrite: false }),
      porthole: material(0x9fbbb0, .3, .4, { emissive: 0x476b63, emissiveIntensity: .25, side: T.DoubleSide }),
      floor: material(0xffffff, .85, .22, { map: floorTexture(), normalMap: painted.normalMap, roughnessMap: painted.roughnessMap, normalScale: new T.Vector2(.18, .18), side: T.DoubleSide }),
      glow: material(0xffd9a2, .4, .2, { emissive: 0xffcd83, emissiveIntensity: 1.3 }),
      blueGlow: material(0x9bddd7, .3, .2, { emissive: 0x55b7ba, emissiveIntensity: 1.4 }),
      cushion: material(0x61786a, .98, 0, fabric), leafDark: material(0x43724c, .86, 0, foliage), leafLight: material(0x94b366, .76, 0, foliage), stem: material(0x718844, .88, 0),
      water: material(0x77bdb1, .13, .3, { transparent: true, opacity: .78 }), wood: material(0xb18d63, .9, .02, grain), soup: material(0xdba454, .42, 0), paper: material(0xe4d9bd, .96, 0),
      steam: new T.MeshBasicMaterial({ color: 0xe5e8d3, transparent: true, opacity: .14, depthWrite: false }),
      dune: material(0xb49a77, .95, 0), farDune: material(0x9e9e82, .95, 0), salt: material(0xd9d0af, .98, 0)
    };
    ownMaterials.push(M.steam); lightMaterials.push(M.glow, M.blueGlow);
    worldAmbient = new T.HemisphereLight(0xe7dfbb, 0x294346, 1.55); scene.add(worldAmbient);
    sun = new T.DirectionalLight(0xffd3a0, 2.2); sun.position.set(-25, 25, -50); scene.add(sun);
    W.ROOMS.forEach(r => { createRoom(r); createRoomDetails(r); }); createConnectors(); createPromenade(); createGreenhouse(); createMess(); createEngine(); createStations(); createExterior(); batchStaticGeometry(); batchDynamicGeometry();
    sceneReady = true; applyLighting(); resize(); updateCamera(); updateHUD(); renderer.render(scene, camera);
    $('ark-canvas').addEventListener('webglcontextlost', e => { e.preventDefault(); showTextMode('三维上下文已中断。你的记录仍然保留，可以继续文字参观。'); });
  }
  function applyLighting() {
    if (!sceneReady) return;
    const night = state.night; scene.background.setHex(night ? 0x122d35 : 0xc4bd9d); scene.fog.color.copy(scene.background);
    worldAmbient.intensity = night ? .72 : 1.55; worldAmbient.color.setHex(night ? 0x7dadaf : 0xe7dfbb); sun.intensity = night ? .12 : 2.2;
    lights.forEach(o => { o.light.intensity = o.intensity * (night ? 1.2 : .85); });
    M.glow.emissiveIntensity = night ? 2.1 : 1.2; M.blueGlow.emissiveIntensity = night ? 1.9 : 1.35;
    terrainMaterial.color.setHex(night ? 0x536b6c : 0xb9a27d); renderer.toneMappingExposure = night ? 1.15 : 1.22;
  }
  function updateCamera() { if (!camera) return; camera.position.set(pos.x, 1.68, pos.z); camera.rotation.set(pos.pitch, pos.yaw, 0, 'YXZ'); if (camera.fov !== state.fov) { camera.fov = state.fov; camera.updateProjectionMatrix(); } }
  function resize() { if (!renderer || !camera) return; const rect = $('viewport').getBoundingClientRect(); if (!rect.width || !rect.height) return; renderer.setSize(rect.width, rect.height, false); camera.aspect = rect.width / rect.height; camera.updateProjectionMatrix(); }

  function renderTextRooms() {
    $('text-rooms').replaceChildren();
    W.ROOMS.forEach(r => {
      const section = document.createElement('section'); section.className = 'text-room'; section.id = 'text-' + r.id;
      const h = document.createElement('h2'); h.textContent = r.code + ' / ' + r.name;
      const description = document.createElement('p'); description.className = 'text-room-description'; description.textContent = r.description;
      section.append(h, description);
      W.STATIONS.filter(s => s.room === r.id).forEach(s => {
        const row = document.createElement('article'); row.className = 'text-station';
        const info = document.createElement('div'), title = document.createElement('h3'), p = document.createElement('p'), b = document.createElement('button'); title.textContent = s.title; p.textContent = isCollected(s.id) ? '✓ 已收入今日航行' : s.author || s.label;
        info.append(title, p); b.type = 'button'; b.dataset.interact = s.id; b.textContent = s.id === 'finish' ? '编订手记 ↗' : '阅读 / 操作 ↗';
        b.addEventListener('click', () => { state.room = r.id; visited.add(r.id); pos.x = r.spawn[0]; pos.z = r.spawn[1]; updateHUD(); save(); showStation(s.id, true); }); row.append(info, b); section.appendChild(row);
      }); $('text-rooms').appendChild(section);
    });
  }
  function showTextMode(reason) { textMode = true; stopInput(); if (document.pointerLockElement) document.exitPointerLock(); $('viewport').hidden = true; $('text-tour').hidden = false; $('fallback-reason').textContent = reason || '当前使用文字参观。四处记录与设施交互均可阅读，进度与三维模式共用。'; $('try-3d').disabled = !sceneReady; closeDialogs(); renderTextRooms(); }
  function buildMap() {
    W.ROOMS.forEach(r => {
      const row = document.createElement('div'); row.className = 'map-room-row';
      const code = document.createElement('span'), div = document.createElement('div'), h = document.createElement('h3'), p = document.createElement('p'), b = document.createElement('button');
      code.textContent = r.code; h.textContent = r.name; p.textContent = r.description; div.append(h, p); b.type = 'button'; b.textContent = '抵达 ↗'; b.addEventListener('click', () => { closeDialogs(); travel(r.id); }); row.append(code, div, b); $('map-room-list').appendChild(row);
    });
  }
  function enter(enableSound) {
    entered = true; $('briefing').close(); window.AEGIS_MUSIC?.setHostPaused(false); window.AEGIS_MUSIC?.start(); if (enableSound) audio.start(); updateHUD(); save();
    if (!textMode) $('ark-canvas').focus({ preventScroll: true });
    toast(state.records.length ? '欢迎回来 · 航行从上次的位置继续' : '欢迎登舰 · 先走近窗前的铜色记录标记');
  }
  function updateMovement(dt) {
    let forward = Number(keys.has('KeyW') || touchMoves.has('forward')) - Number(keys.has('KeyS') || touchMoves.has('back'));
    let right = Number(keys.has('KeyD') || touchMoves.has('right')) - Number(keys.has('KeyA') || touchMoves.has('left'));
    const length = Math.hypot(forward, right); if (length > 1) { forward /= length; right /= length; }
    if (keys.has('ArrowLeft')) pos.yaw += dt * 1.35; if (keys.has('ArrowRight')) pos.yaw -= dt * 1.35;
    if (keys.has('ArrowUp')) pos.pitch = Math.min(.95, pos.pitch + dt * 1.05); if (keys.has('ArrowDown')) pos.pitch = Math.max(-.95, pos.pitch - dt * 1.05);
    const sprintRequested = touchSprint || keys.has('ShiftLeft') || keys.has('ShiftRight');
    const velocity = W.movementVector(forward, right, pos.yaw, sprintRequested);
    const moved = W.move(pos, velocity.x * dt, velocity.z * dt), distance = Math.hypot(moved.x - pos.x, moved.z - pos.z), walking = distance > .0005;
    pos.x = moved.x; pos.z = moved.z; movementSpeed = dt > 0 ? distance / dt : 0; sprintActive = walking && sprintRequested;
    // Distance, rather than frame time, drives steps. Sliding against a wall
    // cannot keep producing full-speed footsteps while the player is blocked.
    footstepTimer = walking ? footstepTimer + distance : 0;
    if (walking && footstepTimer > 1.04) { audio.step(); footstepTimer %= 1.04; }
    syncSprint();
    if (movingLastFrame && !walking) save();
    movingLastFrame = walking; updateCamera(); updateHUD();
  }
  let animationTick = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (matchMedia('(pointer: coarse)').matches && now - animationTick < 30) return;
    animationTick = now;
    const dt = lastFrame ? Math.min(.05, (now - lastFrame) / 1000) : 0; lastFrame = now;
    if (document.hidden || !entered) return;
    const active = !anyDialog() && !textMode;
    if (!anyDialog()) { state.seconds += dt; saveElapsed += dt; if (saveElapsed > 4) { saveElapsed = 0; save(); } }
    audio.update(dt, active || (textMode && !anyDialog()));
    if (!sceneReady || textMode) return;
    if (active) updateMovement(dt);
    if (active && !reducedMotion) {
      animationTime += dt;
      escorts.forEach((e, i) => { e.root.position.x = e.x + Math.sin(animationTime * .08 + e.phase) * (i ? 15 : 8); e.root.position.z = e.z + Math.sin(animationTime * .065 + e.phase) * 2.7; e.root.rotation.y = Math.sin(animationTime * .08 + e.phase) * .025; window.LANDSHIP_MODELS.update(e.root, animationTime, dt, { running: true }); });
      groundMarks.forEach(o => { o.mesh.position.x = ((o.baseX + 100 - animationTime * 1.8) % 230 + 230) % 230 - 100; });
      reactorRings.forEach((g, i) => { g.rotation.y += dt * (i % 2 ? -.18 : .22); });
      flowLights.forEach(o => { o.mesh.position.x = 47 + ((animationTime * .12 + o.phase) % 1) * 14; });
      movingPlants.forEach(o => { o.group.rotation.z = Math.sin(animationTime * .55 + o.phase) * .018; });
      steam.forEach(o => { const age = (animationTime * .45 + o.phase) % 1; o.mesh.position.set(o.x + Math.sin(age * 4 + o.phase) * .09, o.y + age * .8, o.z); o.mesh.scale.setScalar(.4 + age * 1.8); });
      stations3D.forEach(o => { o.marker.rotation.y += dt * .7; o.marker.position.y = 1.8 + Math.sin(animationTime * 1.2) * .035; });
    }
    irrigationDrops.forEach(o => { o.mesh.visible = animationTime < irrigationUntil || (reducedMotion && state.actions.includes('irrigation')); if (o.mesh.visible) o.mesh.position.y = o.top - ((animationTime * .7 + o.phase) % 1) * (o.top - o.bottom); });
    steam.forEach(o => { o.mesh.visible = !reducedMotion; });
    stations3D.forEach(o => { o.disc.rotation.y = Math.atan2(camera.position.x - o.disc.position.x, camera.position.z - o.disc.position.z); });
    updateDynamicInstances(); renderer.render(scene, camera);
  }

  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeDialogs));
  dialogs.forEach(d => { d.addEventListener('close', () => { stopInput(); window.AEGIS_MUSIC?.setHostPaused(!entered || anyDialog() || document.hidden); }); d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } }); });
  document.querySelectorAll('[data-travel]').forEach(b => b.addEventListener('click', () => travel(b.dataset.travel)));
  $('enter-audio').addEventListener('click', () => enter(true)); $('enter-quiet').addEventListener('click', () => enter(false));
  $('briefing').addEventListener('cancel', e => { e.preventDefault(); enter(false); });
  $('sprint-button').addEventListener('click', () => { if (!entered || anyDialog() || textMode) return; touchSprint = !touchSprint; syncSprint(); });
  $('reader-action').addEventListener('click', collectCurrent); $('finish-journal').addEventListener('click', finishJournal);
  $('journal-open').addEventListener('click', () => openDialog('journal-dialog')); $('task-open').addEventListener('click', () => openDialog('journal-dialog'));
  $('settings-open').addEventListener('click', () => openDialog('settings-dialog')); $('fov-open').addEventListener('click', () => openDialog('settings-dialog'));
  ['map-open', 'mobile-map-open'].forEach(id => $(id).addEventListener('click', () => openDialog('map-dialog')));
  $('interact-button').addEventListener('click', () => { if (nearest) showStation(nearest.id, false); });
  $('fov-range').addEventListener('input', e => setFov(Number(e.target.value)));
  $('ark-canvas').addEventListener('wheel', e => {
    if (!entered || textMode || anyDialog() || !e.deltaY) return;
    e.preventDefault(); zoomFov(e.deltaY > 0 ? 5 : -5);
  }, { passive: false });
  $('volume-range').addEventListener('input', e => { state.volume = Number(e.target.value) / 100; syncSettings(); audio.update(0, true); save(); });
  $('lighting-button').addEventListener('click', () => { state.night = !state.night; applyLighting(); updateHUD(); save(); toast(state.night ? '夜间照明 · 生活甲板进入暖灯时段' : '日间照明 · 荒原晨光已回到窗前'); });
  $('view-reset').addEventListener('click', resetView);
  $('audio-button').addEventListener('click', () => { if (!audio.started) audio.start(); else { state.muted = !state.muted; syncSettings(); audio.update(0, true); save(); } });
  $('sound-enable').addEventListener('click', () => audio.start());
  $('mute-button').addEventListener('click', () => { state.muted = !state.muted; syncSettings(); audio.update(0, !anyDialog()); save(); });
  $('reduced-motion').addEventListener('change', e => { reducedMotion = e.target.checked; syncSettings(); });
  mediaMotion.addEventListener('change', e => { reducedMotion = e.matches; syncSettings(); });
  $('text-mode-button').addEventListener('click', () => showTextMode());
  $('try-3d').addEventListener('click', () => { if (!sceneReady) return; textMode = false; $('viewport').hidden = false; $('text-tour').hidden = true; resize(); updateCamera(); $('ark-canvas').focus(); });
  document.querySelector('.skip-link').addEventListener('click', e => { e.preventDefault(); showTextMode(); entered = true; });
  $('reset-progress').addEventListener('click', () => { $('reset-confirmation').hidden = false; $('reset-confirm').focus(); });
  $('reset-confirm').addEventListener('click', reset); $('reset-cancel').addEventListener('click', () => { $('reset-confirmation').hidden = true; });
  $('lock-button').addEventListener('click', async () => { if (!sceneReady || anyDialog()) return; try { if (document.pointerLockElement) document.exitPointerLock(); else if ($('ark-canvas').requestPointerLock) await $('ark-canvas').requestPointerLock(); else toast('此浏览器未提供鼠标锁定，请拖动画面转向'); } catch (_) { toast('鼠标锁定未被允许，可继续拖动转向'); } });
  document.addEventListener('pointerlockchange', () => { $('lock-button').textContent = document.pointerLockElement ? 'Esc 释放鼠标' : '自由鼠标视角'; stopInput(); });
  document.addEventListener('mousemove', e => { if (document.pointerLockElement === $('ark-canvas') && !anyDialog()) { pos.yaw -= e.movementX * .0025; pos.pitch = WClamp(pos.pitch - e.movementY * .0025, -.95, .95); updateCamera(); } });
  function WClamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  $('ark-canvas').addEventListener('pointerdown', e => { if (!entered || anyDialog() || document.pointerLockElement) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; $('ark-canvas').setPointerCapture(e.pointerId); $('ark-canvas').classList.add('dragging'); });
  $('ark-canvas').addEventListener('pointermove', e => { if (!drag || drag.id !== e.pointerId) return; pos.yaw -= (e.clientX - drag.x) * .004; pos.pitch = WClamp(pos.pitch - (e.clientY - drag.y) * .004, -.95, .95); drag.x = e.clientX; drag.y = e.clientY; updateCamera(); });
  const endDrag = () => { drag = null; $('ark-canvas').classList.remove('dragging'); };
  $('ark-canvas').addEventListener('pointerup', endDrag); $('ark-canvas').addEventListener('pointercancel', endDrag);
  document.querySelectorAll('[data-move]').forEach(b => {
    b.addEventListener('pointerdown', e => { e.preventDefault(); if (!entered || anyDialog()) return; b.setPointerCapture(e.pointerId); touchMoves.add(b.dataset.move); b.classList.add('active'); });
    const up = () => { touchMoves.delete(b.dataset.move); b.classList.remove('active'); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  });
  document.addEventListener('keydown', e => {
    if (!entered || anyDialog() || textMode || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyE', 'ShiftLeft', 'ShiftRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyE' && !e.repeat) { if (nearest) showStation(nearest.id, false); return; }
    keys.add(e.code); if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') syncSprint();
  });
  document.addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { sprintActive = false; syncSprint(); } }); window.addEventListener('blur', () => { stopInput(); save(); audio.update(0, false); window.AEGIS_MUSIC?.setHostPaused(true); });
  window.addEventListener('focus', () => { window.AEGIS_MUSIC?.setHostPaused(!entered || anyDialog() || document.hidden); });
  document.addEventListener('visibilitychange', () => { stopInput(); lastFrame = 0; save(); if (document.hidden && audio.context) audio.context.suspend(); else if (audio.started && audio.context) audio.context.resume().catch(() => {}); });
  window.addEventListener('pagehide', () => { stopInput(); save(); if (audio.context) audio.context.suspend(); }); window.addEventListener('resize', resize);
  window.ARK_WALK = { getState, travel, interact: id => showStation(id, textMode), reset, setFOV: setFov, zoomFOV: zoomFov, setNight: value => { state.night = !!value; applyLighting(); updateHUD(); save(); return state.night; } };

  buildMap(); renderTextRooms(); syncSettings(); syncSprint();
  try { initScene(); } catch (error) { console.warn('[Ark Walk] WebGL fallback:', error.message); showTextMode('此设备未能启动 WebGL。你可以在文字甲板阅读全部记录、操作设施并编订手记；功能与存档保持可用。'); }
  $('loading').hidden = true; $('resume-note').hidden = W.progress(state) === 0 && Math.abs(pos.x + 4.4) < .01;
  updateHUD(); save(); openDialog('briefing'); requestAnimationFrame(frame);
})();
