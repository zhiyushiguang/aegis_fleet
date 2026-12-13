/* Ark Walk: deterministic navigation, narrative and save data. No DOM or THREE. */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ARK_WORLD = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const VERSION = 2;
  const SAVE_KEY = 'aegis.ark.v1';
  const RADIUS = .32;
  const WALK_SPEED = 2.25, SPRINT_MULTIPLIER = 1.85;
  function movementVector(forward, right, yaw, sprinting = false) {
    if (![forward, right, yaw].every(Number.isFinite)) return { x: 0, z: 0, speed: 0 };
    const length = Math.max(1, Math.hypot(forward, right));
    forward /= length; right /= length;
    const speed = WALK_SPEED * (sprinting ? SPRINT_MULTIPLIER : 1);
    return { x: (-Math.sin(yaw) * forward + Math.cos(yaw) * right) * speed, z: (-Math.cos(yaw) * forward - Math.sin(yaw) * right) * speed, speed };
  }
  const ROOMS = [
    { id: 'promenade', name: '观景长廊', en: 'THE PROMENADE', code: '01', cx: 0, spawn: [-4.4, 1.1], yaw: -.97, description: '听履带低鸣，看护航舰从荒原的晨光里驶过。' },
    { id: 'greenhouse', name: '种源温室', en: 'THE CONSERVATORY', code: '02', cx: 18, spawn: [13.2, 0], yaw: -1.15, description: '水从根系间归来。下一餐，也从这里开始。' },
    { id: 'mess', name: '第七码头食堂', en: 'THE COMMON TABLE', code: '03', cx: 36, spawn: [31.2, 0], yaw: -1.15, description: '热汤、空椅和晚班留下的字条，把钢铁变成家。' },
    { id: 'engine', name: '动力观察室', en: 'THE ENGINE GALLERY', code: '04', cx: 54, spawn: [49.2, 0], yaw: -1.15, description: '这里的每一圈磁场，都在把明天推近一点。' }
  ];
  const RECORDS = [
    { id: 'log-promenade', room: 'promenade', title: '窗外，是另一种海', author: '06:40 · 领航员 林霁', kicker: '航行日常 / 01', position: [2.7, -3.6], paragraphs: [
      '今早的能见度是十七公里。盐白色的地平线像一片凝住的海，我们沿旧河床以每小时三十二公里前进。窗外靠近的那艘是「壁垒」，更远处的小船是「惊鸿」；它们会调整队形，所以别把同一扇窗当成永远不变的画。',
      '一个孩子问我，既然没有海，为什么还叫航行。我把她的小手放在窗框上，让她感觉脚下持续的振动。船带着人和人的生活去往远方，水不是必需的。',
      '窗台上的铜牌磨出了指纹。上一班领航员把它擦得很亮，留下一句话：今天还会遇见新的风景。请替他看一会儿。'
    ] },
    { id: 'log-greenhouse', room: 'greenhouse', title: '给明天留一片绿', author: '09:15 · 农艺师 乔禾', kicker: '航行日常 / 02', position: [14, 2.05], paragraphs: [
      '第三排生菜今天可以剪下外叶了。它们的根浸在薄薄的营养液里；白色水培槽收集多余水分，经过滤后回到上方的暖铜管。这里没有真正意义上的“用完”，只有下一次循环。',
      '一位新来的机修员想给植物多浇一点水，我请他先看湿度表。根也需要呼吸。请到北侧控制台启动一次定量灌溉：让水流经过喷头，再看它沿回水渠消失。',
      '玻璃后面是干旱的荒原，玻璃里面是六百三十七株绿色。今天的值班表背面有人画了故乡的树，我们把它夹在育苗架上。种子库保存物种，这些画保存我们为什么要继续种。'
    ] },
    { id: 'log-mess', room: 'mess', title: '总有一碗留给晚班', author: '12:30 · 炊事员 阿澄', kicker: '航行日常 / 03', position: [41, -3.3], paragraphs: [
      '今天是南瓜浓汤，加温室刚送来的细葱。锅底的热量来自动力舱回收的低温余热，餐具清洗后的水再送往生态处理。两万四千人的一天，是许多看不见的小循环。',
      '靠窗的那张桌子少了一把椅子，工程组借去修值班凳了。杯子旁那条围巾是夜班领航员落下的，布告板上贴了寻物启事。你可以看看今晚的安排：种子交换、旧歌排练，还有给下一班人的热汤。',
      '我们把四人桌摆得稍微近一点，好让独自来吃饭的人也能听见聊天。晚班结束时灯会变暖，保温锅不会关闭。城市还在移动，你可以慢慢吃。'
    ] },
    { id: 'log-engine', room: 'engine', title: '把明天推近一点', author: '16:10 · 轮机员 闻铎', kicker: '航行日常 / 04', position: [51, 3.3], paragraphs: [
      '隔着观察玻璃看到的蓝白环光，是聚变堆外围的磁约束示意。真正的堆芯位于更深的装甲井。旋转的磁环、回流管中的指示光和冷却泵的低鸣，让值班员一眼就知道系统还在呼吸。',
      '今天的余热分配：生态穹顶四成、生活供暖三成、淡水循环两成，剩下的一成留给夜间储备。这是参观层的示意读数，不是操作反应堆的权限。请在观察台完成一次冷却回路巡检，看看热量怎样回到温室和食堂。',
      '我父亲说，机器只认数字。我在交班本里补了一句：数字背后是热汤，是新叶，是有人在窗前等黎明。等你把四处记录收好，就在前面的书写台编订今天的航行手记。'
    ] }
  ];
  const ACTIONS = [
    { id: 'irrigation', room: 'greenhouse', title: '启动定量灌溉', position: [18, -3.65], label: '营养液 / 循环泵', paragraphs: ['你按下了一次灌溉。暖铜支管把水送到喷头，水滴落回种植槽；多余的营养液沿透明回水渠流向净化箱。', '本次配给 12 L · 根区湿度 63% · 回收率 98.6%。乔禾在值班册上记下：“今天的水，也会长成明天的午餐。”'] },
    { id: 'notice', room: 'mess', title: '查看生活布告', position: [31.8, -4.4], label: '今天照常生活', paragraphs: ['18:30 · 种子交换：带一个纸袋来温室，乔禾会教大家保存种子。19:45 · 旧歌排练：食堂东侧，不限声部，也欢迎只来听。', '寻物：一条灰绿色围巾，已放在靠窗第二张桌子。招募：明晚帮工程组缝两张新椅套。', '给晚班的留言：“汤在保温锅里。回来的时候轻一点，隔壁育婴舱的孩子刚睡着。”——阿澄'] },
    { id: 'reactor', room: 'engine', title: '观察冷却回路', position: [55.5, 1.35], label: '观察权限 / 只读', paragraphs: ['你核对了三处指示：蓝色回水线持续流动，磁环运行稳定，余热分配阀朝向生活甲板。状态：正常。', '热量从动力舱出发，经过温室根区，再到食堂保温锅，最终回到淡水循环。这条航线不仅写在地图上，也藏在每一根温暖的管道里。'] }
  ];
  const FINISH = { id: 'finish', room: 'engine', title: '编订今日航行手记', position: [60, 2.7], label: '航行手记 / 终章' };
  const STATIONS = RECORDS.concat(ACTIONS, [FINISH]);
  const OBSTACLES = [
    { id: 'window-console', x: 2.7, z: -4.15, w: 2.5, d: .8 },
    { id: 'bench-a', x: -3.7, z: 4.4, w: 4.1, d: 1.25 },
    { id: 'bench-b', x: 3.8, z: 4.4, w: 3.2, d: 1.25 },
    ...[14, 22].flatMap(x => [-3.6, 3.6].map(z => ({ id: 'hydro-' + x + '-' + z, x, z, w: 3.5, d: 1.9 }))),
    { id: 'water-control', x: 18, z: -4.4, w: 1.5, d: 1.1 },
    { id: 'seed-cabinet', x: 18, z: 5.48, w: 3.1, d: .65 },
    ...[33.3, 38.6].flatMap(x => [-3.5, 3.5].map(z => ({ id: 'table-' + x + '-' + z, x, z, w: 3.3, d: 2.7 }))),
    { id: 'soup-counter', x: 41.2, z: -4.55, w: 2.7, d: 1.35 },
    { id: 'reactor-core', x: 56.2, z: -2.9, r: 2.2 },
    { id: 'engine-log', x: 51, z: 4.1, w: 1.75, d: .85 },
    { id: 'finish-desk', x: 60, z: 3.6, w: 1.7, d: 1.0 },
    { id: 'buffer-tank', x: 60.5, z: -4.4, r: .8 }
  ];
  function roomPolygon(cx) {
    return [[cx - 8, -4.65], [cx - 6.65, -6], [cx + 6.65, -6], [cx + 8, -4.65], [cx + 8, 4.65], [cx + 6.65, 6], [cx - 6.65, 6], [cx - 8, 4.65]];
  }
  function insideConvex(x, z, points, margin = RADIUS) {
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      if ((dx * (z - a[1]) - dz * (x - a[0])) / Math.hypot(dx, dz) < margin - 1e-7) return false;
    }
    return true;
  }
  function walkable(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    const within = ROOMS.some(r => {
      const dx = Math.abs(x - r.cx), margin = RADIUS;
      // Doorway margins are the union of a room and its connector, rather than
      // inset rooms separated by an invisible .32 m lip at every threshold.
      const nearDoor = Math.abs(z) <= 1.8 - margin && dx <= 8.6 && ((x > r.cx && r.id !== 'engine') || (x < r.cx && r.id !== 'promenade'));
      return nearDoor || insideConvex(x, z, roomPolygon(r.cx));
    }) || [8, 26, 44].some(a => x >= a - 1 + RADIUS && x <= a + 3 - RADIUS && Math.abs(z) <= 1.8 - RADIUS);
    if (!within) return false;
    return !OBSTACLES.some(o => o.r ? Math.hypot(x - o.x, z - o.z) < o.r + RADIUS : Math.abs(x - o.x) < o.w / 2 + RADIUS && Math.abs(z - o.z) < o.d / 2 + RADIUS);
  }
  function move(position, dx, dz) {
    const out = { x: position.x, z: position.z };
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .12));
    for (let i = 0; i < steps; i++) {
      if (walkable(out.x + dx / steps, out.z)) out.x += dx / steps;
      if (walkable(out.x, out.z + dz / steps)) out.z += dz / steps;
    }
    return out;
  }
  function roomAt(x) { return ROOMS.reduce((best, r) => Math.abs(x - r.cx) < Math.abs(x - best.cx) ? r : best, ROOMS[0]); }
  function fresh() {
    return { version: VERSION, records: [], actions: [], visited: ['promenade'], complete: false, completedAt: null, seconds: 0, night: false, fov: 70, volume: .35, muted: false, room: 'promenade', position: { x: -4.4, z: 1.1, yaw: -.97, pitch: 0 } };
  }
  function clamp(n, min, max, fallback) { return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback; }
  function sanitize(value) {
    const s = fresh();
    if (!value || value.version !== VERSION) return s;
    s.records = [...new Set((Array.isArray(value.records) ? value.records : []).filter(id => RECORDS.some(r => r.id === id)))];
    s.actions = [...new Set((Array.isArray(value.actions) ? value.actions : []).filter(id => ACTIONS.some(a => a.id === id)))];
    s.seconds = clamp(value.seconds, 0, 360000, 0); s.fov = clamp(value.fov, 50, 90, 70); s.volume = clamp(value.volume, 0, 1, .35);
    s.night = value.night === true; s.muted = value.muted === true;
    const p = value.position;
    if (p && walkable(p.x, p.z)) s.position = { x: p.x, z: p.z, yaw: clamp(p.yaw, -1000, 1000, -.97), pitch: clamp(p.pitch, -.95, .95, 0) };
    s.room = roomAt(s.position.x).id;
    s.visited = [...new Set((Array.isArray(value.visited) ? value.visited : []).filter(id => ROOMS.some(r => r.id === id)).concat(s.room))];
    if (ready(s) && typeof value.completedAt === 'string' && Number.isFinite(Date.parse(value.completedAt))) s.completedAt = value.completedAt;
    s.complete = !!s.completedAt;
    return s;
  }
  function ready(s) { return RECORDS.every(r => s.records.includes(r.id)) && ACTIONS.every(a => s.actions.includes(a.id)); }
  function progress(s) { return s.records.length + s.actions.length; }
  function collect(s, id) {
    if (RECORDS.some(r => r.id === id)) { if (!s.records.includes(id)) s.records.push(id); return true; }
    if (ACTIONS.some(r => r.id === id)) { if (!s.actions.includes(id)) s.actions.push(id); return true; }
    if (id === 'finish' && ready(s)) { s.completedAt = s.completedAt || new Date().toISOString(); s.complete = true; return true; }
    return false;
  }
  return { VERSION, SAVE_KEY, RADIUS, WALK_SPEED, SPRINT_MULTIPLIER, movementVector, ROOMS, RECORDS, ACTIONS, FINISH, STATIONS, OBSTACLES, roomPolygon, insideConvex, walkable, move, roomAt, fresh, sanitize, ready, progress, collect };
});
