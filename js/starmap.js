'use strict';
// 星図（canvas）: 惑星・航路・任務中のユニットの移動を描く
(() => {
const W = 360, H = 270;
// 惑星の位置と大きさ（論理座標）
const POS = [{x:62, y:212, r:32}, {x:168, y:226, r:20}, {x:290, y:182, r:27}, {x:214, y:110, r:27}, {x:92, y:88, r:30}, {x:274, y:44, r:27}];
const IMG = POS.map((_, i) => { const im = new Image(); im.src = `assets/planets/p${i}.png`; return im; });
let stars = null, frame = 0, raf = 0, last = 0, canvas = null;
const rnd = (() => { let s = 7; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; })();
function makeStars() { stars = Array.from({length: 140}, () => ({x: rnd() * W, y: rnd() * H, r: rnd() < .1 ? 1.3 : .7, t: rnd() * 6.28, s: .5 + rnd()})); }

function drawPlanet(x, i, open, f) {
  const P = POS[i], im = IMG[i];
  if (!im.complete || !im.naturalWidth) return;
  const k = (P.r * 2) / Math.min(im.naturalWidth, im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
  x.save();
  if (!open) { x.globalAlpha = .28; x.filter = 'grayscale(1)'; }
  x.drawImage(im, P.x - w / 2, P.y - h / 2, w, h);
  x.restore();
}
// 拠点(惑星0)から目的の惑星へ向かう曲線上の点
function travel(to, t) {
  const a = POS[0], b = POS[to], cx = (a.x + b.x) / 2 + (b.y - a.y) * .25, cy = (a.y + b.y) / 2 - (b.x - a.x) * .25;
  const u = 1 - t; return {x: u*u*a.x + 2*u*t*cx + t*t*b.x, y: u*u*a.y + 2*u*t*cy + t*t*b.y};
}
function ship(x, p, ang, color) {
  x.save(); x.translate(p.x, p.y); x.rotate(ang);
  x.fillStyle = color; x.shadowColor = color; x.shadowBlur = 6;
  x.beginPath(); x.moveTo(5, 0); x.lineTo(-4, -3); x.lineTo(-2, 0); x.lineTo(-4, 3); x.closePath(); x.fill();
  x.restore();
}
function draw() {
  if (!canvas || !window.Game?.S) return;
  const x = canvas.getContext('2d'), dpr = canvas.width / W, f = frame, now = Date.now();
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const g = x.createRadialGradient(W * .6, H * .3, 20, W * .5, H * .5, W * .8);
  g.addColorStop(0, '#16224a'); g.addColorStop(1, '#05070f'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  if (!stars) makeStars();
  for (const s of stars) { x.globalAlpha = .35 + .5 * Math.abs(Math.sin(s.t + f * .03 * s.s)); x.fillStyle = '#cfe6ff'; x.fillRect(s.x, s.y, s.r, s.r); }
  x.globalAlpha = 1;
  const info = Game.mapInfo(now);
  // 航路
  for (let i = 0; i < 5; i++) {
    const a = POS[i], b = POS[i + 1], open = info.planets[i + 1].open;
    x.strokeStyle = open ? 'rgba(94,224,255,.45)' : 'rgba(120,140,170,.2)'; x.lineWidth = 1; x.setLineDash(open ? [] : [3, 4]);
    x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke();
  }
  x.setLineDash([]);
  // 惑星とラベル
  info.planets.forEach((p, i) => {
    const P = POS[i];
    if (p.open && p.busy) { x.strokeStyle = `rgba(94,224,255,${.3 + .25 * Math.sin(f * .15)})`; x.lineWidth = 1.5; x.beginPath(); x.arc(P.x, P.y, P.r + 5, 0, 7); x.stroke(); }
    drawPlanet(x, i, p.open, f);
    x.font = '600 9px Orbitron, sans-serif'; x.textAlign = 'center';
    x.fillStyle = p.open ? '#dff4ff' : '#6a7a90';
    x.font = '10px system-ui, sans-serif';
    x.fillText(p.open ? p.name : '？？？', P.x, P.y + P.r + 12);
    if (p.open && p.next) {   // 探査中の星: 進み具合と守護個体
      const bw = 40, bx = P.x - bw / 2, by = P.y + P.r + 16;
      x.fillStyle = '#0b1424'; x.fillRect(bx, by, bw, 3); x.fillStyle = '#5ee0ff'; x.fillRect(bx, by, bw * Math.min(1, p.prog / 100), 3);
      if (!p.boss) { x.fillStyle = f % 20 < 10 ? '#ff5a4a' : '#a02a20'; x.beginPath(); x.arc(P.x + P.r * .75, P.y - P.r * .75, 3.2, 0, 7); x.fill(); }
    }
  });
  // 任務中のユニット（行き・作業・帰り）
  info.jobs.forEach((j, k) => {
    let p, ang;
    if (j.planet === 0) { const a = f * .05 + k * 1.7; p = {x: POS[0].x + Math.cos(a) * (POS[0].r + 7), y: POS[0].y + Math.sin(a) * (POS[0].r + 5)}; ang = a + 1.57; }
    else if (j.t < .25) { const t = j.t / .25; p = travel(j.planet, t); const q = travel(j.planet, Math.min(1, t + .02)); ang = Math.atan2(q.y - p.y, q.x - p.x); }
    else if (j.t > .75) { const t = 1 - (j.t - .75) / .25; p = travel(j.planet, t); const q = travel(j.planet, Math.max(0, t - .02)); ang = Math.atan2(q.y - p.y, q.x - p.x); }
    else { const P = POS[j.planet], a = f * .06 + k * 1.3; p = {x: P.x + Math.cos(a) * (P.r + 6), y: P.y + Math.sin(a) * (P.r + 4)}; ang = a + 1.57; }
    ship(x, p, ang, j.fight ? '#ff7a5a' : '#5ee0ff');
  });
}
function loop(t) {
  raf = requestAnimationFrame(loop);
  if (document.hidden || !canvas || !canvas.isConnected || t - last < 50) return;
  last = t; frame++; draw();
}
function mount() {
  const c = document.getElementById('starmap');
  if (!c) { canvas = null; return; }
  if (c !== canvas) {
    canvas = c;
    const dpr = Math.min(3, window.devicePixelRatio || 1), cssW = Math.min(c.parentElement.clientWidth, 560);
    c.width = W * dpr * (cssW / W) > 0 ? Math.round(W * dpr * Math.max(1, cssW / W)) : W; c.height = Math.round(c.width * H / W);
    c.style.width = cssW + 'px'; c.style.height = Math.round(cssW * H / W) + 'px';
    c.addEventListener('click', e => {
      const r = c.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W, py = (e.clientY - r.top) / r.height * H;
      const i = POS.findIndex(P => Math.hypot(px - P.x, py - P.y) < P.r + 10);
      if (i >= 0) Game.mapTap(i);
    });
  }
  draw();
  if (!raf) raf = requestAnimationFrame(loop);
}
window.Starmap = {mount};
})();
