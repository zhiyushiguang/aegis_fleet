/* Original local score player. Playback begins only after a trusted gesture. */
(function () {
  'use strict';
  const script = document.currentScript;
  const track = script?.dataset.musicTrack || 'expedition';
  const titles = { expedition: '共同航路', ark: '照常生活', blackstart: '最后的开关' };
  const title = titles[track] || titles.expedition;
  const key = 'aegis.music.v1.' + track;
  let prefs = { enabled: true, muted: false, volume: .42 };
  try { const p = JSON.parse(localStorage.getItem(key) || '{}'); prefs = { enabled: p.enabled !== false, muted: p.muted === true, volume: Number.isFinite(p.volume) ? Math.min(1, Math.max(0, p.volume)) : .42 }; } catch (_) {}
  const media = new Audio(new URL('../audio/' + track + '.wav', script.src).href);
  media.loop = true; media.preload = 'none'; media.volume = prefs.volume; media.muted = prefs.muted;
  let unlocked = false, hostPaused = false, pausedByHost = document.hidden, waiting = false, failed = false;
  document.body.dataset.musicPage = track;
  const dock = document.createElement('aside');
  dock.id = 'music-dock'; dock.className = 'music-dock'; dock.setAttribute('aria-label', (script.dataset.musicLabel || title) + ' · 背景音乐');
  dock.innerHTML = '<div class="music-row"><button class="music-play" type="button" aria-pressed="false"><span aria-hidden="true">♫</span><span class="music-label">开启配乐</span></button><button class="music-settings-toggle" type="button" aria-label="配乐音量与静音" aria-expanded="false" aria-controls="music-settings">⋯</button></div><div class="music-settings" id="music-settings" hidden><div class="music-title"></div><label class="music-volume-label" for="music-volume">配乐音量 <output id="music-volume-output"></output></label><input id="music-volume" type="range" min="0" max="100" step="1" aria-label="配乐音量"><button class="music-mute" type="button" aria-pressed="false">静音</button><p class="music-status" role="status">点击后播放 · 切走时暂停</p></div>';
  document.body.appendChild(dock);
  const button = dock.querySelector('.music-play'), label = dock.querySelector('.music-label'), more = dock.querySelector('.music-settings-toggle'), panel = dock.querySelector('.music-settings'), volume = dock.querySelector('#music-volume'), output = dock.querySelector('#music-volume-output'), mute = dock.querySelector('.music-mute'), status = dock.querySelector('.music-status');
  dock.querySelector('.music-title').textContent = title + ' / 循环配乐';
  function save() { try { localStorage.setItem(key, JSON.stringify(prefs)); } catch (_) {} }
  function update() {
    const playing = !media.paused && prefs.enabled && !pausedByHost;
    label.textContent = waiting ? '配乐加载中' : playing ? title : unlocked && prefs.enabled && pausedByHost ? '配乐已暂歇' : '开启配乐';
    button.setAttribute('aria-pressed', String(playing));
    button.setAttribute('aria-label', playing ? '暂停背景音乐：' + title : '播放背景音乐：' + title);
    dock.classList.toggle('is-playing', playing); dock.classList.toggle('is-muted', prefs.muted);
    mute.textContent = prefs.muted ? '取消静音' : '静音'; mute.setAttribute('aria-pressed', String(prefs.muted));
    volume.value = String(Math.round(prefs.volume * 100)); output.value = Math.round(prefs.volume * 100) + '%';
    status.textContent = failed ? '配乐暂未载入，点击播放可重试' : playing ? (prefs.muted ? '已静音 · 继续播放进度' : '本地纯音乐 · 循环播放') : '点击后播放 · 切走时暂停';
    document.dispatchEvent(new CustomEvent('aegis:music', { detail: getState() }));
  }
  async function start(explicit = false) {
    if (explicit) { prefs.enabled = true; save(); }
    if (!prefs.enabled || document.hidden || pausedByHost) { update(); return false; }
    unlocked = true;
    if (!media.paused) { update(); return true; }
    waiting = true; failed = false; update();
    try { await media.play(); waiting = false; if (!prefs.enabled || pausedByHost || document.hidden) media.pause(); update(); return !media.paused; }
    catch (_) { waiting = false; failed = true; update(); return false; }
  }
  function pause() { prefs.enabled = false; waiting = false; media.pause(); save(); update(); }
  function applyHostPause() {
    const next = hostPaused || document.hidden;
    if (next === pausedByHost) return;
    pausedByHost = next;
    if (pausedByHost) { media.pause(); waiting = false; update(); }
    else if (unlocked && prefs.enabled) start();
  }
  function setHostPaused(value) {
    const next = !!value;
    if (next === hostPaused) return;
    hostPaused = next; applyHostPause();
  }
  function getState() { return { track, title, enabled: prefs.enabled, unlocked, playing: !media.paused, muted: prefs.muted, volume: prefs.volume, currentTime: media.currentTime, duration: Number.isFinite(media.duration) ? media.duration : 0, loop: media.loop, readyState: media.readyState, waiting, pausedByHost, error: failed, source: media.currentSrc || media.src }; }
  button.addEventListener('click', () => { if (prefs.enabled && !media.paused) pause(); else { pausedByHost = hostPaused || document.hidden; start(true); } });
  more.addEventListener('click', () => { panel.hidden = !panel.hidden; more.setAttribute('aria-expanded', String(!panel.hidden)); });
  mute.addEventListener('click', () => { prefs.muted = !prefs.muted; media.muted = prefs.muted; save(); update(); });
  volume.addEventListener('input', () => { prefs.volume = Number(volume.value) / 100; media.volume = prefs.volume; save(); update(); });
  dock.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { panel.hidden = true; more.setAttribute('aria-expanded', 'false'); more.focus(); } });
  document.addEventListener('pointerdown', e => { if (e.isTrusted && !dock.contains(e.target) && !unlocked && prefs.enabled) start(); }, { capture: true });
  document.addEventListener('keydown', e => { if (e.isTrusted && !dock.contains(e.target) && !unlocked && prefs.enabled && ['Enter', ' ', 'ArrowUp', 'w', 'W'].includes(e.key)) start(); });
  document.addEventListener('visibilitychange', applyHostPause);
  window.addEventListener('pagehide', () => { media.pause(); });
  window.addEventListener('pageshow', () => { pausedByHost = hostPaused || document.hidden; if (unlocked && prefs.enabled && !pausedByHost) start(); });
  media.addEventListener('error', () => { failed = true; waiting = false; update(); });
  media.addEventListener('playing', () => { failed = false; waiting = false; update(); });
  // A modal makes other DOM inert. Keep the same compact controller in its top layer.
  function syncModal() { const open = Array.from(document.querySelectorAll('dialog[open]')).pop(); const parent = open || document.body; if (dock.parentElement !== parent) parent.appendChild(dock); }
  new MutationObserver(syncModal).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
  window.AEGIS_MUSIC = { start, pause, setHostPaused, getState };
  syncModal(); update();
})();
