'use strict';
// 村の風景と狩猟マップの描画（canvas）。素材: Ninja Adventure (CC0) ＋ 自作スプライト(sprites.js)
(() => {
const SRC = {
  floor:'assets/tiles/floor.png', village:'assets/tiles/village.png', pig:'assets/chars/pig.png', shadow:'assets/chars/shadow.png',
  c0:'assets/chars/samurai_green.png', c1:'assets/chars/ninja_blue.png', c2:'assets/chars/samurai_blue.png',
  c3:'assets/chars/samurai_red.png', c4:'assets/chars/ninja_purple.png',
};
const IMG = {};
let loaded = 0, isReady = false;
for (const [k, src] of Object.entries(SRC)) {
  const im = new Image();
  im.onload = im.onerror = () => { if (++loaded === Object.keys(SRC).length) { isReady = true; baked = {}; } };
  im.src = src; IMG[k] = im;
}
const T = 16;
const seeded = n => { let s = n >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };
const tile = (x, img, sx, sy, dx, dy) => x.drawImage(IMG[img], sx, sy, T, T, Math.round(dx), Math.round(dy), T, T);
// 大きさを指定して切り出す（元画像の sx,sy,w,h → 描画先 dx,dy）
const part = (x, img, sx, sy, w, h, dx, dy) => x.drawImage(IMG[img], sx, sy, w, h, Math.round(dx), Math.round(dy), w, h);
const spr = (x, name, dx, dy) => x.drawImage(Sprites.sprite(name), Math.round(dx), Math.round(dy));
// キャラクター: 4列(下,上,左,右) × 行(0-3 歩き, 4 攻撃)
const DIR = {down:0, up:1, left:2, right:3};
function drawChar(x, i, dx, dy, dir='down', frame=0) {
  part(x, 'shadow', 0, 0, 12, 8, dx + 2, dy + 12);
  tile(x, 'c' + (i % 5), DIR[dir] * T, (frame % 7) * T, dx, dy);
}
let baked = {};
function bake(key, w, h, fn) {
  if (baked[key]) return baked[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false; fn(x);
  return baked[key] = c;
}
function grass(x, w, h, seed) {
  const R = seeded(seed);
  for (let ty = 0; ty < h; ty += T) for (let tx = 0; tx < w; tx += T) {
    const r = R(); tile(x, 'floor', r < .82 ? 0 : 16 * (1 + Math.floor(R() * 4)), 192, tx, ty);
  }
}

// ======================= 村 =======================
const VW = 192, VH = 208;
// 村はずれの採集ポイント（岩3・木3・草むら2）の位置
const NODE_POS = {rock: [[72,160],[94,176],[72,188]], tree: [[116,142],[150,146],[132,172]], forage: [[170,188],[104,192]]};
// 畑の配置: 4列ずつ、右側に広がる
function fieldLayout(n) {
  const cols = Math.min(4, n), rows = Math.ceil(n / 4);
  const x0 = VW - 8 - (cols + 2) * T, y0 = 36;
  const plots = [];
  for (let i = 0; i < n; i++) plots.push({x: x0 + T + (i % 4) * T, y: y0 + T + Math.floor(i / 4) * T});
  return {cols, rows, x0, y0, plots};
}
// 9スライスで「草に囲まれた土」を描く（floor.png の 0,112 の3x3）
function dirtPatch(x, x0, y0, cw, ch) {
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    const sx = i === 0 ? 0 : i === cw - 1 ? 32 : 16, sy = j === 0 ? 112 : j === ch - 1 ? 144 : 128;
    tile(x, 'floor', sx, sy, x0 + i * T, y0 + j * T);
  }
}
function houses(nHunters) {
  // 狩人が増えると村が育つ
  const list = [];
  if (nHunters >= 5) list.push({sx:192, sy:96, w:64, h:96, x:2, y:-30, door:{x:30, y:62}});
  else list.push({sx:176, sy:48, w:48, h:48, x:10, y:18, door:{x:30, y:62}});
  if (nHunters >= 3) list.push({sx:176, sy:0, w:48, h:48, x: nHunters >= 5 ? 66 : 60, y:4});
  return list;
}
function bakeVillage(S) {
  const n = S.plots.length, hs = S.hunters.length, key = `v${n}-${hs}-${VH}`;
  return bake(key, VW, VH, x => {
    grass(x, VW, VH, 7);
    const L = fieldLayout(n);
    dirtPatch(x, L.x0, L.y0, L.cols + 2, L.rows + 2);
    // 木とやぶ（枠の装飾）
    part(x, 'village', 64, 80, 16, 16, 4, 124);
    part(x, 'village', 80, 80, 16, 16, 100, 118);
    // 村はずれ: 鉱山の入口
    part(x, 'village', 0, 0, 64, 48, 2, 152);
    part(x, 'village', 64, 64, 16, 16, 92, 112);
    part(x, 'village', 96, 128, 16, 16, VW - 56, 14);
    for (const h of houses(hs)) part(x, 'village', h.sx, h.sy, h.w, h.h, h.x, h.y);
  });
}
function cropSprite(p, now) {
  const g = Game.growMs(p.crop), k = (now - p.at) / g;
  if (k >= 1) return {name: {herb:'herb', honey:'flower', berry:'bush'}[p.crop], ready: true};
  if (k < .3) return {name: 'seed'};
  if (k < .7) return {name: 'sprout'};
  return {name: {herb:'herb', honey:'flower', berry:'bush'}[p.crop], half: true};
}
const bar1 = (x, bx, by, k) => { x.fillStyle = '#1b1424'; x.fillRect(bx, by, 12, 1); x.fillStyle = '#9cdc5a'; x.fillRect(bx, by, Math.round(12 * k), 1); };
const pig = {x: 40, y: 104, tx: 40, ty: 104, t: 0};
const hits = {village: [], map: []};
function drawVillage(x, S, now, f) {
  x.drawImage(bakeVillage(S), 0, 0);
  const L = fieldLayout(S.plots.length), hv = [];
  // 採集ポイント（回復すると復活。回復中は残り時間のバー）
  const idx = {rock: 0, tree: 0, forage: 0};
  (S.nodes || []).forEach((n, i) => {
    const [nx, ny] = NODE_POS[n.type][idx[n.type]++] || [0, 0];
    const auto = Game.autoNode(n.type), g = Game.nodeRegen(n), k = auto ? 1 : Math.min(1, (now - n.at) / g), ready = k >= 1;   // 村人が働く所は常に採れる見た目
    if (n.type === 'tree') {
      if (ready) part(x, 'village', 64, 96, 32, 32, nx, ny - 14 + (f % 30 === 0 ? -1 : 0));
      else part(x, 'village', 96, 128, 16, 16, nx + 8, ny + 2);
      hv.push({x: nx, y: ny - 14, w: 32, h: 32, act: 'node', i});
      if (!ready) bar1(x, nx + 8, ny + 19, k);
    } else {
      const name = n.type === 'rock' ? (ready ? 'rock' + S.up.mine : 'rubble') : (ready ? 'forage' : 'tuft');
      spr(x, name, nx, ny);
      hv.push({x: nx, y: ny, w: 16, h: 16, act: 'node', i});
      if (!ready) bar1(x, nx + 2, ny + 15, k);
    }
    if (ready && !Game.autoNode(n.type) && f % 40 < 6) { x.globalAlpha = .8; spr(x, 'spark', nx + (n.type === 'tree' ? 8 : 0), ny - (n.type === 'tree' ? 12 : 2)); x.globalAlpha = 1; }
  });
  S.plots.forEach((p, i) => {
    const {x: px, y: py} = L.plots[i];
    hv.push({x: px, y: py, w: T, h: T, act: 'plot', i});
    if (!p.crop) { x.fillStyle = 'rgba(255,240,200,.55)'; x.fillRect(px + 7, py + 5, 2, 6); x.fillRect(px + 5, py + 7, 6, 2); return; }
    const c = cropSprite(p, now);
    if (c.half) { x.save(); x.beginPath(); x.rect(px, py + 5, T, 11); x.clip(); spr(x, c.name, px, py + 3); x.restore(); }
    else spr(x, c.name, px, py - (c.ready ? (f % 8 < 4 ? 1 : 0) : 0));
    if (c.ready && !S.jobs.farm) { x.globalAlpha = (f % 6) / 6; spr(x, 'spark', px, py - 2); x.globalAlpha = 1; }
    if (!c.ready) bar1(x, px + 2, py + 15, Math.min(1, (now - p.at) / Game.growMs(p.crop)));
  });
  drawVillagers(x, S, L, f, hv);
  // ぶた（村のペット）
  pig.t++;
  if (Math.hypot(pig.tx - pig.x, pig.ty - pig.y) < 1) { if (pig.t % 60 === 0) { pig.tx = 8 + Math.random() * 80; pig.ty = 96 + Math.random() * 24; } }
  else { const d = Math.hypot(pig.tx - pig.x, pig.ty - pig.y); pig.x += (pig.tx - pig.x) / d * .5; pig.y += (pig.ty - pig.y) / d * .5; }
  x.save();
  const px0 = Math.round(pig.x), py0 = Math.round(pig.y), right = pig.tx > pig.x + .5;
  if (right) { x.translate(px0 + T, py0); x.scale(-1, 1); } else x.translate(px0, py0);
  tile(x, 'pig', (Math.floor(f / 4) % 2) * T, 0, 0, 0);
  x.restore();
  // 村にいる狩人（待機中・報告待ち）
  const home = S.hunters.map((h, i) => ({h, i})).filter(o => !o.h.hunt);
  home.forEach((o, k) => {
    const hx = 18 + k * 18, hy = 70 + (k % 2) * 6;
    drawChar(x, o.i, hx, hy, 'down', o.h.done ? 0 : (Math.floor(f / 12) % 2) * 2);
    if (o.h.done) spr(x, 'bang', hx + 10, hy - 12 - (f % 10 < 5 ? 1 : 0));
    hv.push({x: hx - 2, y: hy - 12, w: 20, h: 28, act: o.h.done ? 'claim' : 'dispatch', i: o.i});
  });
  hits.village = hv;
}

// 村人（雇った仕事ごとに持ち場で働く）。狩人の絵を色替えして使う
const VSHEET = {};
function villSheet(base, hue, sat) {
  const key = base + hue + sat;
  if (VSHEET[key]) return VSHEET[key];
  const im = IMG[base], c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  try {
    const d = x.getImageData(0, 0, c.width, c.height), a = d.data;
    for (let i = 0; i < a.length; i += 4) {
      if (!a[i+3]) continue;
      const r = a[i]/255, g = a[i+1]/255, b = a[i+2]/255, mx = Math.max(r,g,b), mn = Math.min(r,g,b), l = (mx+mn)/2;
      if (mx - mn < .12) continue;   // 肌・輪郭・白はそのまま
      const h0 = mx === r ? ((g-b)/(mx-mn)+6)%6 : mx === g ? (b-r)/(mx-mn)+2 : (r-g)/(mx-mn)+4;
      if (h0 * 60 > 15 && h0 * 60 < 45 && l > .55) continue;   // 肌色
      const s = (mx-mn) / (1 - Math.abs(2*l-1)) * sat, C = (1 - Math.abs(2*l-1)) * s, hh = hue / 60, X = C * (1 - Math.abs(hh % 2 - 1)), m = l - C/2;
      const [R, G, B] = hh < 1 ? [C,X,0] : hh < 2 ? [X,C,0] : hh < 3 ? [0,C,X] : hh < 4 ? [0,X,C] : hh < 5 ? [X,0,C] : [C,0,X];
      a[i] = (R+m)*255; a[i+1] = (G+m)*255; a[i+2] = (B+m)*255;
    }
    x.putImageData(d, 0, 0);
  } catch (e) {}
  return VSHEET[key] = c;
}
// base: 元の絵, hue/sat: 色, tool: 横に置く道具, work: 道具を振る
const VILLAGERS = {
  farm:   {base:'c0', hue:48,  sat:.7, dir:'right', work:true},
  mine:   {base:'c1', hue:28,  sat:.5, x:54,  y:166, dir:'right', work:true},
  wood:   {base:'c0', hue:8,   sat:.6, x:98,  y:146, dir:'right', work:true},
  forage: {base:'c1', hue:95,  sat:.5, x:152, y:186, dir:'right', work:true},
  cook:   {base:'c0', hue:0,   sat:.05, x:122, y:104, dir:'right', tool:['nabe', 136, 110]},
  trade:  {base:'c1', hue:275, sat:.6, x:160, y:104, dir:'down', tool:['bag', 174, 110]},
  guild:  {base:'c1', hue:330, sat:.7, x:62,  y:54,  dir:'down', tool:['scroll', 74, 58]},
  smith:  {base:'c0', hue:18,  sat:.4, x:38,  y:126, dir:'right', work:true, tool:['anvil', 50, 132]},
};
function drawVillagers(x, S, L, f, hv) {
  for (const [id, v] of Object.entries(VILLAGERS)) {
    if (!S.jobs?.[id]) continue;
    const vx = id === 'farm' ? L.x0 - 10 : v.x, vy = id === 'farm' ? L.y0 + 14 : v.y;
    if (v.tool) spr(x, v.tool[0], v.tool[1], v.tool[2]);
    const swing = v.work && (f + vx) % 16 < 5;
    part(x, 'shadow', 0, 0, 12, 8, vx + 2, vy + 12);
    x.drawImage(villSheet(v.base, v.hue, v.sat), DIR[v.dir] * T, (swing ? 4 : (Math.floor((f + vy) / 14) % 2) * 2) * T, T, T, vx, vy, T, T);
    if (swing && f % 16 === 2) { x.fillStyle = '#fff3a0'; x.fillRect(vx + 16, vy + 6, 2, 2); x.fillRect(vx + 18, vy + 3, 1, 1); }
    hv.push({x: vx - 2, y: vy - 2, w: 20, h: 20, act: 'villager', id});
  }
}

// ======================= マップ =======================
const MW = 192, MH = 176;
const HOME = {x: 96, y: 158};
// 地域: 中心・半径・地面タイル（floor.png）・縁の色
const REGIONS = {
  boar:  {x: 38,  y: 118, r: 24, tile: [176, 192], edge: '#2f5a24', alt: [[192,192],[208,192],[224,192]]},
  sand:  {x: 156, y: 122, r: 24, tile: [0, 80],    edge: '#a8602c', alt: [[16,80],[32,80],[48,80]]},
  frost: {x: 34,  y: 54,  r: 25, tile: [0, 304],   edge: '#8a8aa0', alt: [[16,304],[32,304],[48,304]]},
  ember: {x: 158, y: 58,  r: 24, tile: [176, 304], edge: '#3a2418', alt: [[192,304],[208,304]], core: [192, 352]},
  volt:  {x: 96,  y: 86,  r: 20, tile: [176, 80],  edge: '#a05a6a', alt: [[192,80],[208,80],[224,80]]},
  star:  {x: 96,  y: 26,  r: 22, tile: [16, 352],  edge: '#4a6a9a', alt: [[96,352]]},
};
let floorData = null;
function floorPixels() {
  if (floorData) return floorData;
  const c = document.createElement('canvas'); c.width = IMG.floor.width; c.height = IMG.floor.height;
  const x = c.getContext('2d'); x.drawImage(IMG.floor, 0, 0);
  try { floorData = x.getImageData(0, 0, c.width, c.height); } catch (e) { floorData = 'tainted'; }
  return floorData;
}
// でこぼこした円の内側を、地域のタイル柄で塗る（ピクセル単位でくっきり）
function blob(x, R, seed, opt = {}) {
  const fd = floorPixels(), rnd = seeded(seed), a1 = rnd() * 6, a2 = rnd() * 6;
  const inside = (px, py, rr = R.r) => { const dx = px - R.x, dy = py - R.y, th = Math.atan2(dy, dx); return Math.hypot(dx, dy) <= rr * (1 + .13 * Math.sin(3 * th + a1) + .07 * Math.sin(5 * th + a2)); };
  let img; try { img = x.getImageData(0, 0, MW, MH); } catch (e) { return; }
  const d = img.data;
  const pick = (px, py) => {
    const ti = Math.floor(px / T) * 7 + Math.floor(py / T) * 13, alt = R.alt && (ti % 5 === 0) ? R.alt[ti % R.alt.length] : null;
    let [sx, sy] = alt || R.tile;
    if (R.core && inside(px, py, R.r * .45)) [sx, sy] = R.core;
    return [sx + ((px % T) + T) % T, sy + ((py % T) + T) % T];
  };
  const edge = hex(R.edge);
  for (let py = Math.max(0, R.y - R.r * 1.3 | 0); py < Math.min(MH, R.y + R.r * 1.3); py++)
    for (let px = Math.max(0, R.x - R.r * 1.3 | 0); px < Math.min(MW, R.x + R.r * 1.3); px++) {
      if (!inside(px, py)) continue;
      const o = (py * MW + px) * 4;
      const border = !inside(px - 1, py) || !inside(px + 1, py) || !inside(px, py - 1) || !inside(px, py + 1);
      let c;
      if (border) c = edge;
      else if (fd === 'tainted') c = hex(R.edge).map((v, i) => i < 3 ? Math.min(255, v + 60) : v);
      else { const [sx, sy] = pick(px, py), q = (sy * fd.width + sx) * 4; c = [fd.data[q], fd.data[q+1], fd.data[q+2], 255]; }
      if (opt.fog) { const v = ((px + py) % 2 ? 228 : 200); c = border ? [150,150,170,255] : [v, v, v + 12, 255]; }
      d[o] = c[0]; d[o+1] = c[1]; d[o+2] = c[2]; d[o+3] = 255;
    }
  x.putImageData(img, 0, 0);
}
const hex = h => [parseInt(h.slice(1,3),16), parseInt(h.slice(3,5),16), parseInt(h.slice(5,7),16), 255];
// 村から各地域への道（2次ベジェ。長さで等間隔に分けた点列）
const PATHS = {};
function pathOf(id) {
  if (PATHS[id]) return PATHS[id];
  const R = REGIONS[id], cx = (HOME.x + R.x) / 2 + (R.x < HOME.x ? -14 : R.x > HOME.x ? 14 : 10), cy = (HOME.y + R.y) / 2;
  const raw = [];
  for (let t = 0; t <= 1.0001; t += .005) raw.push({x: (1-t)*(1-t)*HOME.x + 2*(1-t)*t*cx + t*t*R.x, y: (1-t)*(1-t)*HOME.y + 2*(1-t)*t*cy + t*t*(R.y + 6)});
  const pts = [raw[0]]; let acc = 0;
  for (let i = 1; i < raw.length; i++) { acc += Math.hypot(raw[i].x - raw[i-1].x, raw[i].y - raw[i-1].y); if (acc >= 1) { pts.push(raw[i]); acc = 0; } }
  return PATHS[id] = pts;
}
function bakeMap(S) {
  const un = Game.MONS.map(m => Game.unlocked(m) ? 1 : 0).join('');
  return bake('m' + un, MW, MH, x => {
    grass(x, MW, MH, 3);
    Game.MONS.forEach((m, i) => blob(x, REGIONS[m.id], 11 + i * 7, {fog: !Game.unlocked(m)}));
    // 道（解放済みのみ）
    for (const m of Game.MONS) if (Game.unlocked(m)) {
      pathOf(m.id).forEach((p, k) => { if (k % 3) { x.fillStyle = k % 3 === 1 ? '#e8c890' : '#b8884e'; x.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); } });
    }
    // 森の木・装飾
    part(x, 'village', 64, 96, 32, 32, 14, 100); part(x, 'village', 64, 144, 32, 32, 46, 128);
    part(x, 'village', 0, 96, 64, 48, -30, 136); part(x, 'village', 0, 144, 64, 48, 150, 146);
    part(x, 'village', 80, 80, 16, 16, 120, 140); part(x, 'village', 64, 80, 16, 16, 66, 70);
    // 拠点の小屋
    part(x, 'village', 176, 48, 48, 48, HOME.x - 24, HOME.y - 40);
  });
}
function phase(h, now) {
  const p = Math.min(1, Math.max(0, (now - h.hunt.start) / (h.hunt.end - h.hunt.start)));
  if (p < .4) return {name: 'go', k: p / .4, p};
  if (p < .7) return {name: 'hunt', k: (p - .4) / .3, p};
  return {name: 'back', k: (p - .7) / .3, p};
}
function dirOf(a, b) { const dx = b.x - a.x, dy = b.y - a.y; return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'); }
function drawMap(x, S, now, f) {
  x.drawImage(bakeMap(S), 0, 0);
  const hv = [];
  // モンスター（解放済み）と ? マーク
  Game.MONS.forEach((m, i) => {
    const R = REGIONS[m.id];
    if (!Game.unlocked(m)) { x.fillStyle = '#6a6a88'; x.font = '12px DotGothic16, monospace'; x.fillText('?', R.x - 3, R.y + 4); return; }
    if (m.id === 'volt' && f % 50 < 3) { x.fillStyle = 'rgba(255,240,120,.35)'; x.beginPath(); x.arc(R.x, R.y, R.r, 0, 7); x.fill(); }
    if (m.id === 'star') { x.fillStyle = '#ffffff'; const t = f % 40; x.fillRect(R.x - 14 + (t % 7) * 4, R.y - 10 + (t % 5) * 4, 1, 1); }
    const tmp = Game.temperedAt(now)?.mon === m.id;
    if (tmp) {   // 歴戦個体: 赤いオーラと証のマーク
      x.strokeStyle = f % 8 < 4 ? '#ff5a3a' : '#c8452e'; x.lineWidth = 1;
      x.beginPath(); x.arc(R.x, R.y - 2, 10 + (f % 8 < 4 ? 1 : 0), 0, 7); x.stroke();
    }
    spr(x, m.id, R.x - 8, R.y - 10 + (f % 16 < 8 ? 0 : -1));
    if (tmp) spr(x, 'mark', R.x + 4, R.y - 22 - (f % 10 < 5 ? 1 : 0));
    hv.push({x: R.x - R.r, y: R.y - R.r, w: R.r * 2, h: R.r * 2, act: 'region', id: m.id});
  });
  // 狩人の様子
  const at = {};
  S.hunters.forEach((h, i) => {
    if (!h.hunt) return;
    const P = pathOf(h.hunt.mon), ph = phase(h, now), R = REGIONS[h.hunt.mon];
    const slot = at[h.hunt.mon] = (at[h.hunt.mon] || 0) + 1;
    let pos, dir = 'up', fr = Math.floor(f / 4) % 4;
    if (ph.name === 'go') { const j = Math.min(P.length - 1, Math.floor(ph.k * (P.length - 1))); pos = P[j]; dir = dirOf(P[Math.max(0, j - 1)], P[Math.min(P.length - 1, j + 1)]); }
    else if (ph.name === 'back') { const j = Math.max(0, Math.floor((1 - ph.k) * (P.length - 1))); pos = P[j]; dir = dirOf(P[Math.min(P.length - 1, j + 1)], P[Math.max(0, j - 1)]); }
    else { pos = {x: R.x - 14 + (slot - 1) * 8 - (slot > 2 ? 24 : 0), y: R.y + 2}; dir = 'right'; fr = f % 10 < 5 ? 4 : 0; }
    const off = ph.name === 'hunt' ? 0 : (slot - 1) * 6;
    drawChar(x, i, pos.x - 8 + off, pos.y - 14 + (slot - 1) * 2, dir, fr);
    if (ph.name === 'hunt' && f % 10 < 5) { x.fillStyle = '#ffffff'; x.fillRect(R.x - 2, R.y - 4, 2, 2); x.fillRect(R.x + 3, R.y - 8, 1, 1); }
  });
  // 拠点に帰ってきた（報告待ち）
  S.hunters.forEach((h, i) => { if (h.done) { spr(x, 'bang', HOME.x + 14, HOME.y - 46 - (f % 10 < 5 ? 1 : 0)); } });
  hv.push({x: HOME.x - 24, y: HOME.y - 40, w: 48, h: 44, act: 'home'});
  hits.map = hv;
}

// ======================= マウントとループ =======================
let frame = 0, raf = 0, last = 0;
function sizeCanvas(c, w, h) {
  c.width = w; c.height = h;
  const fit = Math.min(c.parentElement.clientWidth - 8, 560) / w;   // 画面幅に合わせる（ドットはくっきり描画）
  c.style.width = Math.floor(w * fit) + 'px'; c.style.height = Math.floor(h * fit) + 'px';
}
function mount() {
  const v = document.getElementById('village'), m = document.getElementById('worldmap');
  if (v && !v.dataset.m) { v.dataset.m = 1; sizeCanvas(v, VW, VH); v.addEventListener('click', e => tap(e, v, VW, VH, 'village')); }
  if (m && !m.dataset.m) { m.dataset.m = 1; sizeCanvas(m, MW, MH); m.addEventListener('click', e => tap(e, m, MW, MH, 'map')); }
  draw();
  if (!raf) raf = requestAnimationFrame(loop);
}
function tap(e, c, w, h, kind) {
  const r = c.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * w, py = (e.clientY - r.top) / r.height * h;
  // 後に描いたもの（人物）を優先
  const hit = [...hits[kind]].reverse().find(o => px >= o.x && px < o.x + o.w && py >= o.y && py < o.y + o.h);
  if (hit) Game.sceneTap(hit);
}
function draw() {
  if (!isReady || !window.Game?.S) return;
  const S = Game.S, now = Date.now();
  const v = document.getElementById('village'), m = document.getElementById('worldmap');
  if (v) { const x = v.getContext('2d'); x.imageSmoothingEnabled = false; drawVillage(x, S, now, frame); }
  if (m) { const x = m.getContext('2d'); x.imageSmoothingEnabled = false; drawMap(x, S, now, frame); }
}
function loop(t) {
  raf = requestAnimationFrame(loop);
  if (document.hidden || t - last < 83) return;   // 約12fps
  last = t; frame++; draw();
}
function floaty(hit, text) {
  const c = document.getElementById('village'); if (!c) return;
  const r = c.getBoundingClientRect(), k = r.width / VW, d = document.createElement('div');
  d.className = 'floaty'; d.textContent = text;
  d.style.left = (r.left + window.scrollX + (hit.x + hit.w / 2) * k) + 'px'; d.style.top = (r.top + window.scrollY + hit.y * k) + 'px';
  document.body.append(d); setTimeout(() => d.remove(), 1200);
}
window.Scenes = {mount, phase, REGIONS, floaty, get ready() { return isReady; }, invalidate: () => { baked = {}; }};
})();
