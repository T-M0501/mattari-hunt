'use strict';
// BGM（Ninja Adventure の曲, CC0）と効果音（Web Audio で合成）
(() => {
const KEY = 'mattari-hunt-audio';
const TRACKS = {village:'assets/music/plain.m4a', hunt:'assets/music/dream.m4a', other:'assets/music/lost_village.m4a'};
let cfg = {bgm: true, sfx: true, vol: .5};
try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
const saveCfg = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} };
let ctx = null, el = null, bgmGain = null, sfxGain = null, unlocked = false, want = TRACKS.village, cur = null;

function init() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC();
  el = new Audio(); el.loop = true; el.preload = 'auto';
  bgmGain = ctx.createGain(); bgmGain.gain.value = 0;
  try { ctx.createMediaElementSource(el).connect(bgmGain); } catch (e) {}
  bgmGain.connect(ctx.destination);
  sfxGain = ctx.createGain(); sfxGain.gain.value = cfg.vol; sfxGain.connect(ctx.destination);
}
const bgmLevel = () => cfg.bgm ? cfg.vol * .55 : 0;
function fadeTo(v, sec = .4) { if (!ctx) return; const g = bgmGain.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v, t + sec); }
function play() {
  if (!unlocked || !cfg.bgm || document.hidden) return;
  if (cur === want && !el.paused) { fadeTo(bgmLevel()); return; }
  fadeTo(0, .25);
  setTimeout(() => {
    if (cur !== want) { el.src = want; cur = want; }
    el.play().then(() => fadeTo(bgmLevel(), .8)).catch(() => {});
  }, cur ? 260 : 0);
}
// スマホは最初のタップまで音を出せないので、最初の操作で開始する
function unlock() {
  if (unlocked) return;
  init(); if (!ctx) return;
  ctx.resume(); unlocked = true; play();
}
['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, {capture: true}));
document.addEventListener('visibilitychange', () => {
  if (!el) return;
  if (document.hidden) el.pause(); else if (cfg.bgm) { ctx.resume(); play(); }
});

// ---- 効果音（矩形波・三角波のピコピコ音） ----
const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
const SFX = {
  tap:    [['square', 84, .03, .15]],
  pop:    [['square', 72, .05], ['square', 79, .07]],
  coin:   [['square', 83, .06], ['square', 88, .12]],
  forge:  [['noise', 0, .08, .5], ['square', 60, .05], ['square', 72, .12]],
  ok:     [['triangle', 72, .08], ['triangle', 76, .08], ['triangle', 79, .08], ['square', 84, .2]],
  fail:   [['triangle', 67, .12], ['triangle', 63, .12], ['triangle', 60, .25]],
  rare:   [['square', 84, .05], ['square', 88, .05], ['square', 91, .05], ['square', 96, .05], ['square', 100, .25]],
  level:  [['square', 72, .07], ['square', 76, .07], ['square', 79, .07], ['square', 84, .07], ['square', 79, .07], ['square', 84, .3]],
  quest:  [['triangle', 76, .1], ['triangle', 79, .1], ['square', 88, .3]],
};
function sfx(name) {
  if (!cfg.sfx || !unlocked || !ctx || !SFX[name]) return;
  let t = ctx.currentTime + .01;
  for (const [type, n, dur, vol = .3] of SFX[name]) {
    const g = ctx.createGain(); g.connect(sfxGain);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    let src;
    if (type === 'noise') {
      const b = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      src = ctx.createBufferSource(); src.buffer = b;
    } else { src = ctx.createOscillator(); src.type = type; src.frequency.value = NOTE(n); }
    src.connect(g); src.start(t); src.stop(t + dur + .02); t += dur * .9;
  }
}
window.Sound = {
  scene(name) { want = TRACKS[name] || TRACKS.other; play(); },
  sfx,
  get cfg() { return cfg; },
  set(k, v) {
    cfg[k] = v; saveCfg();
    if (sfxGain) sfxGain.gain.value = cfg.vol;
    if (k === 'bgm' && !v) { fadeTo(0); setTimeout(() => el && !cfg.bgm && el.pause(), 450); } else play();
  },
};
})();
