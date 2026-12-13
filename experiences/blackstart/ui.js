/* UI controller. All engineering decisions go through engine.dispatch(). */
(function () {
  'use strict';
  var E = window.BlackstartEngine, engine = E.create(), SCENE = window.BlackstartScene;
  var KEY = 'aegis.blackstart.v1', UIKEY = 'aegis.blackstart.preferences.v1';
  var $ = function (id) { return document.getElementById(id); };
  var panels = ['damage', 'aux', 'cooling', 'core', 'habitat', 'biosphere', 'medbay', 'archive'];
  var titles = { damage: '损管总线', aux: '应急辅机', cooling: '冷却水路', core: '双脊主堆', habitat: '居住城域', biosphere: '生物圈', medbay: '医疗节点', archive: '文明档案' };
  var chosenScenario = 'cascade', panel = 'damage', guideOn = true, soundOn = false, audio, master;
  var lastFrame = 0, lastRender = 0, lastSave = -1, lastHistory = 0, lastEventsKey = '', lastEnding = '';
  var replay = { active: false, index: 0, playing: false, elapsed: 0, wasPaused: false }, activeActions = [];
  var panelSignature = '', chartWidth = 0, chartHeight = 0, restarting = false, activeToastUntil = 0;
  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function fmt(t) { var n = Math.max(0, Math.floor(t)); return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0'); }
  function escapeHTML(value) { return String(value).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function withUnit(n, unit) { return Math.round(n) + (unit || ''); }
  function storageGet(key) { try { return localStorage.getItem(key); } catch (e) { $('storageStatus').textContent = '浏览器禁用存储 · 当前任务仍可游玩'; return null; } }
  function feedback(message, ok) {
    $('actionFeedback').textContent = message;
    $('actionFeedback').className = 'action-feedback ' + (ok ? 'success' : 'error');
    activeToastUntil = performance.now() + 10000;
  }
  function persist(manual) {
    try {
      localStorage.setItem(KEY, engine.save());
      $('storageStatus').textContent = '已存于本机 · ' + fmt(engine.getState().t) + ' / 08:00';
      if (manual) feedback('任务已保存到本机。可随时恢复，离开页面不会推进时间。', true);
      return true;
    } catch (e) {
      $('storageStatus').textContent = '无法写入本机存储';
      if (manual) feedback('浏览器无法写入本机存储；任务仍可继续。', false);
      return false;
    }
  }
  function savePreferences() {
    try { localStorage.setItem(UIKEY, JSON.stringify({ guide: guideOn, sound: soundOn })); } catch (e) { /* Current controls remain usable. */ }
  }
  function initAudio() {
    if (!soundOn) return;
    try {
      var Constructor = window.AudioContext || window.webkitAudioContext;
      if (!Constructor) { soundOn = false; updateSound(); feedback('当前浏览器不支持 WebAudio，视觉反馈保持完整。', false); return; }
      if (!audio) { audio = new Constructor(); master = audio.createGain(); master.gain.value = 0.07; master.connect(audio.destination); }
      if (audio.state === 'suspended') audio.resume().catch(function () {});
    } catch (e) { soundOn = false; updateSound(); }
  }
  function tone(kind) {
    if (!soundOn || !audio || audio.state !== 'running' || document.hidden) return;
    var now = audio.currentTime, osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(kind === 'danger' || kind === 'blocked' ? 170 : kind === 'milestone' ? 580 : 350, now);
    osc.frequency.exponentialRampToValueAtTime(kind === 'danger' || kind === 'blocked' ? 125 : 470, now + 0.12);
    gain.gain.setValueAtTime(0.001, now); gain.gain.exponentialRampToValueAtTime(0.5, now + 0.018); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain); gain.connect(master); osc.start(now); osc.stop(now + 0.23);
    osc.onended = function () { osc.disconnect(); gain.disconnect(); };
  }
  function updateSound() {
    $('soundToggle').setAttribute('aria-pressed', String(soundOn));
    $('soundToggle').setAttribute('aria-label', soundOn ? '关闭提示音' : '开启提示音');
    $('soundMark').textContent = soundOn ? '开' : '关';
    if (master) master.gain.value = soundOn ? 0.07 : 0;
    savePreferences();
  }
  function setGuide(value) {
    guideOn = value; $('guide').hidden = !value; $('guideToggle').setAttribute('aria-pressed', String(value)); $('guideMark').textContent = value ? '开' : '关'; savePreferences();
  }
  function doAction(action) {
    if (replay.active) { feedback('正在查看记录。先返回现场，才能下达工程指令。', false); return { ok: false }; }
    initAudio();
    var result = engine.dispatch(action);
    var state = engine.getState();
    if (result.ok && action.type === 'start') {
      lastEnding = ''; lastHistory = 0; lastEventsKey = ''; lastSave = -1; lastFrame = 0;
      if ($('briefingDialog').open) $('briefingDialog').close();
      if ($('endingDialog').open) $('endingDialog').close();
    }
    var message = action.type === 'pause' ? (state.paused ? '模拟已暂停；仍可操作设备。' : '模拟已继续。') :
      action.type === 'speed' ? '模拟倍率切换为 ' + state.speed + '×。' :
      state.history.length ? state.history[state.history.length - 1].text : result.message;
    feedback(result.ok ? message : result.message, result.ok);
    if (!result.ok) tone('blocked');
    panelSignature = ''; render(true);
    if (result.ok) persist(false);
    return result;
  }
  function selectPanel(id, focus) {
    if (!panels.includes(id)) return;
    panel = id; panelSignature = '';
    document.querySelectorAll('#consoleTabs button').forEach(function (b) { b.setAttribute('aria-current', String(b.dataset.panel === panel)); });
    $('consoleHeading').textContent = titles[panel]; $('consoleIndex').textContent = String(panels.indexOf(panel) + 1).padStart(2, '0') + ' / 08';
    $('selectionCaption').textContent = '已选择：' + titles[panel];
    render(true);
    if (focus && window.innerWidth <= 850) {
      $('controlConsole').scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'start' });
      $('controlConsole').focus({ preventScroll: true });
    }
  }
  function actionButton(label, action, className, pressed) {
    var i = activeActions.push(action) - 1;
    return '<button type="button" data-action="' + i + '"' + (className ? ' class="' + className + '"' : '') +
      (pressed === undefined ? '' : ' aria-pressed="' + pressed + '"') + '>' + label + '</button>';
  }
  function row(label, sub, button) {
    return '<div class="control-row"><div class="control-label"><b>' + label + '</b><small>' + sub + '</small></div>' + button + '</div>';
  }
  function progress(label, value, suffix, max) {
    return '<div class="progress-row"><div class="progress-title"><span>' + label + '</span><b data-readout="' + suffix + '">' + Math.round(value) + (max === 132 ? ' / 132 s' : '%') + '</b></div><div class="progress-track"><i data-progress="' + suffix + '" style="width:' + Math.max(0, Math.min(100, value / (max || 100) * 100)) + '%"></i></div></div>';
  }
  function panelMarkup(s) {
    activeActions = [];
    var html = '', online = s.aux.status === 'online', starting = s.aux.status === 'starting';
    if (panel === 'damage') {
      html = '<p class="panel-intro">先断开故障，再让电流回到舰内。损管作业一次一项；供电、冷却与分区开关可以并行操作。</p>';
      html += row('配电脊 A · 主母线', s.faults.includes('spine') ? '短路负载 <strong>8 MW</strong> · 隔离需 12 s' : '隔离正常 · 无故障负载', actionButton(s.faults.includes('spine') ? '隔离短路' : '已隔离 ✓', { type: 'isolate', target: 'spine' }));
      html += row('冷却支路 B · 旁路泵', s.faults.includes('coolant') ? '支路短路 · 隔离需 <strong>18 s</strong>' : '旁路泵可用 · 支路正常', actionButton(s.faults.includes('coolant') ? '隔离支路' : '线路正常', { type: 'isolate', target: 'coolant' }));
      html += row('舱体气密性', s.leak > 0 ? '正在失压 · 封堵需 <strong>28 s</strong>' : '气密正常 · 无额外氧气损失', actionButton(s.leak > 0 ? '封堵失压' : '气密正常', { type: 'seal' }));
      html += row('应急氧气 · 剩余 ' + s.canisters + ' 组', '每组补充 <strong>16%</strong> 可用氧储备', actionButton('释放氧罐', { type: 'oxygen' }));
      if (s.aux.clogged) html += row('辅机进气堵塞', '出力降至 72% · 清理 20 s', actionButton('清理进气', { type: 'clearIntake' }));
      if (s.cooling.obstructed) html += row('换热阀卡阻', '换热效率 58% · 反冲洗 24 s', actionButton('反冲洗', { type: 'flush' }));
    } else if (panel === 'aux') {
      html = '<p class="panel-intro">辅机是城市熄灯后的第一口气。强出力保住电池；经济档能留出更多燃料，但点火时需要更谨慎地分配功率。</p><div class="panel-schematic"><span>AUX—01</span><b>' + (online ? 'ONLINE' : starting ? 'STARTING' : 'STANDBY') + '</b><span>起动 32 s</span></div>';
      html += row('应急机组', online ? '在线 · 可向母线持续送电' : starting ? '正在起动 · 电池支撑控制' : '离线 · 起动至少需 8% 电池', actionButton(online || starting ? '停机' : '起动辅机', { type: 'aux', mode: online || starting ? 'stop' : 'start' }));
      html += '<p class="segmented-label">机组出力 · 可在起动前预设</p><div class="segmented">' + actionButton('经济 · 26 MW', { type: 'aux', mode: 'eco' }, '', s.aux.mode === 'eco') + actionButton('强档 · 44 MW', { type: 'aux', mode: 'boost' }, '', s.aux.mode === 'boost') + '</div>';
      html += progress('燃料储备', s.fuel, 'fuel');
      html += progress('起动序列', s.aux.progress / 32 * 100, 'aux');
      html += row('进气栅', s.aux.clogged ? '堵塞 · 出力仅剩 <strong>72%</strong>' : '通畅 · 额定出力可用', actionButton(s.aux.clogged ? '清理进气' : '进气通畅', { type: 'clearIntake' }));
      html += '<p class="control-note">经济档耗燃料 0.072%/s；强档 0.145%/s。主堆自持后可以停掉辅机，保存燃料。</p>';
    } else if (panel === 'cooling') {
      html = '<p class="panel-intro">先让水走，再让主堆发光。泵速同时改变灌注速度、耗电与换热效率；不要只盯住温度而忘记启动功率。</p>';
      html += '<p class="segmented-label">冷却泵档位</p><div class="segmented">' + actionButton('关闭', { type: 'cooling', mode: 'off' }, '', s.cooling.mode === 'off') + actionButton('低速 · 6 MW', { type: 'cooling', mode: 'eco' }, '', s.cooling.mode === 'eco') + actionButton('全速 · 12 MW', { type: 'cooling', mode: 'full' }, '', s.cooling.mode === 'full') + '</div>';
      html += progress('水路灌注 · 点火要求 ≥95%', s.cooling.prime, 'prime');
      html += row('换热阀', s.cooling.obstructed ? '卡阻 · 换热效率只剩 <strong>58%</strong>' : '水路畅通 · 换热效率正常', actionButton(s.cooling.obstructed ? '反冲洗' : '水路畅通', { type: 'flush' }));
      html += row('外排泄热阀', s.ventCooldown > 0 ? '阀门复位中 · ' + Math.ceil(s.ventCooldown) + ' s' : '温度 −15°C · 氧储备 <strong>−8%</strong>', actionButton('紧急泄热', { type: 'vent' }, 'danger'));
      html += '<p class="control-note">88°C 触发主堆保护停堆，100°C 任务失守。完整交接温度必须 ≤72°C。极夜情景灌注速度为常温的 72%。</p>';
    } else if (panel === 'core') {
      var r = s.reactor, stateName = { off: 'OFFLINE', starting: 'IGNITION', online: 'ONLINE', scrammed: 'SCRAM' }[r.status];
      html = '<p class="panel-intro">两条能源脊柱重新同步，城市才能从电池接力变成自持。点火峰值 34 MW，需要辅机、电池和已恢复的分区共同承担。</p><div class="panel-schematic"><span>TWIN—SPINE</span><b>' + stateName + '</b><span>' + Math.round(r.output) + ' MW</span></div>';
      html += row(r.status === 'starting' ? '主堆启动序列运行中' : r.status === 'online' ? '主堆已接入城市母线' : '主堆黑启动', r.status === 'online' ? '出力爬坡 · 保持冷却在线' : '隔离 / 辅机 / 冷却 95% / 两分区 / 电池 18%', actionButton(['starting', 'online'].includes(r.status) ? '保护停堆' : '开始点火', { type: 'reactor', mode: ['starting', 'online'].includes(r.status) ? 'scram' : 'ignite' }, ['starting', 'online'].includes(r.status) ? 'danger' : 'primary'));
      html += progress('预热 → 磁场同步 → 点火', r.progress, 'core', 132);
      html += '<p class="segmented-label">主堆目标出力</p><div class="segmented">' + actionButton('保守 · 62 MW', { type: 'reactor', mode: 'safe' }, '', r.mode === 'safe') + actionButton('城市 · 88 MW', { type: 'reactor', mode: 'high' }, '', r.mode === 'high') + '</div>';
      html += '<p class="segmented-label">电池瞬态母线</p><div class="segmented">' + actionButton('常规 · 28 MW', { type: 'battery', mode: 'normal' }, '', s.batteryMode === 'normal') + actionButton('脉冲 · 40 MW', { type: 'battery', mode: 'bridge' }, '', s.batteryMode === 'bridge') + '</div>';
      html += '<p class="control-note">脉冲桥接增加放电上限并额外产热；低于 12% 电量自动退出。启动阶段：36 s 预热 / 54 s 同步 / 42 s 点火。</p>';
    } else {
      var z = s.zones[panel], meta = E.zones[panel];
      var description = {
        habitat: '居住城域恢复空气循环与避难照明。生命不等于把一只断路器合上：持续供电，节点才会逐步恢复。',
        biosphere: '温室与藻类回路重新呼吸。生物圈先消耗电力建立循环，再随恢复度提升氧储备，是失压情景里的关键选择。',
        medbay: '医疗节点把应急电力交给呼吸机与伤员监护。它耗电最少、恢复较快，但仍需要稳定的母线。',
        archive: '语言、种源与迁徙记录安静地等在装甲之后。档案不参与基本生存，却决定黎明来时城市是否记得自己。'
      };
      html = '<p class="panel-intro">' + description[panel] + '</p><div class="panel-schematic"><span>' + ({ habitat: 'CITY—07', biosphere: 'ECO—09', medbay: 'MED—03', archive: 'VAULT—01' })[panel] + '</span><b>' + (z.on ? 'CONNECTED' : 'ISOLATED') + '</b><span>' + meta.power + ' MW</span></div>';
      html += row('分区断路器', z.on ? '已合闸 · 持续占用 <strong>' + meta.power + ' MW</strong>' : '断开 · 负载 0 MW', actionButton(z.on ? '卸载分区' : '合闸供电', { type: 'zone', zone: panel, on: !z.on }, z.on ? '' : 'primary'));
      html += progress((meta.life ? '生命节点恢复度 · 交接要求 ≥80%' : '档案完整度 · 完整结局要求 ≥80%'), z.health, 'zone');
      if (meta.life) html += progress('三节点连续稳定 · 目标 60 s', s.stable / 60 * 100, 'stable');
      html += '<p class="control-note">持续供电时每秒恢复 ' + meta.recover + '%；断电或欠压时每秒下降 0.22%。' + (panel === 'biosphere' ? '氧生成随节点恢复度增加。' : '') + '</p>';
      if (panel === 'archive') html += '<p class="control-note">可以在点火前卸载档案，把功率交给生命与主堆；主堆在线后再恢复它，仍有机会获得完整结局。</p>';
    }
    return html;
  }
  function getPanelSignature(s) {
    return [panel, s.status, s.faults.join(), !!s.leak, s.aux.status, s.aux.mode, s.aux.clogged, s.cooling.mode, s.cooling.obstructed,
      s.reactor.status, s.reactor.mode, s.batteryMode, s.canisters, !!s.maintenance,
      Object.keys(s.zones).map(function (k) { return s.zones[k].on; }).join(), s.ventCooldown > 0].join('|');
  }
  function renderPanel(s) {
    var sig = getPanelSignature(s);
    if (sig !== panelSignature) {
      // Preserve keyboard focus when an operation changes the panel's controls.
      var focused = document.activeElement, focusAction = null;
      if (focused && focused.dataset.action !== undefined) focusAction = activeActions[Number(focused.dataset.action)];
      $('panelContent').innerHTML = panelMarkup(s); panelSignature = sig;
      if (focusAction) {
        var match = activeActions.findIndex(function (a) { return a.type === focusAction.type && a.zone === focusAction.zone && a.target === focusAction.target; });
        var next = $('panelContent').querySelector('[data-action="' + match + '"]'); if (next) next.focus({ preventScroll: true });
      }
    }
    var values = { fuel: s.fuel, aux: s.aux.progress / 32 * 100, prime: s.cooling.prime, core: s.reactor.progress, zone: s.zones[panel] ? s.zones[panel].health : 0, stable: Math.min(100, s.stable / 60 * 100) };
    Object.keys(values).forEach(function (k) {
      var readout = $('panelContent').querySelector('[data-readout="' + k + '"]'), bar = $('panelContent').querySelector('[data-progress="' + k + '"]');
      if (readout) readout.textContent = k === 'core' ? Math.round(values[k]) + ' / 132 s' : k === 'stable' ? Math.min(100, Math.round(values[k])) + '% · ' + Math.floor(s.stable) + ' / 60 s' : Math.round(values[k]) + '%';
      if (bar) bar.style.width = Math.min(100, values[k] / (k === 'core' ? 132 : 100) * 100) + '%';
    });
    $('panelContent').querySelectorAll('[data-action]').forEach(function (button) {
      var a = activeActions[Number(button.dataset.action)], blocked = replay.active ? '正在回放，先返回现场。' : engine.reason(a);
      button.classList.toggle('is-blocked', !!blocked); button.title = blocked || '执行此操作';
      // Intentionally keep interlocked buttons clickable so users receive the exact engineering reason.
      button.setAttribute('aria-description', blocked || '');
    });
    if (s.maintenance && !replay.active && performance.now() > activeToastUntil) {
      $('actionFeedback').textContent = s.maintenance.title + ' · 剩余 ' + Math.ceil(s.maintenance.remaining) + ' 秒。可同时操作电气系统。';
      $('actionFeedback').className = 'action-feedback success';
    }
  }
  function displayState(live) {
    if (!replay.active || !live.samples.length) return live;
    var snap = live.samples[Math.min(replay.index, live.samples.length - 1)];
    return Object.assign({}, live, snap);
  }
  function renderMeters(s) {
    $('batteryValue').textContent = Math.round(s.battery); $('heatValue').textContent = Math.round(s.heat); $('oxygenValue').textContent = Math.round(s.oxygen);
    $('powerValue').textContent = Math.round(s.generation); $('powerLoad').textContent = '/ ' + Math.round(s.load) + ' 负载';
    $('batteryBar').style.width = s.battery + '%'; $('heatBar').style.width = Math.min(100, s.heat) + '%'; $('oxygenBar').style.width = s.oxygen + '%';
    var rate = s.generation - s.load;
    $('batteryRate').textContent = s.status === 'briefing' ? '待机' : rate >= 0 ? '回充 +' + Math.min(10, Math.round(rate)) + ' MW' : '放电 ' + Math.round(rate) + ' MW';
    $('powerReserve').textContent = s.supply < 0.98 ? '欠压 · 自动卸载' : rate < 0 ? '电池接力' : '母线自持';
    var margin = s.margin === undefined ? s.generation + (s.battery > 0 ? 28 : 0) - s.load : s.margin;
    $('powerMargin').textContent = '备用 ' + (margin >= 0 ? '+' : '') + Math.round(margin) + ' MW';
    [['batteryMeter', s.battery < 30, s.battery < 15], ['heatMeter', s.heat > 72, s.heat > 85], ['oxygenMeter', s.oxygen < 55, s.oxygen < 30], ['powerMeter', rate < 0, s.supply < 0.98]].forEach(function (a) {
      $(a[0]).classList.toggle('is-warning', a[1]); $(a[0]).classList.toggle('is-danger', a[2]);
    });
  }
  function renderEvents(s) {
    var cutoff = replay.active ? s.t : Infinity;
    var rows = engine.getState().history.filter(function (r) { return r.t <= cutoff; });
    var key = rows.length + ':' + (rows.length ? rows[rows.length - 1].text : '') + ':' + replay.active;
    if (key === lastEventsKey) return;
    lastEventsKey = key;
    $('eventCount').textContent = String(rows.length).padStart(3, '0');
    $('eventLog').innerHTML = (rows.length ? rows.slice(-30).reverse().map(function (r) {
      return '<li class="' + escapeHTML(r.kind) + '"><time>' + fmt(r.t) + '</time><span>' + escapeHTML(r.text) + '</span></li>';
    }).join('') : '<li><time>00:00</time><span>等待应急指挥权移交。所有动作与故障将记录于此。</span></li>');
  }
  function render(force) {
    var live = engine.getState(), s = displayState(live);
    renderMeters(s);
    $('clock').textContent = replay.active ? fmt(s.t) : fmt(E.duration - live.t);
    $('clockLabel').textContent = replay.active ? '记录回放时刻' : '交接倒计时';
    $('missionStatus').textContent = replay.active ? '正在查看历史采样，现场已冻结' : live.status === 'briefing' ? '等待指挥权移交' : live.status === 'ended' ? live.ending.title : live.paused ? '模拟已暂停 · 仍可下达操作' : live.maintenance ? live.maintenance.title + ' · ' + Math.ceil(live.maintenance.remaining) + ' s' : live.stable >= 60 ? '生命交接就绪 · 维持至 08:00' : E.scenarios.find(function (c) { return c.id === live.scenario; }).name + ' · ' + live.speed + '×';
    $('pauseButton').innerHTML = live.paused ? '▶ <span>继续</span>' : 'Ⅱ <span>暂停</span>';
    $('pauseButton').setAttribute('aria-label', live.paused ? '继续模拟' : '暂停模拟');
    document.querySelectorAll('[data-speed]').forEach(function (b) { b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === live.speed)); });
    var current = false;
    document.querySelectorAll('[data-stage]').forEach(function (li) { var done = s.milestones[li.dataset.stage]; li.classList.toggle('is-done', done); li.classList.toggle('is-current', !done && !current); if (!done) current = true; });
    if (replay.active) {
      $('replayRange').max = Math.max(0, live.samples.length - 1); $('replayRange').value = replay.index;
      $('replayTime').textContent = fmt(s.t); $('timelineMode').textContent = '回放 · ' + fmt(s.t);
      $('replayDescription').textContent = fmt(s.t) + ' · 发电 ' + Math.round(s.generation) + ' / 负载 ' + Math.round(s.load) + ' MW · 主堆' + ({ off: '离线', starting: '点火中', online: '在线', scrammed: '保护停堆' })[s.reactor.status] + ' · 生命稳定 ' + Math.floor(s.stable) + ' 秒';
    } else $('timelineMode').textContent = '实时记录 · 每 2 秒采样';
    renderPanel(s); renderEvents(s);
    var g = engine.guide(); $('guideTitle').textContent = g.title; $('guideText').textContent = g.text;
    window.AEGIS_MUSIC?.setHostPaused(document.hidden || (live.status === 'running' && live.paused && !replay.active));
    SCENE.update(s, panel); SCENE.render(); drawChart(live, s);
    if (!replay.active && live.history.length > lastHistory) {
      var newRows = live.history.slice(lastHistory);
      var alertRow = newRows.find(function (r) { return ['warning', 'danger', 'milestone', 'success'].includes(r.kind); });
      if (alertRow) tone(alertRow.kind); lastHistory = live.history.length;
    }
    if (live.status === 'ended' && !replay.active && live.ending.code !== lastEnding) {
      lastEnding = live.ending.code; persist(false); showEnding(live);
    }
    if (live.status === 'running' && Math.floor(live.t / 8) !== lastSave) { lastSave = Math.floor(live.t / 8); persist(false); }
  }
  function drawChart(live, view) {
    var canvas = $('timelineCanvas'), box = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (!box.width || !box.height) return;
    var width = Math.round(box.width), height = Math.round(box.height);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) { canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr); }
    var ctx = canvas.getContext('2d'); if (!ctx) return;
    chartWidth = width; chartHeight = height;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, width, height);
    var left = 25, right = width - 9, top = 12, bottom = height - 22;
    ctx.font = '8px Consolas, monospace'; ctx.strokeStyle = '#34503e'; ctx.lineWidth = 0.5; ctx.fillStyle = '#738d77';
    [0, 50, 100].forEach(function (v) { var y = bottom - v / 110 * (bottom - top); ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke(); ctx.fillText(String(v), 0, y + 3); });
    for (var i = 0; i <= 8; i += 2) { var x = left + i / 8 * (right - left); ctx.fillText(String(i).padStart(2, '0') + ':00', Math.min(right - 25, x - 8), height - 6); }
    var samples = live.samples;
    [['battery', '#abe6d2'], ['heat', '#ca9972'], ['oxygen', '#9ba6de']].forEach(function (series) {
      ctx.beginPath(); ctx.strokeStyle = series[1]; ctx.lineWidth = 1.4;
      samples.forEach(function (p, i) { var x = left + p.t / E.duration * (right - left), y = bottom - p[series[0]] / 110 * (bottom - top); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.stroke();
    });
    live.history.filter(function (e) { return e.kind === 'warning' || e.kind === 'milestone'; }).forEach(function (e) {
      var x = left + e.t / E.duration * (right - left); ctx.fillStyle = e.kind === 'warning' ? '#e38871' : '#55775d'; ctx.fillRect(x, top - 5, 2, 3);
    });
    var cursorX = left + view.t / E.duration * (right - left);
    ctx.setLineDash([3, 4]); ctx.strokeStyle = replay.active ? '#ca9972' : '#91b89866'; ctx.beginPath(); ctx.moveTo(cursorX, top); ctx.lineTo(cursorX, bottom); ctx.stroke(); ctx.setLineDash([]);
  }
  function enterReplay() {
    var s = engine.getState();
    if (!s.samples.length) { feedback('任务开始后才有时间线可供回放。', false); return; }
    replay.wasPaused = s.paused;
    if (s.status === 'running' && !s.paused) engine.dispatch({ type: 'pause', value: true });
    replay.active = true; replay.playing = false; replay.index = s.samples.length - 1; replay.elapsed = 0;
    $('replayControls').hidden = false; $('replayToggle').setAttribute('aria-pressed', 'true'); document.body.classList.add('replay-active');
    panelSignature = ''; render(true);
  }
  function exitReplay() {
    if (!replay.active) return;
    replay.active = false; replay.playing = false; $('replayControls').hidden = true; $('replayPlay').textContent = '播放';
    $('replayToggle').setAttribute('aria-pressed', 'false'); document.body.classList.remove('replay-active');
    var s = engine.getState(); if (s.status === 'running' && !replay.wasPaused) engine.dispatch({ type: 'pause', value: false });
    $('replayDescription').textContent = '回放会暂停现场，可查看每个采样点的资源、舱段恢复与此前发生的事件。';
    panelSignature = ''; lastFrame = 0; render(true);
  }
  function showBriefing(isRestart) {
    restarting = !!isRestart; var s = engine.getState();
    if (s.status === 'running' && !s.paused) engine.dispatch({ type: 'pause', value: true });
    $('resumeButton').hidden = !storageGet(KEY);
    if (!$('briefingDialog').open) $('briefingDialog').showModal();
  }
  function start() {
    if (replay.active) exitReplay();
    engine.reset(chosenScenario); lastEnding = ''; lastHistory = 0; lastEventsKey = ''; lastSave = -1; panelSignature = '';
    engine.dispatch({ type: 'start', scenario: chosenScenario });
    $('briefingDialog').close(); if ($('endingDialog').open) $('endingDialog').close();
    selectPanel('damage'); feedback('指挥权已移交。先隔离短路；可以暂停思考，也可以调高倍率。', true);
    initAudio(); window.AEGIS_MUSIC?.start(); lastFrame = 0; persist(false); render(true);
  }
  function restore() {
    var raw = storageGet(KEY);
    if (!raw) { feedback('本机尚无可恢复的任务。', false); return; }
    if (replay.active) exitReplay();
    var result = engine.load(raw);
    if (!result.ok) { feedback(result.message, false); $('resumeButton').textContent = '存档损坏 · 请重新接管'; return; }
    chosenScenario = engine.getState().scenario;
    if ($('briefingDialog').open) $('briefingDialog').close();
    if ($('endingDialog').open) $('endingDialog').close();
    lastHistory = engine.getState().history.length; lastEnding = ''; lastFrame = 0; panelSignature = ''; lastEventsKey = '';
    feedback(result.message + (engine.getState().paused ? '当前为暂停状态，可继续模拟。' : ''), true); render(true);
  }
  function showEnding(s) {
    $('endingTitle').textContent = s.ending.title; $('endingText').textContent = s.ending.text;
    $('endingCode').textContent = ({ dawn: 'DAWN / FULL CIVILISATION', renewal: 'RENEWAL / LIFE RESTORED', ember: 'EMBER / PARTIAL RECOVERY', thermal: 'THERMAL FAILURE', oxygen: 'LIFE SUPPORT LOST', dark: 'TOTAL BLACKOUT', timeout: 'HANDOVER WINDOW CLOSED' })[s.ending.code];
    $('endingSeal').textContent = String(s.ending.score).padStart(2, '0');
    $('endingMetrics').innerHTML = [['评分 / 100', s.ending.score], ['剩余电池', Math.round(s.battery) + '%'], ['可用氧量', Math.round(s.oxygen) + '%'], ['保护停堆', s.reactor.scrams]].map(function (x) { return '<div><b>' + x[1] + '</b><span>' + x[0] + '</span></div>'; }).join('');
    if (!$('endingDialog').open && !$('briefingDialog').open) $('endingDialog').showModal();
  }
  function frame(timestamp) {
    var dt = lastFrame ? Math.min(0.15, (timestamp - lastFrame) / 1000) : 0; lastFrame = timestamp;
    if (!document.hidden) {
      if (replay.active && replay.playing) {
        replay.elapsed += dt;
        if (replay.elapsed >= 0.11) {
          replay.elapsed = 0; replay.index += reduce.matches ? 2 : 1;
          if (replay.index >= engine.getState().samples.length - 1) { replay.index = engine.getState().samples.length - 1; replay.playing = false; $('replayPlay').textContent = '重播'; }
          render(true);
        }
      } else {
        var s = engine.getState(true);
        if (!replay.active && !$('briefingDialog').open && !$('helpDialog').open) engine.step(dt * s.speed, true);
        if (timestamp - lastRender > (reduce.matches ? 350 : 180)) { render(false); lastRender = timestamp; }
        SCENE.render();
      }
    }
    requestAnimationFrame(frame);
  }
  function initialise() {
    var prefs; try { prefs = JSON.parse(storageGet(UIKEY) || '{}'); } catch (e) { prefs = {}; }
    guideOn = prefs.guide !== false; soundOn = prefs.sound === true;
    setGuide(guideOn); updateSound();
    $('scenarioChoices').innerHTML = '<legend>选择本次应急情景</legend>' + E.scenarios.map(function (s, i) {
      return '<label class="scenario-choice"><input type="radio" name="scenario" value="' + s.id + '"' + (i === 0 ? ' checked' : '') + '><span class="scenario-title"><b>' + s.name + '</b><small>' + s.code + '</small></span><span class="scenario-desc">' + s.description + '</span></label>';
    }).join('');
    $('scenarioChoices').addEventListener('change', function (e) { if (e.target.name === 'scenario') chosenScenario = e.target.value; });
    $('consoleTabs').innerHTML = panels.map(function (p) { return '<button type="button" data-panel="' + p + '" aria-current="' + (panel === p) + '">' + titles[p].replace('总线', '').replace('应急', '').replace('水路', '').replace('双脊', '').replace('城域', '').replace('节点', '').replace('文明', '') + '</button>'; }).join('');
    $('consoleTabs').addEventListener('click', function (e) { var b = e.target.closest('[data-panel]'); if (b) selectPanel(b.dataset.panel); });
    $('panelContent').addEventListener('click', function (e) { var b = e.target.closest('[data-action]'); if (b) doAction(activeActions[Number(b.dataset.action)]); });
    SCENE.init(function (p) { selectPanel(p, true); });
    $('view3D').addEventListener('click', function () { SCENE.setView(true); }); $('viewSchematic').addEventListener('click', function () { SCENE.setView(false); });
    $('startButton').addEventListener('click', start); $('resumeButton').addEventListener('click', restore);
    $('pauseButton').addEventListener('click', function () { if (replay.active) exitReplay(); else doAction({ type: 'pause' }); });
    document.querySelectorAll('[data-speed]').forEach(function (b) { b.addEventListener('click', function () { doAction({ type: 'speed', value: Number(b.dataset.speed) }); }); });
    $('saveButton').addEventListener('click', function () { persist(true); }); $('loadButton').addEventListener('click', restore);
    $('restartButton').addEventListener('click', function () { showBriefing(true); });
    $('soundToggle').addEventListener('click', function () { soundOn = !soundOn; updateSound(); initAudio(); if (soundOn) tone('action'); });
    $('guideToggle').addEventListener('click', function () { setGuide(!guideOn); });
    $('followGuide').addEventListener('click', function () { selectPanel(engine.guide().panel); });
    $('helpButton').addEventListener('click', function () { $('helpDialog').showModal(); });
    $('replayToggle').addEventListener('click', function () { if (replay.active) exitReplay(); else enterReplay(); });
    $('replayExit').addEventListener('click', exitReplay);
    $('replayRange').addEventListener('input', function (e) { replay.index = Number(e.target.value); replay.playing = false; $('replayPlay').textContent = '播放'; panelSignature = ''; render(true); });
    $('replayPlay').addEventListener('click', function () {
      if (replay.index >= engine.getState().samples.length - 1) replay.index = 0;
      replay.playing = !replay.playing; $('replayPlay').textContent = replay.playing ? '暂停' : '播放';
    });
    $('endingReplay').addEventListener('click', function () { $('endingDialog').close(); enterReplay(); $('timelineCanvas').scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'center' }); });
    $('endingRestart').addEventListener('click', function () { $('endingDialog').close(); showBriefing(true); });
    $('briefingDialog').addEventListener('close', function () { lastFrame = 0; render(true); });
    $('helpDialog').addEventListener('close', function () { lastFrame = 0; });
    document.addEventListener('visibilitychange', function () {
      lastFrame = 0;
      if (document.hidden) { if (engine.getState().status !== 'briefing') persist(false); if (audio && audio.state === 'running') audio.suspend().catch(function () {}); }
      else { if (soundOn && audio) initAudio(); render(true); }
    });
    window.addEventListener('pagehide', function () { if (engine.getState().status !== 'briefing') persist(false); });
    window.addEventListener('resize', function () { SCENE.resize(); render(true); });
    document.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName) || e.target.closest('dialog[open]')) return;
      if (e.key === ' ') { e.preventDefault(); if (replay.active) exitReplay(); else doAction({ type: 'pause' }); }
      else if (/^[1-8]$/.test(e.key)) { e.preventDefault(); selectPanel(panels[Number(e.key) - 1]); }
      else if (e.key.toLowerCase() === 'h') setGuide(!guideOn);
      else if (e.key.toLowerCase() === 'm') { soundOn = !soundOn; updateSound(); initAudio(); }
    });
    // Public API always describes the live simulation; replay never changes stored engineering state.
    window.BLACKSTART = {
      version: E.version, storageKey: KEY,
      getState: engine.getState,
      dispatch: function (action) { return doAction(action); },
      step: function (dt) { var s = engine.step(dt); render(true); return s; },
      reset: function (scenario) { exitReplay(); engine.reset(scenario); chosenScenario = engine.getState().scenario; lastEnding = ''; lastHistory = 0; lastSave = -1; lastEventsKey = ''; panelSignature = ''; render(true); return engine.getState(); },
      save: function () { persist(false); return engine.save(); },
      load: function (value) {
        if (replay.active) exitReplay();
        var result = engine.load(value === undefined ? storageGet(KEY) : value);
        if (result.ok) {
          if ($('briefingDialog').open) $('briefingDialog').close();
          if ($('endingDialog').open) $('endingDialog').close();
          lastEnding = ''; lastEventsKey = ''; lastSave = -1;
        }
        panelSignature = ''; lastFrame = 0; lastHistory = engine.getState().history.length; render(true); return result;
      },
      guide: engine.guide,
      select: selectPanel,
      replay: function (index) { if (!replay.active) enterReplay(); if (typeof index === 'number') replay.index = Math.max(0, Math.min(engine.getState().samples.length - 1, Math.round(index))); render(true); },
      exitReplay: exitReplay,
      setView: SCENE.setView
    };
    render(true); showBriefing(false); requestAnimationFrame(frame);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialise); else initialise();
})();
