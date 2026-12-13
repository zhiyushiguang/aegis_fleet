/* GAIA BLACKSTART · deterministic, DOM-free simulation. No dependencies. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BlackstartEngine = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var VERSION = 1, QUANTUM = 0.25, DURATION = 480;
  var ZONES = {
    habitat: { name: '居住城域', power: 12, recover: 0.52, life: true },
    biosphere: { name: '生物圈', power: 14, recover: 0.56, life: true },
    medbay: { name: '医疗节点', power: 8, recover: 0.64, life: true },
    archive: { name: '文明档案', power: 6, recover: 0.45, life: false }
  };
  var SCENARIOS = [
    { id: 'cascade', name: '配电脊崩溃', code: '01 / CASCADE', level: '标准',
      description: '夜航中断，配电脊短路。隔离故障，在辅机与电池之间重建城市的第一束光。',
      battery: 84, heat: 48, oxygen: 84, fuel: 92, faults: ['spine'], leak: 0, cold: 1,
      events: [{ t: 168, kind: 'intake' }, { t: 304, kind: 'valve' }] },
    { id: 'cold', name: '极夜冷停堆', code: '02 / DEEP COLD', level: '能源紧张',
      description: '低温拖慢水路灌注，电池只剩六成。氧气尚足，但每一次过早合闸都有代价。',
      battery: 62, heat: 34, oxygen: 90, fuel: 100, faults: ['coolant'], leak: 0, cold: 0.72,
      events: [{ t: 145, kind: 'intake' }, { t: 290, kind: 'leak' }] },
    { id: 'breach', name: '生态舱失压', code: '03 / BREACH', level: '生命优先',
      description: '氧气正在逸散，热量仍困在堆舱。损管封堵与供电可以并行，先让生命系统呼吸。',
      battery: 92, heat: 56, oxygen: 64, fuel: 84, faults: ['spine'], leak: 0.085, cold: 1,
      events: [{ t: 160, kind: 'valve' }, { t: 286, kind: 'intake' }] }
  ];
  var clamp = function (n, min, max) { return Math.max(min, Math.min(max, n)); };
  var clone = function (value) { return JSON.parse(JSON.stringify(value)); };
  var finite = function (n) { return typeof n === 'number' && Number.isFinite(n); };
  var round = function (n) { return Math.round(n * 100) / 100; };
  var scenarioOf = function (id) { return SCENARIOS.find(function (x) { return x.id === id; }) || SCENARIOS[0]; };
  var faultName = function (id) { return id === 'spine' ? '配电脊 A' : '冷却泵支路 B'; };
  function fresh(id) {
    var c = scenarioOf(id), zones = {};
    Object.keys(ZONES).forEach(function (key) { zones[key] = { on: false, health: 0 }; });
    return {
      version: VERSION, scenario: c.id, status: 'briefing', t: 0, duration: DURATION,
      paused: false, speed: 1, battery: c.battery, heat: c.heat, oxygen: c.oxygen,
      fuel: c.fuel, faults: c.faults.slice(), leak: c.leak, batteryMode: 'normal',
      aux: { status: 'off', mode: 'eco', progress: 0, clogged: false },
      cooling: { mode: 'off', prime: 0, obstructed: false },
      reactor: { status: 'off', progress: 0, output: 0, mode: 'safe', scrams: 0 },
      zones: zones, maintenance: null, canisters: 2, ventCooldown: 0,
      generation: 0, load: 4, margin: 0, batteryRate: 0, supply: 1, deficit: 0,
      stable: 0, blackout: 0, brownout: 0, maxHeat: c.heat, minOxygen: c.oxygen,
      eventsFired: [], history: [], actions: [], samples: [],
      milestones: { isolated: false, emergency: false, cooling: false, zones: false, reactor: false, life: false },
      ending: null, lastResult: null
    };
  }
  function create(options) {
    options = options || {};
    var s = fresh(options.scenario), accumulator = 0;
    function log(kind, text) {
      s.history.push({ t: round(s.t), kind: kind, text: text });
      if (s.history.length > 240) s.history.shift();
    }
    function record(action) {
      s.actions.push({ t: round(s.t), action: clone(action) });
      if (s.actions.length > 600) s.actions.shift();
    }
    function counts() {
      return Object.keys(ZONES).filter(function (k) { return s.zones[k].on; }).length;
    }
    function maxDischarge() {
      if (s.battery <= 0) return 0;
      var nominal = s.batteryMode === 'bridge' ? 40 : 28;
      return nominal * Math.min(1, s.battery / 8);
    }
    function auxOutput() {
      return s.aux.status === 'online' && s.fuel > 0 ?
        (s.aux.mode === 'boost' ? 44 : 26) * (s.aux.clogged ? 0.72 : 1) : 0;
    }
    function coreDraw(progress) { return progress < 36 ? 22 : progress < 90 ? 34 : 26; }
    function demand() {
      var value = 4;
      Object.keys(ZONES).forEach(function (k) { if (s.zones[k].on) value += ZONES[k].power; });
      if (s.cooling.mode !== 'off') value += s.cooling.mode === 'full' ? 12 : 6;
      if (s.aux.status === 'starting') value += 6;
      if (s.reactor.status === 'starting') value += coreDraw(s.reactor.progress);
      if (s.reactor.status === 'online') value += 8;
      if (s.faults.length) value += s.faults.length * 8;
      return value;
    }
    function updatePower() {
      s.generation = auxOutput() + s.reactor.output;
      s.load = demand();
      s.margin = s.generation + maxDischarge() - s.load;
      s.deficit = Math.max(0, -s.margin);
      s.supply = s.load > 0 ? Math.min(1, (s.generation + maxDischarge()) / s.load) : 1;
      var net = s.generation - s.load;
      s.batteryRate = net >= 0 ? Math.min(10, net) : Math.max(-maxDischarge(), net);
    }
    function reason(a) {
      if (!a || typeof a.type !== 'string') return '操作格式无效。';
      if (a.type === 'start') return s.status !== 'briefing' ? '任务已开始；重开可选择新情景。' : '';
      if (a.type === 'pause' || a.type === 'speed') {
        if (s.status !== 'running') return '任务尚未运行。';
        if (a.type === 'speed' && ![1, 2, 4].includes(a.value)) return '倍率仅支持 1、2、4。';
        return '';
      }
      if (s.status !== 'running') return s.status === 'briefing' ? '请先选择情景并接管指挥。' : '本次任务已结算；可以回放或重开。';
      if (a.type === 'isolate') {
        if (!['spine', 'coolant'].includes(a.target)) return '未知配电支路。';
        if (!s.faults.includes(a.target)) return '该支路已安全隔离。';
        if (s.maintenance) return '损管通道正在作业，可同时操作其他电气系统。';
      } else if (a.type === 'seal') {
        if (s.leak === 0) return '舱体气密性正常，无需封堵。';
        if (s.maintenance) return '损管通道正在作业。';
      } else if (a.type === 'clearIntake') {
        if (!s.aux.clogged) return '辅机进气通畅。';
        if (s.maintenance) return '损管通道正在作业。';
      } else if (a.type === 'flush') {
        if (!s.cooling.obstructed) return '冷却水路通畅。';
        if (s.cooling.mode === 'off' || s.cooling.prime < 25) return '先启动冷却泵并建立至少 25% 水路。';
        if (s.maintenance) return '损管通道正在作业。';
      } else if (a.type === 'aux') {
        if (!['start', 'stop', 'eco', 'boost'].includes(a.mode)) return '未知辅机指令。';
        if (a.mode === 'start') {
          if (s.aux.status !== 'off') return '辅机已启动。';
          if (s.faults.length) return '先隔离所有短路支路，避免向故障母线送电。';
          if (s.battery < 8) return '辅机起动需要至少 8% 电池。';
          if (s.fuel <= 0) return '辅机燃料已耗尽。';
        }
        if (a.mode === 'stop' && s.aux.status === 'off') return '辅机已经停机。';
        if (['eco', 'boost'].includes(a.mode) && s.aux.mode === a.mode) return '当前已是此出力档位。';
      } else if (a.type === 'cooling') {
        if (!['off', 'eco', 'full'].includes(a.mode)) return '未知冷却档位。';
        if (s.cooling.mode === a.mode) return '当前已是此冷却档位。';
        if (a.mode !== 'off' && s.faults.includes('coolant')) return '冷却泵支路 B 短路；先隔离，再走旁路泵。';
      } else if (a.type === 'zone') {
        if (!ZONES[a.zone]) return '未知分区。';
        if (typeof a.on !== 'boolean') return '分区指令需要 on 布尔值。';
        if (s.zones[a.zone].on === a.on) return a.on ? '分区已合闸。' : '分区已卸载。';
        if (a.on && s.faults.length) return '先隔离短路，分区断路器才能合闸。';
      } else if (a.type === 'battery') {
        if (!['normal', 'bridge'].includes(a.mode)) return '未知电池模式。';
        if (s.batteryMode === a.mode) return '当前已是此电池模式。';
        if (a.mode === 'bridge' && s.battery < 20) return '脉冲桥接需要至少 20% 电池。';
      } else if (a.type === 'reactor') {
        if (a.mode === 'ignite') {
          if (!['off', 'scrammed'].includes(s.reactor.status)) return '主堆已处于启动或运行状态。';
          if (s.faults.length) return '主堆联锁：先隔离所有短路支路。';
          if (s.aux.status !== 'online') return '主堆联锁：应急辅机必须在线。';
          if (s.cooling.mode === 'off' || s.cooling.prime < 95) return '主堆联锁：冷却水路灌注必须达到 95%。';
          if (s.heat > 62) return '主堆联锁：舱温须降至 62°C 以下。';
          if (counts() < 2 || !['habitat', 'medbay', 'biosphere'].some(function (k) { return s.zones[k].on; })) return '主堆联锁：先恢复至少两个分区，其中一个须为生命分区。';
          if (s.battery < 18) return '主堆联锁：需要 18% 电池作瞬态备用。';
          if (s.generation + maxDischarge() < demand() + 34) return '主堆联锁：启动峰值需要额外 34 MW。提高辅机出力、启用脉冲桥接，或卸载非必要分区。';
        } else if (a.mode === 'scram') {
          if (!['starting', 'online'].includes(s.reactor.status)) return '主堆没有运行。';
        } else if (['safe', 'high'].includes(a.mode)) {
          if (s.reactor.mode === a.mode) return '当前已是此主堆出力。';
        } else return '未知主堆指令。';
      } else if (a.type === 'oxygen') {
        if (s.canisters <= 0) return '两组应急氧罐已经用尽。';
        if (s.oxygen > 84) return '当前氧量充足，请保留应急氧罐。';
      } else if (a.type === 'vent') {
        if (s.ventCooldown > 0) return '泄热阀正在复位，请等待。';
        if (s.oxygen < 22) return '泄热将损失 8% 氧气，当前氧量不足。';
        if (s.heat < 43) return '当前没有紧急泄热的必要。';
      } else return '未知操作类型。';
      return '';
    }
    function maintenance(kind, target, total, title) {
      s.maintenance = { kind: kind, target: target || '', remaining: total, total: total, title: title };
      log('action', title + '，损管通道占用 ' + total + ' 秒。');
    }
    function scram(text) {
      s.reactor.status = 'scrammed'; s.reactor.progress = 0; s.reactor.output = 0;
      s.reactor.scrams++; s.stable = 0;
      log('danger', text + '；主堆保护停堆。修复供电与冷却后可以重新点火。');
    }
    function dispatch(action) {
      var a = action && clone(action), blocked = reason(a);
      if (blocked) {
        s.lastResult = { ok: false, message: blocked, t: s.t };
        // Repeatedly asking for a button's availability is side-effect free; dispatch is an explicit attempt.
        log('blocked', blocked);
        return clone(s.lastResult);
      }
      if (a.type === 'start') {
        s = fresh(a.scenario || s.scenario); accumulator = 0; s.status = 'running';
        log('mission', '指挥权已移交。黑启动交接窗：08:00。先隔离短路，恢复辅机与冷却。');
        if (s.leak) log('warning', '失压报警：每秒额外逸失 ' + round(s.leak) + '% 氧气；可在损管面板封堵。');
      } else if (a.type === 'pause') {
        s.paused = typeof a.value === 'boolean' ? a.value : !s.paused;
      } else if (a.type === 'speed') { s.speed = a.value;
      } else if (a.type === 'isolate') { maintenance('isolate', a.target, a.target === 'spine' ? 12 : 18, '隔离' + faultName(a.target));
      } else if (a.type === 'seal') { maintenance('seal', '', 28, '封堵失压舱段');
      } else if (a.type === 'clearIntake') { maintenance('clearIntake', '', 20, '清理辅机进气栅');
      } else if (a.type === 'flush') { maintenance('flush', '', 24, '反冲洗冷却水路');
      } else if (a.type === 'aux') {
        if (a.mode === 'start') { s.aux.status = 'starting'; s.aux.progress = 0; log('action', '辅机开始起动，32 秒后接入应急母线。'); }
        else if (a.mode === 'stop') { s.aux.status = 'off'; s.aux.progress = 0; log('action', '应急辅机停机，燃料消耗停止。'); }
        else { s.aux.mode = a.mode; log('action', '辅机切换为' + (a.mode === 'eco' ? '经济档 · 26 MW' : '强出力 · 44 MW') + '。'); }
      } else if (a.type === 'cooling') {
        s.cooling.mode = a.mode;
        log('action', '冷却回路：' + ({ off: '关闭', eco: '低速 · 6 MW', full: '全速 · 12 MW' })[a.mode] + '。');
      } else if (a.type === 'zone') {
        s.zones[a.zone].on = a.on;
        log('action', ZONES[a.zone].name + (a.on ? '合闸 · +' : '卸载 · −') + ZONES[a.zone].power + ' MW。');
      } else if (a.type === 'battery') {
        s.batteryMode = a.mode;
        log('action', a.mode === 'bridge' ? '电池脉冲桥接：放电上限 40 MW，额外产热。' : '电池恢复常规母线：放电上限 28 MW。');
      } else if (a.type === 'reactor') {
        if (a.mode === 'ignite') { s.reactor.status = 'starting'; s.reactor.progress = 0; log('milestone', '主堆黑启动序列开始：预热 36 秒 → 磁场同步 54 秒 → 点火 42 秒。峰值 34 MW。'); }
        else if (a.mode === 'scram') scram('指挥官手动停堆');
        else { s.reactor.mode = a.mode; log('action', '主堆调度：' + (a.mode === 'safe' ? '保守出力 · 62 MW' : '城市出力 · 88 MW') + '。'); }
      } else if (a.type === 'oxygen') {
        s.canisters--; s.oxygen = Math.min(100, s.oxygen + 16);
        log('action', '释放应急氧罐，氧量 +16%；剩余 ' + s.canisters + ' 组。');
      } else if (a.type === 'vent') {
        s.heat = Math.max(25, s.heat - 15); s.oxygen -= 8; s.ventCooldown = 75;
        log('warning', '外排泄热：舱温 −15°C，氧量 −8%。阀门 75 秒后复位。');
      }
      record(a); updatePower();
      s.lastResult = { ok: true, message: '指令已执行。', t: s.t };
      if (a.type === 'start') sample();
      return clone(s.lastResult);
    }
    function completeMaintenance() {
      var m = s.maintenance;
      if (!m) return;
      if (m.kind === 'isolate') { s.faults = s.faults.filter(function (f) { return f !== m.target; }); log('resolved', faultName(m.target) + '已隔离，故障负载移除。'); }
      if (m.kind === 'seal') { s.leak = 0; log('resolved', '失压舱段封堵完成，氧气额外泄漏归零。'); }
      if (m.kind === 'clearIntake') { s.aux.clogged = false; log('resolved', '辅机进气恢复，额定出力可用。'); }
      if (m.kind === 'flush') { s.cooling.obstructed = false; s.cooling.prime = Math.min(100, s.cooling.prime + 12); log('resolved', '冷却水路反冲洗完成，换热效率恢复。'); }
      s.maintenance = null;
    }
    function event(kind) {
      if (kind === 'intake') { s.aux.clogged = true; log('warning', '进气栅堵塞：辅机出力降至 72%。损管面板或辅机面板可清理，需 20 秒。'); }
      if (kind === 'valve') { s.cooling.obstructed = true; s.cooling.prime = Math.max(0, s.cooling.prime - 20); log('warning', '换热阀卡阻：冷却效率降至 58%，水路损失 20%。反冲洗需要 24 秒。'); }
      if (kind === 'leak') { s.leak = 0.075; log('warning', '低温接缝裂开：舱体开始失压。损管面板可进行 28 秒封堵。'); }
    }
    function milestone(key, test, text) {
      if (test && !s.milestones[key]) { s.milestones[key] = true; log('milestone', text); }
    }
    function stableNow() {
      return s.reactor.status === 'online' && s.reactor.output >= 50 && !s.faults.length &&
        s.leak === 0 && s.oxygen >= 55 && s.heat <= 72 && s.generation >= s.load &&
        ['habitat', 'biosphere', 'medbay'].every(function (key) { return s.zones[key].on && s.zones[key].health >= 80; });
    }
    function finish(code, title, text, success) {
      s.status = 'ended'; s.paused = false;
      var points = (success ? 50 : 10) + Math.min(15, s.battery * 0.15) + Math.min(10, s.oxygen * 0.1) +
        Math.min(10, s.fuel * 0.1) + (s.zones.archive.health >= 80 ? 10 : 0) + s.canisters * 2.5 - s.reactor.scrams * 8;
      s.ending = { code: code, title: title, text: text, success: !!success, score: Math.max(0, Math.min(100, Math.round(points))), at: round(s.t) };
      log(success ? 'success' : 'danger', title + '。' + text);
      sample();
    }
    function evaluate() {
      if (s.heat >= 100) { finish('thermal', '堆舱过热失守', '舱温达到 100°C，应急控制权丢失。下次提前启动全速冷却，必要时用氧气换取泄热。', false); return; }
      if (s.oxygen <= 12) { finish('oxygen', '生命回路失守', '可用氧量降至 12% 以下。封堵失压、恢复生物圈或使用应急氧罐可以争取时间。', false); return; }
      if (s.blackout >= 12) { finish('dark', '最后一条母线熄灭', '电池见底且发电不足，控制母线连续断电 12 秒。优先卸载档案等非必要分区。', false); return; }
      if (s.t < DURATION) return;
      if (s.stable >= 60 && stableNow()) {
        if (s.zones.archive.on && s.zones.archive.health >= 80 && s.battery >= 35 && s.reactor.scrams === 0) {
          finish('dawn', '黎明：文明完整交接', '三处生命节点稳定，文明档案重新上线，储备充足。盖亚在第八分钟把灯光交还给城市。', true);
        } else finish('renewal', '复苏：城市重新呼吸', '生命节点与主堆完成稳定交接。档案和储备仍需修复，但城市已拥有自己的明天。', true);
      } else if (s.reactor.status === 'online' && s.oxygen >= 35 && ['habitat', 'biosphere', 'medbay'].filter(function (k) { return s.zones[k].on && s.zones[k].health >= 60; }).length >= 2) {
        finish('ember', '火种：有限恢复', '主堆已重新发光，至少两处生命节点保住。尚未满足三节点连续稳定 60 秒的完整交接条件。', false);
      } else finish('timeout', '撤离：交接窗口关闭', '八分钟内未能重建自持的生命回路，舰队开始有序撤离。时间线保留了每次操作与资源变化。', false);
    }
    function sample() {
      var snapshot = {
        t: round(s.t), battery: round(s.battery), heat: round(s.heat), oxygen: round(s.oxygen),
        fuel: round(s.fuel), generation: round(s.generation), load: round(s.load),
        margin: round(s.margin), batteryRate: round(s.batteryRate), batteryMode: s.batteryMode,
        canisters: s.canisters, ventCooldown: round(s.ventCooldown), maintenance: clone(s.maintenance),
        stable: round(s.stable), status: s.status, supply: round(s.supply),
        aux: clone(s.aux), cooling: clone(s.cooling), reactor: clone(s.reactor),
        faults: s.faults.slice(), leak: s.leak, zones: clone(s.zones), milestones: clone(s.milestones)
      };
      if (s.samples.length && s.samples[s.samples.length - 1].t === snapshot.t) s.samples[s.samples.length - 1] = snapshot;
      else s.samples.push(snapshot);
    }
    function tick(dt) {
      var c = scenarioOf(s.scenario);
      s.t = Math.min(DURATION, s.t + dt);
      if (s.maintenance) {
        s.maintenance.remaining = Math.max(0, s.maintenance.remaining - dt);
        if (s.maintenance.remaining === 0) completeMaintenance();
      }
      c.events.forEach(function (e, i) {
        if (s.t >= e.t && !s.eventsFired.includes(i)) { s.eventsFired.push(i); event(e.kind); }
      });
      updatePower();
      if (s.aux.status === 'starting') {
        s.aux.progress += dt * s.supply;
        if (s.aux.progress >= 32) { s.aux.progress = 32; s.aux.status = 'online'; log('resolved', '应急辅机接入母线，额定 ' + (s.aux.mode === 'boost' ? 44 : 26) + ' MW。'); }
      }
      if (s.aux.status === 'online') {
        s.fuel = Math.max(0, s.fuel - dt * (s.aux.mode === 'boost' ? 0.145 : 0.072));
        if (s.fuel === 0) { s.aux.status = 'off'; log('danger', '应急辅机燃料耗尽，机组停机。'); }
      }
      if (s.cooling.mode !== 'off') {
        s.cooling.prime = Math.min(100, s.cooling.prime + dt * (s.cooling.mode === 'full' ? 1.8 : 0.92) * c.cold * s.supply);
      } else s.cooling.prime = Math.max(0, s.cooling.prime - dt * 0.14);
      if (s.reactor.status === 'starting') {
        s.reactor.progress += dt * s.supply;
        if (s.reactor.progress >= 132) {
          s.reactor.status = 'online'; s.reactor.progress = 132; s.reactor.output = 20;
          log('milestone', '主堆点火成功。出力从 20 MW 爬坡；暂时保留辅机，不要同时合上全部负载。');
        }
      } else if (s.reactor.status === 'online') {
        var target = s.reactor.mode === 'high' ? 88 : 62;
        s.reactor.output += clamp(target - s.reactor.output, -dt * 1.2, dt * 0.85);
      }
      updatePower();
      s.battery = clamp(s.battery + dt * s.batteryRate / (2.4 * 36), 0, 100);
      if (s.batteryMode === 'bridge' && s.battery < 12) { s.batteryMode = 'normal'; log('warning', '电池低于 12%，脉冲桥接自动退出。'); }
      var pump = s.cooling.mode === 'full' ? 0.62 : s.cooling.mode === 'eco' ? 0.28 : 0;
      pump *= (0.2 + 0.8 * s.cooling.prime / 100) * s.supply * (s.cooling.obstructed ? 0.58 : 1);
      var coreHeat = s.reactor.status === 'starting' ? (s.reactor.progress < 36 ? 0.25 : s.reactor.progress < 90 ? 0.43 : 0.51) :
        s.reactor.status === 'online' ? 0.15 + s.reactor.output * 0.0034 : 0;
      var sourceHeat = 0.025 + s.faults.length * 0.10 + (s.aux.status === 'online' ? (s.aux.mode === 'boost' ? 0.10 : 0.045) : 0) + coreHeat;
      if (s.batteryMode === 'bridge' && s.batteryRate < 0) sourceHeat += 0.055;
      s.heat = clamp(s.heat + dt * (sourceHeat - pump - 0.018), 24, 110);
      // Oxygen is a normalised accessible reserve, not atmospheric composition.
      var oxygenChange = -0.073 - s.leak;
      if (s.zones.habitat.on) oxygenChange += 0.020 * s.supply;
      if (s.zones.biosphere.on) oxygenChange += 0.133 * s.supply * (0.4 + 0.6 * s.zones.biosphere.health / 100);
      if (s.zones.medbay.on) oxygenChange -= 0.003;
      s.oxygen = clamp(s.oxygen + dt * oxygenChange, 0, 100);
      Object.keys(ZONES).forEach(function (key) {
        var z = s.zones[key];
        z.health = clamp(z.health + dt * (z.on && s.supply >= 0.94 ? ZONES[key].recover : -0.22), 0, 100);
      });
      s.ventCooldown = Math.max(0, s.ventCooldown - dt);
      if (s.supply < 0.98) s.brownout += dt; else s.brownout = Math.max(0, s.brownout - dt * 2);
      if (s.brownout >= 7) {
        var shed = ['archive', 'medbay', 'biosphere', 'habitat'].find(function (key) { return s.zones[key].on; });
        if (shed) { s.zones[shed].on = false; log('danger', '母线欠压：自动卸载' + ZONES[shed].name + '。降低负载或提高可用出力后可重新合闸。'); }
        else if (['starting', 'online'].includes(s.reactor.status)) scram('启动母线欠压');
        else if (s.cooling.mode === 'full') { s.cooling.mode = 'eco'; log('warning', '母线欠压：冷却泵自动降为低速。'); }
        s.brownout = 0;
      }
      if (['starting', 'online'].includes(s.reactor.status) && (s.heat >= 88 || s.cooling.prime < 25 || s.cooling.mode === 'off')) scram('冷却联锁触发');
      if (s.battery <= 0 && s.generation < s.load * 0.6) s.blackout += dt; else s.blackout = 0;
      s.maxHeat = Math.max(s.maxHeat, s.heat); s.minOxygen = Math.min(s.minOxygen, s.oxygen);
      milestone('isolated', s.faults.length === 0, '01 · 所有短路完成隔离。');
      milestone('emergency', s.aux.status === 'online', '02 · 应急供电建立。');
      milestone('cooling', s.cooling.prime >= 95, '03 · 冷却水路完成灌注。');
      milestone('zones', counts() >= 2, '04 · 至少两个分区恢复供电。');
      milestone('reactor', s.reactor.status === 'online', '05 · 主堆恢复，正在爬坡。');
      var stable = stableNow();
      s.stable = stable ? s.stable + dt : 0;
      milestone('life', s.stable >= 60, '06 · 三处生命节点连续稳定 60 秒。请维持至 08:00 交接。');
      if (Math.round(s.t * 4) % 8 === 0) sample();
      evaluate();
    }
    function step(dt, compact) {
      if (!finite(dt) || dt < 0) throw new TypeError('step(dt) requires finite, non-negative simulation seconds.');
      if (s.status !== 'running' || s.paused) return getState(compact);
      accumulator += Math.min(dt, 3600);
      // Quarter-second quanta make results independent of animation frame grouping.
      while (accumulator + 1e-9 >= QUANTUM && s.status === 'running') {
        accumulator -= QUANTUM;
        if (accumulator < 0) accumulator = 0;
        tick(QUANTUM);
      }
      // Keep mathematically equivalent frame groupings byte-identical in saves.
      accumulator = s.status === 'running' ? Math.round(accumulator * 1e9) / 1e9 : 0;
      return getState(compact);
    }
    function guide() {
      if (s.status === 'briefing') return { panel: 'damage', title: '你拥有八分钟', text: '选择一种故障情景。灯光由真实供电状态驱动，先看故障，再合上第一只开关。' };
      if (s.status === 'ended') return { panel: 'core', title: s.ending.title, text: s.ending.text };
      if (s.oxygen < 45 && s.canisters > 0) return { panel: 'damage', title: '先争取呼吸时间', text: '可用氧量低于 45%。释放一组应急氧罐，并处理失压或启动生物圈。' };
      if (s.maintenance) return { panel: s.maintenance.kind === 'isolate' ? 'damage' : s.maintenance.kind === 'flush' ? 'cooling' : 'damage', title: s.maintenance.title, text: '损管还需 ' + Math.ceil(s.maintenance.remaining) + ' 秒；你仍可同时调整辅机、冷却和分区。' };
      if (s.faults.length) return { panel: 'damage', title: '01 · 切断短路源', text: '先隔离' + s.faults.map(faultName).join('、') + '。带故障送电会被安全联锁拒绝。' };
      if (s.leak > 0) return { panel: 'damage', title: '封住氧气的出口', text: '封堵失压舱段需要 28 秒，可以与电气操作并行。' };
      if (s.aux.status === 'off' && s.reactor.status !== 'online') return { panel: 'aux', title: '02 · 建立应急供电', text: '起动辅机需要 32 秒。强出力 44 MW 保电池；经济档 26 MW 节省燃料。' };
      if (s.cooling.mode === 'off') return { panel: 'cooling', title: '03 · 让冷却水先走', text: '全速 12 MW 灌注更快；低速 6 MW 留出启动功率。点火前水路必须达到 95%。' };
      if (s.aux.clogged && s.aux.status !== 'off') return { panel: 'aux', title: '清理辅机进气', text: '堵塞使出力只剩 72%。损管清理需 20 秒，主堆在线后也可直接停掉辅机。' };
      if (s.cooling.obstructed) return { panel: 'cooling', title: '清除换热瓶颈', text: '卡阻使冷却效率只剩 58%。执行 24 秒反冲洗，防止舱温逼近 88°C 停堆线。' };
      if (counts() < 2) return { panel: !s.zones.habitat.on ? 'habitat' : 'medbay', title: '04 · 分区恢复，不要同时全开', text: '点火前至少恢复两个分区。居住 + 医疗需 20 MW；居住 + 生物圈需 26 MW，氧量更稳。' };
      if (['off', 'scrammed'].includes(s.reactor.status)) {
        var r = reason({ type: 'reactor', mode: 'ignite' });
        return { panel: 'core', title: '05 · 准备主堆黑启动', text: r || '联锁全部满足。132 秒启动序列峰值需 34 MW；启动后请观察热量与备用功率。' };
      }
      if (s.reactor.status === 'starting') return { panel: 'core', title: '让点火序列走完', text: '主堆启动中。保持冷却，留意 34 MW 峰值；88°C 将触发保护停堆。' };
      var missing = ['habitat', 'biosphere', 'medbay'].find(function (key) { return !s.zones[key].on; });
      if (missing) return { panel: missing, title: '06 · 点亮最后的生命节点', text: '主堆已在线。恢复' + ZONES[missing].name + '，使三个节点恢复度均达到 80%。' };
      if (s.generation < s.load) return { panel: 'core', title: '建立自持功率', text: '电池仍在放电。提高主堆至城市出力，或适量卸载，确保发电不低于负载。' };
      if (s.oxygen < 55) return { panel: 'biosphere', title: '恢复氧储备', text: '生物圈正在增氧；完整交接要求氧量至少 55%，应急氧罐也可补足储备。' };
      if (!s.zones.archive.on && s.battery > 45) return { panel: 'archive', title: '你也可以带回文明的记忆', text: '生命系统正在恢复。主堆城市出力可承担文明档案的 6 MW；保住它可获得更完整的结局。' };
      return { panel: 'habitat', title: '维持稳定，等待交接', text: '三个生命节点恢复度 ≥80%、氧量 ≥55%、舱温 ≤72°C、发电 ≥负载，连续保持 60 秒；维持至 08:00。' };
    }
    function getState(compact) {
      var source = s;
      if (compact) {
        source = {};
        Object.keys(s).forEach(function (k) { if (!['history', 'actions', 'samples'].includes(k)) source[k] = s[k]; });
      }
      var value = clone(source);
      value.phase = s.status === 'briefing' ? 'briefing' : s.status === 'ended' ? 'debrief' :
        s.faults.length ? 'isolation' : s.aux.status !== 'online' && s.reactor.status !== 'online' ? 'emergency' :
        s.cooling.prime < 95 && s.reactor.status !== 'online' ? 'cooling' : counts() < 2 ? 'distribution' :
        s.reactor.status !== 'online' ? 'ignition' : 'stabilisation';
      value.outcome = clone(s.ending);
      return value;
    }
    function save() { return JSON.stringify({ version: VERSION, accumulator: accumulator, state: s }); }
    function load(value) {
      var data;
      try { data = typeof value === 'string' ? JSON.parse(value) : clone(value); } catch (e) { return { ok: false, message: '存档不是有效 JSON。' }; }
      var v = data && data.state;
      if (!data || data.version !== VERSION || !v || v.version !== VERSION ||
          !SCENARIOS.some(function (c) { return c.id === v.scenario; }) ||
          !['briefing', 'running', 'ended'].includes(v.status)) return { ok: false, message: '存档版本或情景不受支持。' };
      var baseline = fresh(v.scenario), invalid = false;
      // Strictly validate the full saved simulation tree, so malformed local storage cannot poison time or resources.
      function validateLike(template, candidate) {
        if (typeof template === 'number') return finite(candidate);
        if (typeof template === 'boolean') return typeof candidate === 'boolean';
        if (typeof template === 'string') return typeof candidate === 'string';
        if (Array.isArray(template)) return Array.isArray(candidate);
        if (template === null) return candidate === null || (candidate && typeof candidate === 'object' && !Array.isArray(candidate));
        return candidate && typeof candidate === 'object' && Object.keys(template).every(function (k) { return validateLike(template[k], candidate[k]); });
      }
      if (!validateLike(baseline, v)) return { ok: false, message: '存档字段不完整；当前任务保持不变。' };
      if (!finite(data.accumulator) || data.accumulator < 0 || data.accumulator >= QUANTUM) invalid = true;
      if (v.duration !== DURATION || v.t < 0 || v.t > DURATION || ![1, 2, 4].includes(v.speed)) invalid = true;
      ['battery', 'oxygen', 'fuel'].forEach(function (k) { if (!finite(v[k]) || v[k] < 0 || v[k] > 100) invalid = true; });
      if (v.heat < 24 || v.heat > 110 || v.leak < 0 || v.leak > 1 || !Number.isInteger(v.canisters) || v.canisters < 0 || v.canisters > 2) invalid = true;
      if (v.aux.progress < 0 || v.aux.progress > 32 || v.cooling.prime < 0 || v.cooling.prime > 100 || v.reactor.progress < 0 || v.reactor.progress > 132 || v.reactor.output < 0 || v.reactor.output > 88 || v.stable < 0 || v.stable > DURATION) invalid = true;
      if (!['normal', 'bridge'].includes(v.batteryMode) || !['off', 'starting', 'online'].includes(v.aux && v.aux.status) ||
          !['eco', 'boost'].includes(v.aux && v.aux.mode) || !['off', 'eco', 'full'].includes(v.cooling && v.cooling.mode) ||
          !['off', 'starting', 'online', 'scrammed'].includes(v.reactor && v.reactor.status) || !['safe', 'high'].includes(v.reactor && v.reactor.mode)) invalid = true;
      if (!Array.isArray(v.faults) || v.faults.some(function (f) { return !['spine', 'coolant'].includes(f); })) invalid = true;
      if (v.maintenance && (!['isolate', 'seal', 'clearIntake', 'flush'].includes(v.maintenance.kind) || !finite(v.maintenance.remaining) || !finite(v.maintenance.total) || v.maintenance.remaining < 0 || v.maintenance.total <= 0)) invalid = true;
      if (!Array.isArray(v.eventsFired) || v.eventsFired.some(function (i) { return !Number.isInteger(i) || i < 0 || i > 1; })) invalid = true;
      if (v.history && (!Array.isArray(v.history) || v.history.length > 240 || v.history.some(function (row) { return !row || !finite(row.t) || typeof row.text !== 'string' || typeof row.kind !== 'string'; }))) invalid = true;
      if (!Array.isArray(v.samples) || v.samples.length > 243 || v.samples.some(function (row) {
        if (!row || !['t', 'battery', 'heat', 'oxygen', 'fuel', 'generation', 'load', 'margin', 'batteryRate', 'stable', 'supply', 'canisters', 'ventCooldown'].every(function (k) { return finite(row[k]); })) return true;
        if (row.t < 0 || row.t > DURATION || !['running', 'ended'].includes(row.status) || !Array.isArray(row.faults)) return true;
        if (!validateLike(baseline.zones, row.zones) || !validateLike(baseline.aux, row.aux) || !validateLike(baseline.cooling, row.cooling) || !validateLike(baseline.reactor, row.reactor) || !validateLike(baseline.milestones, row.milestones)) return true;
        return Object.keys(ZONES).some(function (k) { return row.zones[k].health < 0 || row.zones[k].health > 100; });
      })) invalid = true;
      if (!Array.isArray(v.actions) || v.actions.length > 600 || v.actions.some(function (row) { return !row || !finite(row.t) || !row.action || typeof row.action.type !== 'string'; })) invalid = true;
      Object.keys(ZONES).forEach(function (k) { if (v.zones && v.zones[k] && (v.zones[k].health < 0 || v.zones[k].health > 100)) invalid = true; });
      if (v.status === 'ended' && (!v.ending || typeof v.ending.title !== 'string' || typeof v.ending.text !== 'string' || !finite(v.ending.score))) invalid = true;
      if (invalid) return { ok: false, message: '存档字段不完整或超出有效范围；当前任务保持不变。' };
      s = clone(v); accumulator = data.accumulator; updatePower();
      return { ok: true, message: '任务已从本机存档恢复。' };
    }
    function reset(id) { s = fresh(id || s.scenario); accumulator = 0; updatePower(); return getState(); }
    updatePower();
    return { getState: getState, dispatch: dispatch, step: step, reset: reset, save: save, load: load, reason: reason, guide: guide,
      sample: function () { sample(); return clone(s.samples[s.samples.length - 1]); } };
  }
  return { create: create, scenarios: clone(SCENARIOS), zones: clone(ZONES), version: VERSION, duration: DURATION, quantum: QUANTUM };
});
