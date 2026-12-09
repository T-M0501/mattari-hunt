'use strict';
(() => {
const {STATS, MODELS, ENEMY_TYPES, MATCH, ENGINEER_BONUS, SQUAD_MAX, PLANETS, ITEMS, ENEMIES, SITES, TYPE_NAMES, RARE_RATE, PITY, GREAT_RATE,
  TOWER_MAX, towerCost, RESEARCH, buildCost, RANK_MAX, rankCost, LV_MAX, needXp} = DATA;
const SAVE_KEY = 'mattari-colony-save-v1';
const VERSION = 1;
const TRADE_EVERY = 10 * 60e3;
const BG_PLANETS = [0, 1, 2, 3, 4, 5];   // 地表の背景画像がある惑星（assets/bg/p{番号}.jpg）
const ii = (id, size) => ICONS.item(id, size), ui = (n, size, cls) => ICONS.ui(n, size, cls);

// ================= 状態・セーブ =================
let S = null, tab = 'base', bootMsg = '';
const $ = s => document.querySelector(s);
const now = () => Date.now();
const freshPlanets = () => PLANETS.map(() => ({prog: 0, boss: false}));
function newUnit(model, units) {
  const n = units.filter(u => u.model === model).length + 1, id = units.reduce((a, u) => Math.max(a, u.id), 0) + 1;
  return {id, model, name: `${MODELS[model].name}-${String(n).padStart(2, '0')}`, lv: 1, xp: 0, rank: 0, job: null, done: null, hold: false};
}
function fresh() {
  const units = [];
  units.push(newUnit('miner', units)); units.push(newUnit('harvester', units));
  return {v: VERSION, cr: 400, inv: {}, units, tower: 0, res: {}, planets: freshPlanets(), open: 1, dex: {}, sites: {}, board: null,
    ai: true, focus: 'bal', keep: 50, tradeOn: true, tradeAt: 0, missions: 0, lastSeen: now(), log: []};
}
const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(+v || 0)));
const esc = v => String(v).replace(/[<>&"']/g, c => ({'<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;'}[c]));
const KEEPS = [20, 50, 100, 200, 500, 1000];
const finite = v => typeof v === 'number' && Number.isFinite(v);
// 帰還結果（受け取り前）を検証。おかしければ捨てる
function cleanDone(d) {
  if (!d || !SITES[d.site] || !Array.isArray(d.ids) || !Array.isArray(d.models) || !d.models.length || !d.models.every(m => MODELS[m])) return null;
  const items = {}; for (const [k, n] of Object.entries(d.items && typeof d.items === 'object' ? d.items : {})) if (ITEMS[k] && n > 0) items[k] = Math.floor(n);
  return {site: d.site, ids: d.ids.map(x => x | 0), names: esc(d.names || ''), models: d.models.slice(0, SQUAD_MAX), ok: !!d.ok, great: !!d.great, items,
    cr: Math.max(0, +d.cr || 0), xp: Math.max(0, +d.xp || 0), rare: !!d.rare, prog: Math.max(0, +d.prog || 0), note: esc(d.note || '')};
}
function cleanJob(j) {
  if (!j || !SITES[j.site] || !finite(j.start) || !finite(j.end) || j.end <= j.start) return null;
  const x = {site: j.site, start: j.start, end: j.end};
  if (j.leader !== undefined) x.leader = j.leader | 0;
  else { x.party = [...new Set(Array.isArray(j.party) ? j.party.map(i => i | 0) : [])].slice(0, SQUAD_MAX); x.loop = !!j.loop && SITES[j.site].type !== 'boss'; }
  return x;
}
function cleanBoard(b) {
  if (!b || typeof b.day !== 'string' || !Array.isArray(b.quests)) return null;
  const ok = b.quests.every(q => q && finite(q.n) && finite(q.cr) && q.reward && typeof q.reward === 'object' && Object.keys(q.reward).every(k => ITEMS[k])
    && (q.type === 'missions' ? TYPE_NAMES[q.mtype] && finite(q.prog) : q.type === 'deliver' && ITEMS[q.item]));
  return ok ? {day: b.day, quests: b.quests.map(q => ({...q, done: !!q.done}))} : null;
}
// 古いセーブや不正な文字列を、今の形に補完・検証する（失敗したら例外）
function normalize(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.units) || !o.units.length) throw new Error('bad save');
  const s = fresh();
  s.cr = Math.max(0, +o.cr || 0);
  s.inv = {}; for (const [k, n] of Object.entries(o.inv || {})) if (ITEMS[k] && n > 0) s.inv[k] = Math.floor(n);
  s.tower = clampInt(o.tower, 0, TOWER_MAX);
  for (const r of RESEARCH) { const l = clampInt(o.res?.[r.id], 0, r.max); if (l) s.res[r.id] = l; }
  s.open = clampInt(o.open, 1, PLANETS.length);
  if (Array.isArray(o.planets)) s.planets.forEach((p, i) => { const x = o.planets[i]; if (x) { p.prog = Math.max(0, Math.min(100, +x.prog || 0)); p.boss = !!x.boss; } });
  const ids = new Set();
  s.units = o.units.filter(u => u && MODELS[u.model]).map(u => {
    const x = {id: u.id | 0, model: u.model, name: esc(String(u.name || MODELS[u.model].name).slice(0, 30)), lv: clampInt(u.lv, 1, LV_MAX), xp: Math.max(0, +u.xp || 0),
      rank: clampInt(u.rank, 0, RANK_MAX), job: cleanJob(u.job), done: null, hold: !!u.hold};
    if (!x.job) x.done = cleanDone(u.done);
    return x;
  }).filter(u => !ids.has(u.id) && ids.add(u.id));
  if (!s.units.length) throw new Error('no units');
  // 部隊の整合性: リーダーのいないメンバーは待機に戻す
  const byId = Object.fromEntries(s.units.map(u => [u.id, u]));
  for (const u of s.units) {
    if (u.job?.leader !== undefined && !byId[u.job.leader]?.job?.party?.includes(u.id)) u.job = null;
    if (u.job && u.job.leader === undefined) {
      u.job.party = u.job.party.filter(id => byId[id] && id !== u.id); u.job.party.unshift(u.id);
      // メンバー側の記録が無い・食い違う者は部隊から外す
      u.job.party = u.job.party.filter(id => id === u.id || byId[id].job?.leader === u.id);
    }
  }
  for (const u of s.units) if (u.job?.leader !== undefined && !byId[u.job.leader]?.job?.party?.includes(u.id)) u.job = null;
  for (const [k, d] of Object.entries(o.dex || {})) if (ENEMIES[k]) s.dex[k] = {n: d.n | 0, fail: d.fail | 0};
  for (const [k, d] of Object.entries(o.sites || {})) if (SITES[k]) s.sites[k] = {n: d.n | 0, dry: d.dry | 0};
  s.board = cleanBoard(o.board);
  s.ai = o.ai !== false; s.focus = ['bal', 'mine', 'bio', 'scan', 'fight'].includes(o.focus) ? o.focus : 'bal';
  if (KEEPS.includes(o.keep)) s.keep = o.keep;
  s.tradeOn = o.tradeOn !== false;
  s.tradeAt = +o.tradeAt || 0; s.missions = o.missions | 0;
  s.lastSeen = finite(o.lastSeen) ? Math.min(o.lastSeen, now()) : now();
  s.log = Array.isArray(o.log) ? o.log.slice(0, 40).map(l => esc(String(l).slice(0, 120))) : [];
  return s;
}
function load() {
  let t = null;
  try { t = localStorage.getItem(SAVE_KEY); } catch (e) {}
  if (!t) return fresh();
  try { return normalize(JSON.parse(t)); }
  catch (e) {
    try { localStorage.setItem(SAVE_KEY + '-broken-' + now(), t); } catch (_) {}
    bootMsg = 'セーブデータが読めなかったため新しく始めました（元のデータは退避済み）';
    return fresh();
  }
}
function save() { S.lastSeen = now(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} }

// ================= 計算 =================
const inv = id => S.inv[id] || 0;
const addInv = (id, n) => { S.inv[id] = (S.inv[id] || 0) + n; if (S.inv[id] <= 0) delete S.inv[id]; };
const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : String(Math.floor(n));
const crs = n => `${ii('cr', 16)}<span class="num">${fmt(n)}</span>`;
const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600); return (h ? h + ':' + String(Math.floor(s % 3600 / 60)).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0'); };
const pick = a => a[Math.floor(Math.random() * a.length)];
const R = id => S.res[id] || 0;
const capMs = () => [2, 4, 8, 12][R('offline')] * 3600e3;
const unitById = id => S.units.find(u => u.id === id);
const stat = (u, k) => MODELS[u.model].base[k] * (1 + .1 * (u.lv - 1)) * (1 + .4 * u.rank);
const topStat = u => ['mine', 'bio', 'scan', 'combat'].reduce((a, k) => stat(u, k) > stat(u, a) ? k : a, 'mine');
const isFight = site => site.type === 'fight' || site.type === 'boss';
const matchOf = (u, site) => MATCH[MODELS[u.model].cls]?.[ENEMIES[site.enemy]?.type] || 1;
function powerOf(us, site) {
  if (!isFight(site)) return stat(us[0], site.stat);
  const eng = us.filter(u => MODELS[u.model].cls === 'engineer').length;
  return us.reduce((a, u) => a + stat(u, 'combat') * matchOf(u, site), 0) * (1 + ENGINEER_BONUS * eng) * (1 + .15 * R('tactics'));
}
// 適正（必要値）以上なら 80%→98% まで上がる。下回ると急に下がる
const chanceR = r => r >= 1 ? Math.min(.98, .8 + .36 * (r - 1)) : Math.max(.03, .8 * r * r);
const chanceOf = (us, site) => chanceR(powerOf(us, site) / site.req);
const durOf = (us, site) => site.dur * 1000 * Math.max(.4, 1 / (1 + .03 * Math.min(...us.map(u => stat(u, 'speed'))))) * (1 - [0, .1, .19, .27][R('speed')]);
const yieldMult = (us, site) => {
  const r = powerOf(us, site) / site.req;
  const cargo = isFight(site) || site.type === 'scan' ? 1 : Math.min(3, 1 + stat(us[0], 'cargo') * .04);
  return cargo * (r > 1 ? Math.min(2, 1 + .5 * (r - 1)) : 1) * (1 + .15 * R('cargo'));
};
const slotsMax = () => 2 + S.tower;
const slotsUsed = () => S.units.filter(u => u.job).length;
const squadOf = u => (u.job?.party || [u.id]).map(unitById).filter(Boolean);
const canPay = c => S.cr >= (c.cr || 0) && (c.data || 0) <= inv('data') && Object.entries(c.need || {}).every(([k, n]) => inv(k) >= n);
const pay = c => { S.cr -= c.cr || 0; if (c.data) addInv('data', -c.data); for (const [k, n] of Object.entries(c.need || {})) addInv(k, -n); };
const costHtml = c => [c.cr ? `<span class="${S.cr >= c.cr ? 'good' : 'bad'}">${crs(c.cr)}</span>` : '', c.data ? `<span class="${inv('data') >= c.data ? 'good' : 'bad'}">${ii('data', 16)}${inv('data')}/${c.data}</span>` : '',
  ...Object.entries(c.need || {}).map(([k, n]) => `<span class="${inv(k) >= n ? 'good' : 'bad'}">${ii(k, 16)}${inv(k)}/${n}</span>`)].filter(Boolean).join(' ');
const siteOpen = site => site.planet < S.open;
// いま画面に出ている費用（管制塔・改修・製造）に必要な素材の数。自動交易はここまで売らず、AIはここが足りない素材を優先する
function reserve() {
  const need = {}, add = c => { for (const [k, n] of Object.entries(c.need || {})) need[k] = Math.max(need[k] || 0, n); };
  if (S.tower < TOWER_MAX) add(towerCost(S.tower));
  for (const u of S.units) if (u.rank < RANK_MAX) add(rankCost(u.rank));
  for (const [k, m] of Object.entries(MODELS)) if (m.tier < S.open) add(buildCost(k, S.units.length));
  return need;
}

// ================= 契約（日替わり） =================
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function seeded(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
  return () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
function ensureBoard() {
  const day = today();
  if (S.board?.day === day) return;
  const Rn = seeded(day + S.open), top = S.open - 1, P = PLANETS[top], f = Math.pow(2, top);
  const item = P.res[Math.floor(Rn() * 2)], n1 = 15 + Math.floor(Rn() * 16);
  // 今いるユニットでこなせる（成功率60%以上）種類から選ぶ
  const can = k => Object.values(SITES).some(st => st.type === k && siteOpen(st) && S.units.some(u => chanceOf([u], st) >= .6));
  const types = ['mine', 'bio', 'scan', 'fight'].filter(can), r2 = Rn(), type = types.length ? types[Math.floor(r2 * types.length)] : 'mine', n2 = 4 + Math.floor(Rn() * 5);
  const cps = Array.from({length: S.open}, (_, i) => i).filter(i => S.units.some(u => chanceOf([u], SITES[`p${i}fight`]) >= .6));
  const r3 = Rn(), cp = cps.length ? cps[Math.floor(r3 * cps.length)] : -1, core = cp >= 0 ? PLANETS[cp].res[2] : P.res[1 - PLANETS[top].res.indexOf(item)], n3 = cp >= 0 ? 5 + Math.floor(Rn() * 6) : 15 + Math.floor(Rn() * 16);
  S.board = {day, quests: [
    {type: 'deliver', item, n: n1, cr: Math.round(n1 * ITEMS[item].val * 3 + 100 * f), reward: {data: 3 + top * 2}},
    {type: 'missions', mtype: type, n: n2, prog: 0, cr: Math.round(150 * f), reward: {data: 5 + top * 3}},
    {type: 'deliver', item: core, n: n3, cr: Math.round(n3 * ITEMS[core].val * 3), reward: {[P.res[3]]: 1}},
  ].map(q => ({...q, done: false}))};
}
const questReady = q => !q.done && (q.type === 'missions' ? q.prog >= q.n : inv(q.item) >= q.n);
function questDo(q) {
  if (q.type === 'deliver') addInv(q.item, -q.n);
  q.done = true; S.cr += q.cr;
  for (const [k, n] of Object.entries(q.reward)) addInv(k, n);
}
const questTitle = q => q.type === 'missions' ? `${TYPE_NAMES[q.mtype]}任務を${q.n}回成功` : `${ITEMS[q.item].name}を${q.n}個納品`;
const questIcon = q => q.type === 'missions' ? ui({mine: 'factory', bio: 'planet', scan: 'map', fight: 'sword'}[q.mtype], 24) : ii(q.item, 24);
const rewardHtml = q => crs(q.cr) + ' ' + Object.entries(q.reward).map(([k, n]) => `${ii(k, 16)}×${n}`).join(' ');

// ================= 任務の進行 =================
function newReport() { return {n: 0, ok: 0, cr: 0, items: {}, lv: [], lvMap: {}, unlocks: [], bosses: [], rares: 0, greats: 0, sold: 0, quests: 0, sent: 0, live: []}; }
// ids: 出撃するユニット（先頭がリーダー）。メンバーには leader を記録し、結果はリーダーがまとめて受け取る
function startJob(ids, siteId, at, loop) {
  const us = ids.map(unitById), site = SITES[siteId], end = at + durOf(us, site), lead = us[0];
  lead.job = {site: siteId, start: at, end, party: [...ids], loop: !!loop};
  for (const u of us.slice(1)) u.job = {site: siteId, start: at, end, leader: lead.id};
}
const NOTES = {
  ok: ['予定どおり完了。', '問題なく帰還。', '作業は順調だった。'],
  great: ['想定以上の収穫！', '思わぬ大当たりを見つけた。', '完璧な仕事ぶりだった。'],
  fail: ['途中で引き返した。', '計器の不調で作業を中断した。', '相手が手強すぎた…。'],
};
function roll(lead) {
  const j = lead.job, site = SITES[j.site], us = squadOf(lead), n = us.length;
  const first = S.missions === 0;   // 最初の任務は必ず成功
  const ok = first || Math.random() < chanceOf(us, site);
  const r = {site: site.id, ids: us.map(u => u.id), names: us.map(u => u.name).join('・'), models: us.map(u => u.model), ok, great: false, items: {}, cr: 0, xp: 0, rare: false, prog: 0, note: ''};
  if (!ok) { r.xp = Math.ceil(site.xp / 4); r.note = pick(NOTES.fail); return r; }
  r.great = Math.random() < GREAT_RATE;
  const g = r.great ? 2 : 1, ym = yieldMult(us, site), again = site.type === 'boss' && S.planets[site.planet].boss;   // 2回目以降の守護個体は報酬控えめ
  for (const [k, q] of Object.entries(site.out)) {
    if (again && ITEMS[k].rare) continue;
    // 解析データは積載や能力の余裕では増えない
    r.items[k] = k === 'data' ? q * g : Math.max(1, Math.round(q * ym * g * (again ? .3 : site.type === 'boss' ? 1 : .8 + Math.random() * .4)));
  }
  if (site.cr) r.cr = Math.round(site.cr * (.9 + Math.random() * .2) * g * (again ? .3 : 1));
  if (site.prog) r.prog = site.prog * (1 + .5 * R('sensor')) * g;
  const dry = S.sites[site.id]?.dry || 0;
  if (site.type !== 'boss' && (dry + 1 >= PITY || Math.random() < RARE_RATE[site.type] * g)) { r.items[site.rare] = (r.items[site.rare] || 0) + 1; r.rare = true; }
  r.xp = Math.round(site.xp * (r.great ? 1.5 : 1) / Math.sqrt(n));
  r.note = pick(r.great ? NOTES.great : NOTES.ok);
  return r;
}
function applyRes(r, rep) {
  const site = SITES[r.site], st = S.sites[site.id] = S.sites[site.id] || {n: 0, dry: 0};
  S.missions++; rep.n++;
  if (r.ok) {
    st.n++; rep.ok++;
    if (r.rare) { st.dry = 0; rep.rares++; } else if (site.type !== 'boss') st.dry++;
    if (r.great) rep.greats++;
    if (site.enemy) { const d = S.dex[site.enemy] = S.dex[site.enemy] || {n: 0, fail: 0}; d.n++; }
    const P = S.planets[site.planet];
    if (r.prog) P.prog = Math.min(100, P.prog + r.prog);
    if (site.type === 'boss' && !P.boss) { P.boss = true; r.bossFirst = true; rep.bosses.push(site.planet); if (site.planet === PLANETS.length - 1) r.ending = rep.ending = true; }
    for (const q of S.board?.quests || []) if (q.type === 'missions' && !q.done && (q.mtype === site.type || (q.mtype === 'fight' && site.type === 'boss'))) q.prog = Math.min(q.n, q.prog + 1);
  } else if (site.enemy) { const d = S.dex[site.enemy] = S.dex[site.enemy] || {n: 0, fail: 0}; d.fail++; }
  S.cr += r.cr; rep.cr += r.cr;
  for (const [k, n] of Object.entries(r.items)) { addInv(k, n); rep.items[k] = (rep.items[k] || 0) + n; }
  for (const id of r.ids) {
    const u = unitById(id); if (!u || u.lv >= LV_MAX) continue;
    u.xp += r.xp; const lv0 = u.lv;
    while (u.lv < LV_MAX && u.xp >= needXp(u.lv)) { u.xp -= needXp(u.lv); u.lv++; }
    if (u.lv > lv0) { rep.lvMap[u.name] = [rep.lvMap[u.name]?.[0] ?? lv0, u.lv]; rep.lv = Object.entries(rep.lvMap).map(([n, [a, b]]) => `${n} Lv${a}→${b}`); }
  }
  // 惑星の解放: 探査100% かつ 守護個体を撃破
  const P = S.planets[S.open - 1];
  if (S.open < PLANETS.length && P.prog >= 100 && P.boss) { S.open++; r.unlock = S.open - 1; rep.unlocks.push(S.open - 1); }
  if (rep.live.length < 60) rep.live.push(r);
  S.log.unshift(`${r.names}：${site.name} ${r.ok ? (r.great ? '大成功' : '成功') : '失敗'}${r.rare ? '（レア）' : ''}`);
  S.log.length = Math.min(S.log.length, 40);
}
// AI管制: そのユニットに一番合う任務（成功率60%以上）。方針に合う種類を優先
const FOCUS = {bal: '均等', mine: '採掘重視', bio: '採取重視', scan: '探査重視', fight: '討伐重視'};
function siteValue(site, us, want) {
  let v = Object.entries(site.out).reduce((a, [k, q]) => a + q * (k === 'data' ? 15 : ITEMS[k].val) * (inv(k) < (want[k] || 0) ? 2 : 1), 0) * yieldMult(us, site) + (site.cr || 0);
  if (site.type === 'scan' && S.planets[site.planet].prog < 100) v += 120 * Math.pow(2, site.planet);   // 探査中の星は優先
  return v + RARE_RATE[site.type] * ITEMS[site.rare].val;
}
function bestSite(u, want = reserve()) {
  let best = null, bs = 0;
  for (const site of Object.values(SITES)) {
    if (site.type === 'boss' || !siteOpen(site)) continue;
    const c = chanceOf([u], site); if (c < .6) continue;
    const sc = c * siteValue(site, [u], want) / durOf([u], site) * (S.focus === site.type ? 3 : 1) * (topStat(u) === site.stat ? 1.3 : 1);
    if (sc > bs) { bs = sc; best = site; }
  }
  return best;
}
const aiOn = () => R('ai') > 0 && S.ai;
function aiAssign(at, rep) {
  if (!aiOn()) return false;
  let sent = false, want = null;
  for (const u of S.units) {
    if (slotsUsed() >= slotsMax()) break;
    if (u.job || u.done || u.hold) continue;
    const site = bestSite(u, want = want || reserve()); if (!site) continue;
    startJob([u.id], site.id, at, false); rep.sent++; sent = true;
  }
  return sent;
}
function sellSurplus(manual) {
  let g = 0;
  const mult = R('trade') >= 2 ? 1.3 : 1, want = reserve();
  for (const [k, n] of Object.entries({...S.inv})) {
    const it = ITEMS[k]; if (!it.val || (it.rare && !manual)) continue;
    const sell = n - Math.max(it.rare ? 10 : S.keep, want[k] || 0); if (sell > 0) { addInv(k, -sell); g += Math.round(sell * it.val * mult); }
  }
  S.cr += g; return g;
}
function tick(t, rep) {
  let changed = false;
  for (let pass = 0; pass < 8; pass++) {
    let any = false;
    for (const u of S.units) {
      if (!u.job || u.job.leader !== undefined) continue;
      let guard = 0;
      while (u.job && u.job.end <= t && guard++ < 5000) {
        const r = roll(u), endAt = u.job.end, site = u.job.site, party = u.job.party, loop = u.job.loop && R('loop') > 0 && SITES[site].type !== 'boss';
        for (const m of squadOf(u)) m.job = null;
        changed = any = true;
        if (loop || aiOn()) {
          applyRes(r, rep);
          if (loop && party.every(id => { const m = unitById(id); return m && !m.job && !m.done && !m.hold; })) startJob(party, site, endAt, true);
          else aiAssign(endAt, rep);
        } else u.done = r;
      }
    }
    if (aiAssign(t, rep)) changed = any = true;
    if (!any) break;
  }
  // AIは任務回数の契約と、残す数を超えている分の納品だけを自動で済ませる
  if (aiOn()) for (const q of S.board?.quests || []) if (questReady(q) && (q.type === 'missions' || inv(q.item) - q.n >= Math.max(S.keep, reserve()[q.item] || 0))) { questDo(q); rep.quests++; changed = true; }
  if (R('trade') && S.tradeOn && t - S.tradeAt >= TRADE_EVERY) { S.tradeAt = t; const g = sellSurplus(); if (g) { rep.sold += g; changed = true; } }
  return changed;
}
// 起動時・復帰時の追いつき処理（放置上限つき）
function catchUp() {
  const t = now(), gap = Math.max(0, t - S.lastSeen), cap = capMs();
  if (gap > cap) {   // 上限を超えた分の時間は、なかったことにする
    const ex = gap - cap;
    for (const u of S.units) if (u.job) { u.job.start += ex; u.job.end += ex; }
  }
  const rep = newReport();
  ensureBoard();
  aiAssign(t - Math.min(gap, cap), rep);   // 待機していたユニットは留守にした時点から動いていた扱い
  tick(t, rep);
  save(); render();
  if (gap > 30000 && (rep.n || rep.sold)) showReportModal(rep, `おかえりなさい（${fmtGap(Math.min(gap, cap))}）`, gap > cap ? `放置の上限（${cap / 3600e3}時間）を超えた分は進んでいません。研究「長期稼働プログラム」で延ばせます。` : '');
  else announceLive(rep);
}
const fmtGap = ms => { const h = Math.floor(ms / 3600e3), m = Math.floor(ms % 3600e3 / 60e3); return (h ? h + '時間' : '') + m + '分'; };

// ================= 画面の部品 =================
const unitImg = (model, size = 64, cls = '') => `<img class="unit ${cls}" src="assets/units/${model}.png" style="height:${size}px" alt="">`;
const enemyImg = (id, size = 56, cls = '') => { const e = ENEMIES[id]; return `<img class="enemy ${cls}" src="assets/enemies/${e.img}.png" style="height:${size}px;${e.f ? 'filter:' + e.f : ''}" alt="">`; };
const planetImg = (i, size = 40) => `<img class="planet" src="assets/planets/p${i}.png" style="height:${size}px" alt="">`;
const siteIcon = (site, size = 44) => site.enemy ? enemyImg(site.enemy, size) : `<span class="siteic t-${site.type}" style="width:${size}px;height:${size}px">${ii(Object.keys(site.out)[0], Math.round(size * .62))}</span>`;
const typeTag = site => `<span class="tt t-${site.type}">${TYPE_NAMES[site.type]}</span>`;
const bar = (s, e) => `<div class="bar"><i data-s="${s}" data-e="${e}"></i></div>`;
const pctClass = p => p >= 80 ? 'good' : p >= 50 ? 'gold' : 'bad';
const h2 = (icon, text, right = '') => `<h2>${ui(icon, 16)} <span>${text}</span>${right ? `<span class="h2r">${right}</span>` : ''}</h2>`;
function statBars(u) {
  const vals = Object.keys(STATS).map(k => [k, stat(u, k)]), mx = Math.max(20, ...vals.map(v => v[1]));
  return `<div class="stats">${vals.map(([k, v]) => `<div class="st"><span>${STATS[k]}</span><div class="sb"><i style="width:${v / mx * 100}%"></i></div><b class="num">${Math.round(v)}</b></div>`).join('')}</div>`;
}
function jobPhase(u, t) { const j = u.job, p = Math.min(1, Math.max(0, (t - j.start) / (j.end - j.start))); return p < .25 ? 'go' : p < .75 ? 'work' : 'back'; }
function jobStatus(u, t) {
  const site = SITES[u.job.site], ph = jobPhase(u, t), far = site.planet > 0;
  return {go: far ? `${PLANETS[site.planet].name}へ航行中` : `${site.name}へ移動中`, work: isFight(site) ? '交戦中！' : `${TYPE_NAMES[site.type]}作業中`, back: far ? '基地へ帰投中' : '基地へ帰還中'}[ph];
}

// ================= 各画面 =================
function viewBase() {
  const t = now(), used = slotsUsed(), mx = slotsMax();
  // 格納庫: 待機中のユニットが床に並ぶ（タップで出撃）
  const home = S.units.filter(u => !u.job && !u.done).slice(0, 6);
  let h = `<div class="hangar">${home.map((u, i) => `<button class="hu" data-act="sendUnit" data-id="${u.id}" style="left:${(i + .5) / Math.max(home.length, 3) * 100}%">${unitImg(u.model, 64)}</button>`).join('')}
    ${home.length ? '' : '<div class="hempty">全ユニット出撃中</div>'}</div>`;
  h += `<div class="card status"><div class="row"><div class="grow">${ui('slot', 18)} 管制枠 <b class="num">${used}/${mx}</b><div class="slots">${Array.from({length: mx}, (_, i) => `<i class="${i < used ? 'on' : ''}"></i>`).join('')}</div></div>
    ${R('ai') ? `<button class="btn ${S.ai ? 'on' : ''}" data-act="ai">${ui('ai', 16)} AI管制 ${S.ai ? 'ON' : 'OFF'}</button>` : ''}</div>
    ${R('ai') && S.ai ? `<div class="seg" style="margin-top:6px">${Object.entries(FOCUS).map(([k, n]) => `<button class="btn sm ${S.focus === k ? 'on' : ''}" data-act="focus" data-id="${k}">${n}</button>`).join('')}</div>` : ''}</div>`;
  // はじめの手引き（全部済んだら消える）
  const steps = [
    [S.missions > 0, '待機中のユニットをタップして、採掘か採取に出撃させる'],
    [S.units.some(u => u.model === 'scout'), '工場でスカウトを製造する（探査が得意）'],
    [inv('data') > 0 || R('loop') > 0, 'スカウトを「探査」に出して解析データを集める'],
    [R('loop') > 0, '研究タブで「自動反復」を研究する（以後は放っておける）'],
  ];
  if (S.open === 1 && steps.some(x => !x[0])) h += `<div class="card hint">${h2('star', 'はじめの手引き')}${steps.map(([ok, txt]) => `<div class="small ${ok ? 'good' : ''}">${ok ? ui('check', 14) : '・'} ${txt}</div>`).join('')}</div>`;
  // 帰還報告
  const done = S.units.filter(u => u.done);
  if (done.length) {
    h += h2('check', '帰還報告', done.length > 1 ? `<button class="btn sm pri" data-act="claimAll">まとめて受け取る</button>` : '');
    for (const u of done) { const site = SITES[u.done.site];
      h += `<div class="card row hl">${u.done.models.map(m => unitImg(m, 44)).join('')}<div class="grow"><b>${u.done.names}</b><div class="sub">${site.name}から帰還</div></div><button class="btn pri" data-act="claim" data-id="${u.id}">報告を見る</button></div>`; }
  }
  // 任務中
  const leaders = S.units.filter(u => u.job && u.job.leader === undefined);
  h += h2('map', `任務中（${leaders.length}）`);
  if (!leaders.length) h += `<div class="card sub">任務に出ているユニットはいません。下の待機中ユニットから出撃させましょう。</div>`;
  for (const u of leaders) {
    const site = SITES[u.job.site], us = squadOf(u);
    h += `<div class="card"><div class="row"><div class="imgs">${us.map(m => unitImg(m.model, 48)).join('')}</div><div class="grow"><div>${typeTag(site)} <b>${site.name}</b></div>
      <div class="sub">${PLANETS[site.planet].name}／<span data-status="${u.id}">${jobStatus(u, t)}</span></div><div class="sub">${us.map(m => m.name).join('・')}</div></div>
      <div class="right"><span class="num small" data-left="${u.job.end}"></span>${R('loop') && site.type !== 'boss' ? `<button class="btn sm ${u.job.loop ? 'on' : ''}" data-act="loop" data-id="${u.id}">${ui('loop', 14)} 反復</button>` : ''}<button class="btn sm" data-act="recall" data-id="${u.id}">呼び戻す</button></div></div>${bar(u.job.start, u.job.end)}</div>`;
  }
  // 待機中
  const idle = S.units.filter(u => !u.job && !u.done);
  const held = aiOn() && idle.some(u => u.hold);
  h += h2('base', `待機中（${idle.length}）`, held ? '<button class="btn sm" data-act="unhold">待機指示を解除してAIに任せる</button>' : '');
  h += `<div class="grid">${idle.map(u => `<button class="ucard" data-act="sendUnit" data-id="${u.id}">${unitImg(u.model, 72)}<b>${u.name}</b><span class="sub">Lv${u.lv}${u.rank ? '・改' + u.rank : ''}　${STATS[topStat(u)]}${Math.round(stat(u, topStat(u)))}</span>${u.hold && aiOn() ? '<span class="tag">待機指示</span>' : ''}</button>`).join('') || '<span class="sub">全員出撃中</span>'}</div>`;
  h += viewBoard();
  // 資源
  const have = Object.keys(S.inv).filter(k => S.inv[k] > 0);
  h += h2('factory', '資源');
  h += `<div class="card">` + (have.length ? PLANETS.map((P, i) => { const ks = P.res.filter(k => inv(k)); return ks.length ? `<div class="invrow">${planetImg(i, 18)}${ks.map(k => `<span class="chip ${ITEMS[k].rare ? 'r' : ''}">${ii(k)} ${ITEMS[k].name} <b class="num">${fmt(inv(k))}</b></span>`).join('')}</div>` : ''; }).join('') : '<span class="sub">まだ何もありません</span>')
    + (inv('data') ? `<div class="invrow"><span class="chip">${ii('data')} 解析データ <b class="num">${fmt(inv('data'))}</b></span></div>` : '')
    + `<button class="btn" style="margin-top:6px;width:100%" data-act="sell">${ui('trade', 16)} 余りを売る（各${S.keep}個と、製造・改修に要る分は残す）</button></div>`;
  return h;
}
function viewBoard() {
  ensureBoard();
  let h = h2('contract', '本日の契約', aiOn() ? '<span class="sub">AIが自動で納品</span>' : '');
  S.board.quests.forEach((q, i) => {
    const prog = q.type === 'missions' ? q.prog : Math.min(inv(q.item), q.n);
    const btn = q.done ? `<span class="good">${ui('check', 16)}</span>` : `<button class="btn ${questReady(q) ? 'pri' : ''}" data-act="quest" data-i="${i}" ${questReady(q) ? '' : 'disabled'}>${q.type === 'missions' ? '報告' : '納品'}</button>`;
    h += `<div class="card row ${q.done ? 'dim' : ''}">${questIcon(q)}<div class="grow">${questTitle(q)}<div class="sub">${q.done ? '' : `<span class="num">${prog}/${q.n}</span>　`}報酬 ${rewardHtml(q)}</div></div>${btn}</div>`;
  });
  return h;
}
function viewMap() {
  let h = `<div class="scene"><canvas id="starmap"></canvas></div><div class="sub center">惑星をタップで任務の一覧。探査を100%にし、守護個体（赤い点）を倒すと次の星への航路が開きます。</div>`;
  PLANETS.forEach((P, i) => {
    const open = i < S.open, p = S.planets[i];
    if (!open) { h += `<div class="card row dim">${ui('lock', 28)}<div class="grow">？？？<div class="sub">${i === S.open ? `${PLANETS[i - 1].name}の探査を100%にし、守護個体を倒すと解放` : '未知の星'}</div></div></div>`; return; }
    const busy = S.units.filter(u => u.job && u.job.leader === undefined && SITES[u.job.site].planet === i).length;
    h += `<button class="card row pl" data-act="planet" data-i="${i}">${planetImg(i, 48)}<div class="grow"><b>${P.name}</b>${busy ? ` <span class="tag">任務中 ${busy}</span>` : ''}<div class="sub">${P.d}</div>
      <div class="sub">探査 <span class="num">${Math.floor(p.prog)}%</span>　守護個体 ${p.boss ? '<span class="good">撃破済み</span>' : '<span class="bad">健在</span>'}</div><div class="bar"><i style="width:${p.prog}%"></i></div></div></button>`;
  });
  return h;
}
const clsText = cls => ({assault: '群体に強い／装甲に弱い', sniper: '飛行に強い／群体に弱い', heavy: '装甲に強い／飛行に弱い', engineer: '部隊の戦闘力+15%'}[cls]);
function viewFactory() {
  let h = h2('factory', 'ユニット製造');
  for (const [k, m] of Object.entries(MODELS)) {
    const locked = m.tier >= S.open, c = buildCost(k, S.units.length);
    const probe = {model: k, lv: 1, rank: 0};
    h += `<div class="card ${locked ? 'dim' : ''}"><div class="row">${unitImg(k, 84)}<div class="grow"><b>${m.name}</b> <span class="tag">${m.role}</span>${m.cls ? ` <span class="tag">${clsText(m.cls)}</span>` : ''}<div class="sub">${m.d}</div>${statBars(probe)}</div></div>
      ${locked ? `<div class="sub">${ui('lock', 14)} ${PLANETS[m.tier].name}に到達すると製造できます</div>` :
      `<div class="row"><div class="grow small">${costHtml(c)}</div><button class="btn pri" data-act="build" data-id="${k}" ${canPay(c) ? '' : 'disabled'}>製造</button></div>`}</div>`;
  }
  h += h2('up', '改修（全能力+40%／任務中でもできる）');
  for (const u of S.units) {
    const c = u.rank < RANK_MAX ? rankCost(u.rank) : null;
    h += `<div class="card"><div class="row">${unitImg(u.model, 72)}<div class="grow"><b>${u.name}</b> <span class="tag">Lv${u.lv}</span><span class="tag">改${u.rank}</span>
      <div class="bar"><i style="width:${u.lv >= LV_MAX ? 100 : u.xp / needXp(u.lv) * 100}%;background:var(--acc)"></i></div>${statBars(u)}</div></div>
      ${c ? `<div class="row"><div class="grow small">${costHtml(c)}</div><button class="btn pri" data-act="rank" data-id="${u.id}" ${canPay(c) ? '' : 'disabled'}>改修</button></div>` : '<div class="sub good">改修は最大です</div>'}</div>`;
  }
  return h;
}
function viewLab() {
  const l = S.tower, c = l < TOWER_MAX ? towerCost(l) : null;
  let h = h2('slot', '管制塔');
  h += `<div class="card"><div class="row">${ui('slot', 32)}<div class="grow">管制塔 <span class="tag">Lv${l}</span><div class="sub">同時に任務へ出せるユニット数：<b class="num">${slotsMax()}</b>${c ? ` → <b class="num good">${slotsMax() + 1}</b>` : ''}</div></div></div>
    ${c ? `<div class="row"><div class="grow small">${costHtml(c)}</div><button class="btn pri" data-act="tower" ${canPay(c) ? '' : 'disabled'}>増設</button></div>` : '<div class="sub good">最大です</div>'}</div>`;
  h += h2('lab', '研究', `${ii('data', 16)}<span class="num">${fmt(inv('data'))}</span>`);
  for (const r of RESEARCH) {
    const lv = R(r.id), done = lv >= r.max, c = done ? null : r.cost[lv];
    h += `<div class="card"><div class="row"><div class="grow"><b>${r.n}</b> <span class="tag">${lv}/${r.max}</span>
      ${r.d.slice(0, lv).map(x => `<div class="sub good">${ui('check', 12)} ${x}</div>`).join('')}${done ? '' : `<div class="sub">${lv ? '次：' : ''}${r.d[lv]}</div>`}</div></div>
      ${done ? '' : `<div class="row"><div class="grow small">${costHtml(c)}</div><button class="btn pri" data-act="research" data-id="${r.id}" ${canPay(c) ? '' : 'disabled'}>研究</button></div>`}</div>`;
  }
  return h;
}
function viewDex() {
  let h = h2('dex', '敵性生物の記録');
  for (const [id, e] of Object.entries(ENEMIES)) {
    const d = S.dex[id], pl = +id.slice(1), known = pl < S.open;
    if (!known) { h += `<div class="card row dim">${ui('lock', 28)}<div class="grow">？？？<div class="sub">未知の星に生息</div></div></div>`; continue; }
    h += `<div class="card row">${enemyImg(id, 64)}<div class="grow"><b>${e.name}</b> <span class="tt t-fight">${ENEMY_TYPES[e.type]}</span>${id[0] === 'b' ? ' <span class="tt t-boss">守護個体</span>' : ''}<div class="sub">${e.d}</div>
      <div class="sub">${PLANETS[pl].name}／撃破 <span class="num">${d?.n || 0}</span>　撤退 <span class="num">${d?.fail || 0}</span></div></div></div>`;
  }
  h += h2('star', '発見した資源');
  h += `<div class="card"><div class="inv">${Object.entries(ITEMS).map(([k, it]) => it.planet === undefined || it.planet < S.open ? `<span class="chip ${it.rare ? 'r' : ''}">${ii(k)} ${it.name}</span>` : '').join('')}</div></div>`;
  h += h2('contract', '任務記録') + `<div class="card log">${S.log.length ? S.log.map(l => `<div>${l}</div>`).join('') : '<span class="sub">まだ記録がありません</span>'}</div>`;
  return h;
}
function viewSet() {
  const C = Sound.cfg;
  let h = h2('gear', 'サウンド') + `<div class="seg"><button class="btn ${C.bgm ? 'on' : ''}" data-act="snd" data-k="bgm">BGM ${C.bgm ? 'ON' : 'OFF'}</button><button class="btn ${C.sfx ? 'on' : ''}" data-act="snd" data-k="sfx">効果音 ${C.sfx ? 'ON' : 'OFF'}</button></div>
  <div class="row" style="margin-top:6px"><span class="small">音量</span><input id="vol" class="grow" type="range" min="0" max="1" step="0.05" value="${C.vol}"></div>`;
  if (R('trade')) h += h2('trade', '自動交易') + `<div class="seg"><button class="btn ${S.tradeOn ? 'on' : ''}" data-act="trade">自動交易 ${S.tradeOn ? 'ON' : 'OFF'}</button></div>`;
  h += h2('trade', '売るときに残す数（各資源）') + `<div class="sub" style="margin-bottom:5px">製造・改修・管制塔に要る分は、これとは別に残します。</div><div class="seg">${KEEPS.map(n => `<button class="btn ${S.keep === n ? 'on' : ''}" data-act="keep" data-n="${n}">${n}個</button>`).join('')}</div>`;
  h += h2('clock', '放置の上限') + `<div class="card small">アプリを閉じていても最大 ${capMs() / 3600e3} 時間分まで進みます。</div>
  ${h2('dex', 'セーブデータ（この端末のブラウザ内に保存）')}
  <div class="seg"><button class="btn" data-act="export">書き出し（コピー）</button><button class="btn" data-act="import">読み込み</button><button class="btn danger" data-act="reset">最初から</button></div>
  <textarea id="io" placeholder="書き出し／読み込み用"></textarea>
  <div class="sub" style="margin-top:8px">機種変更やバックアップは「書き出し」の文字列を保存し、新しい端末で貼り付けて「読み込み」。<br>iPhoneはホーム画面に追加して遊ぶと、データが消えにくくなります。</div>`;
  return h;
}
function renderHeader() {
  $('#cr').innerHTML = `${ii('data', 16)}<span class="num">${fmt(inv('data'))}</span>　${crs(S.cr)}`;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  const n = S.units.filter(u => u.done).length + (S.board?.quests || []).filter(questReady).length, b = $('#badge'); b.hidden = !n; b.textContent = n;
}
const VIEWS = {base: viewBase, map: viewMap, factory: viewFactory, lab: viewLab, dex: viewDex, set: viewSet};
function render() {
  renderHeader();
  const y = window.scrollY; $('#view').innerHTML = VIEWS[tab](); window.scrollTo(0, y);
  Starmap.mount();
  updateBars();
}
// 時間経過による再描画。指が触れている間は遅らせ、設定タブでは入力欄を守るため本体を描き直さない
let pointerDown = false, pendingRender = false, lastRender = 0, lastScroll = 0;
function requestRender() {
  // 指が触れている間・スクロール直後・前回から2秒以内は見送って、次の機会にまとめて描く
  if (pointerDown || now() - lastScroll < 400 || now() - lastRender < 2000) { pendingRender = true; return; }
  pendingRender = false; lastRender = now();
  if (tab === 'set') renderHeader(); else render();
}
window.addEventListener('scroll', () => { lastScroll = now(); }, {passive: true});
document.addEventListener('pointerdown', () => { pointerDown = true; }, true);
const release = () => { pointerDown = false; };
document.addEventListener('pointerup', release, true);
document.addEventListener('pointercancel', release, true);
function updateBars() {
  const t = now();
  document.querySelectorAll('.bar i[data-s]').forEach(i => { const s = +i.dataset.s, e = +i.dataset.e; i.style.width = Math.min(100, Math.max(0, (t - s) / (e - s) * 100)) + '%'; });
  document.querySelectorAll('[data-left]').forEach(el => el.textContent = mmss(+el.dataset.left - t));
  document.querySelectorAll('[data-status]').forEach(el => { const u = unitById(+el.dataset.status); if (u?.job) el.textContent = jobStatus(u, t); });
}

// ================= 演出 =================
function toast(html, gold) { const d = document.createElement('div'); d.className = 'toast' + (gold ? ' gold' : ''); d.innerHTML = html; $('#toasts').append(d); setTimeout(() => d.remove(), 3100); }
function openModal(html) { $('#sheet').innerHTML = html; $('#modal').hidden = false; countUp(); }
function closeModal() { $('#modal').hidden = true; }
const modalOpen = () => !$('#modal').hidden;
function countUp() {
  document.querySelectorAll('#sheet [data-count]').forEach(el => {
    const to = +el.dataset.count, t0 = performance.now(), dur = Math.min(1200, 300 + to / 20);
    const step = t => { const k = Math.min(1, (t - t0) / dur); el.textContent = fmt(Math.round(to * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}
const delayed = (html, s, cls = '') => `<div class="loot ${cls}" style="animation-delay:${s.toFixed(2)}s">${html}</div>`;
function lootHtml(items, start) {
  let d = start;
  return Object.entries(items).sort((a, b) => (ITEMS[a[0]].rare ? 1 : 0) - (ITEMS[b[0]].rare ? 1 : 0)).map(([k, n]) => {
    const it = ITEMS[k]; d += it.rare ? .6 : .15;
    return `<div class="loot ${it.rare ? 'rarebox' : ''}" style="animation-delay:${d.toFixed(2)}s">${ii(k, 22)} ${it.name} <b class="num">×${n}</b></div>`;
  }).join('');
}
const ENDING = `<div>${ui('star', 20)} 全星域の開拓を達成！<div class="sub">古代守護機は沈黙し、オルディアの遺跡に灯がともった。<br>ここから先は、のんびり艦隊を育てましょう。</div></div>`;
function showResultModal(r) {
  const site = SITES[r.site], n = Object.keys(r.items).length, end = .5 + n * .2 + (r.rare ? .6 : 0);
  if ((r.bossFirst || r.unlock !== undefined) && navigator.vibrate) navigator.vibrate([60, 40, 120]);
  Sound.sfx(r.ok ? 'ok' : 'fail'); if (r.rare || r.great || r.bossFirst) setTimeout(() => Sound.sfx('rare'), 700);
  openModal(`<div class="reveal"><div class="qc ${r.ok ? (r.great ? 'great' : '') : 'ng'}">${r.ok ? (r.great ? '大成功！' : '任務成功') : '任務失敗'}</div>
    <div class="stage" ${BG_PLANETS.includes(site.planet) ? `style="background-image:url(assets/bg/p${site.planet}.jpg)"` : ''}><div class="imgs big">${site.enemy ? `<span class="vs">${enemyImg(site.enemy, 90, r.ok ? 'down' : '')}</span>` : ''}${r.models.map(m => unitImg(m, 110, 'bob')).join('')}</div></div>
    <h3>${r.names}</h3><div class="sub">${PLANETS[site.planet].name}／${site.name}　「${r.note}」</div>
    ${r.cr ? `<div class="big2">${ii('cr', 26)} +<span class="num" data-count="${r.cr}">0</span></div>` : ''}
    ${lootHtml(r.items, .3)}
    ${r.prog ? delayed(`${ui('map', 18)} ${PLANETS[site.planet].name}の探査 +${Math.round(r.prog)}%（${Math.floor(S.planets[site.planet].prog)}%）`, end - .2, 'good') : ''}
    ${r.rare ? delayed(`${ui('star', 20)} 希少資源を発見！`, end, 'rarebox') : ''}
    ${r.bossFirst ? delayed(`${ui('sword', 20)} 守護個体を撃破！`, end + .2, 'gold') : ''}
    ${r.unlock !== undefined ? delayed(`${planetImg(r.unlock, 36)} 新しい星への航路が開いた：${PLANETS[r.unlock].name}`, end + .5, 'gold') : ''}
    ${r.ending ? delayed(ENDING, end + .7, 'gold') : ''}
    <button class="btn pri wide" data-act="close">OK</button></div>`);
}
function showReportModal(rep, title, note = '') {
  if (rep.n) Sound.sfx(rep.rares || rep.greats || rep.unlocks.length ? 'rare' : 'ok');
  let d = .5 + Object.keys(rep.items).length * .15;
  const next = () => (d += .35);
  openModal(`<div class="reveal"><h3>${title}</h3>
    ${rep.n ? `<div>${ui('map', 16)} 任務 ${rep.n}回（成功 ${rep.ok}）</div>` : ''}
    ${rep.cr + rep.sold ? `<div class="big2">${ii('cr', 26)} +<span class="num" data-count="${rep.cr + rep.sold}">0</span></div>` : ''}
    ${rep.sold ? delayed(`${ui('trade', 16)} 自動交易の売り上げ ${fmt(rep.sold)}`, .3) : ''}
    ${lootHtml(rep.items, .3)}
    ${rep.quests ? delayed(`${ui('contract', 16)} 契約達成 ×${rep.quests}`, next(), 'gold') : ''}
    ${rep.lv.length ? delayed(`${ui('up', 16)} ${rep.lv.join('、')}`, next(), 'good') : ''}
    ${rep.greats ? delayed(`大成功 ×${rep.greats}`, next(), 'gold') : ''}
    ${rep.rares ? delayed(`${ui('star', 16)} 希少資源 ×${rep.rares}！`, next(), 'rarebox') : ''}
    ${rep.bosses.length ? delayed(`${ui('sword', 16)} 守護個体を撃破：${rep.bosses.map(i => ENEMIES['b' + i].name).join('、')}`, next(), 'gold') : ''}
    ${rep.unlocks.length ? delayed(`${ui('planet', 16)} 新しい星：${rep.unlocks.map(i => PLANETS[i].name).join('、')}`, next(), 'gold') : ''}
    ${rep.ending ? delayed(ENDING, next(), 'gold') : ''}
    ${note ? `<div class="sub" style="margin-top:8px">${note}</div>` : ''}
    <button class="btn pri wide" data-act="close">受け取る</button></div>`);
}
// 起動中に届いた結果: 普通の結果はトースト（最大3件）、特別な結果は1件だけ演出つきで見せる
function announceLive(rep) {
  if (rep.sold) { toast(`${ui('trade', 16)} 自動交易 +${fmt(rep.sold)}`); Sound.sfx('coin'); }
  if (rep.quests) { toast(`${ui('contract', 16)} AIが契約を納品しました`, true); Sound.sfx('quest'); }
  // 大きな出来事（守護個体の初撃破・新しい星）だけ演出つき。他はトースト
  const special = rep.live.filter(r => r.bossFirst || r.unlock !== undefined || r.ending);
  const shown = special.length && !modalOpen() ? special[special.length - 1] : null;
  if (shown) showResultModal(shown);
  for (const i of rep.unlocks) if (shown?.unlock !== i) toast(`${ui('planet', 16)} 新しい星への航路：${PLANETS[i].name}`, true);
  const normal = rep.live.filter(r => r !== shown);
  if (normal.length <= 2) normal.forEach(r => toast(`${unitImg(r.models[0], 20)} ${SITES[r.site].name} ${r.ok ? (r.great ? '大成功' : '成功') : '失敗'}${Object.keys(r.items).length ? ' ' + Object.entries(r.items).map(([k, n]) => ii(k, 14) + n).join(' ') : ''}`, r.rare || r.great));
  else toast(`${ui('check', 14)} ${normal.length}件の任務が帰還${normal.some(r => r.rare) ? '（希少資源あり！）' : ''}`, normal.some(r => r.rare));
  if (normal.some(r => r.rare)) Sound.sfx('rare');
  for (const l of rep.lv) toast(`${ui('up', 14)} レベルアップ ${l}`, true);
  if (rep.lv.length) Sound.sfx('level');
}

// ================= 出撃 =================
// draft.members: 出撃するユニット（先頭がリーダー）、draft.site: 任務、draft.planet: 任務一覧で見ている星
let draft = {members: [], site: null, planet: 0};
const idleUnits = () => S.units.filter(u => !u.job && !u.done);
function siteRow(site, us) {
  const c = us.length ? Math.round(chanceOf(us, site) * 100) : null;
  const out = Object.keys(site.out).map(k => ii(k, 16)).join('') + (site.cr ? ii('cr', 16) : '');
  return `<button class="card row site" data-act="pickSite" data-id="${site.id}">${siteIcon(site, 44)}<div class="grow"><div>${typeTag(site)} <b>${site.name}</b></div>
    <div class="sub">必要${isFight(site) ? '戦闘力' : STATS[site.stat]} <span class="num">${site.req}</span>${site.enemy ? `（${ENEMY_TYPES[ENEMIES[site.enemy].type]}）` : ''}／${mmss(us.length ? durOf(us, site) : site.dur * 1000)}　${out}</div></div>
    ${c !== null ? `<span class="pct ${pctClass(c)} num">${c}%</span>` : ''}</button>`;
}
function dispatchModal() {
  draft.members = draft.members.filter(id => { const u = unitById(id); return u && !u.job && !u.done; });
  const site = draft.site && SITES[draft.site];
  if (!site) {   // 任務を選ぶ（ユニットから開いた時）
    const us = draft.members.map(unitById);
    const tabs = PLANETS.slice(0, S.open).map((P, i) => `<button class="btn sm ${draft.planet === i ? 'on' : ''}" data-act="dPlanet" data-i="${i}">${planetImg(i, 16)} ${P.name}</button>`).join('');
    openModal(`<h3>${us.length ? us.map(u => u.name).join('・') + 'の任務' : '任務を選ぶ'}</h3>${us.length ? `<div class="imgs">${us.map(u => unitImg(u.model, 64)).join('')}</div>` : ''}
      <div class="seg" style="margin:6px 0">${tabs}</div>${Object.values(SITES).filter(s => s.planet === draft.planet).map(s => siteRow(s, us.slice(0, 1))).join('')}
      <button class="btn wide" data-act="close">やめる</button>`);
    return;
  }
  const fight = isFight(site), us = draft.members.map(unitById), free = slotsMax() - slotsUsed();
  const val = u => fight ? stat(u, 'combat') * matchOf(u, site) : stat(u, site.stat);
  const idle = idleUnits().sort((a, b) => val(b) - val(a));
  const c = us.length ? Math.round(chanceOf(us, site) * 100) : 0;
  const unitBtn = u => { const on = draft.members.includes(u.id), m = fight ? matchOf(u, site) : 1;
    return `<button class="ucard sm ${on ? 'on' : ''}" data-act="pick" data-id="${u.id}">${unitImg(u.model, 52)}<b>${u.name}</b><span class="sub">${fight ? '戦闘' : STATS[site.stat]} <span class="num">${Math.round(val(u))}</span>${m > 1 ? ' <span class="good">有利</span>' : m < 1 ? ' <span class="bad">不利</span>' : ''}</span></button>`; };
  const expect = us.length ? Object.entries(site.out).map(([k, q]) => `${ii(k, 16)}約${Math.max(1, Math.round(q * yieldMult(us, site)))}`).join(' ') + (site.cr ? ` ${ii('cr', 16)}約${site.cr}` : '') : '';
  openModal(`<div class="reveal">${siteIcon(site, 80)}<h3>${typeTag(site)} ${site.name}</h3><div class="sub">${PLANETS[site.planet].name}／必要${fight ? '戦闘力' : STATS[site.stat]} <span class="num">${site.req}</span>${site.enemy ? `／敵の種類：${ENEMY_TYPES[ENEMIES[site.enemy].type]}` : ''}</div></div>
    <div class="sub" style="margin:8px 0 4px">${fight ? `部隊を編成（最大${SQUAD_MAX}体。兵科の相性で戦闘力が変わる）` : '出撃するユニットを1体選ぶ（能力が必要値以上なら成功率・収穫量アップ）'}</div>
    <div class="grid">${idle.map(unitBtn).join('') || '<span class="sub">待機中のユニットがいません</span>'}</div>
    <div class="card" style="margin-top:8px">${us.length ? `成功率 <b class="pct ${pctClass(c)} num">${c}%</b>　所要 <span class="num">${mmss(durOf(us, site))}</span><div class="sub">${fight ? `部隊の戦闘力 <span class="num">${Math.round(powerOf(us, site))}</span>　` : ''}見込み ${expect}</div>` : '<span class="sub">ユニットを選んでください</span>'}
    ${us.length > free ? `<div class="bad small">${ui('warn', 14)} 管制枠が足りません（空き ${free}）</div>` : ''}</div>
    <div class="row"><button class="btn grow" data-act="${draft.fromUnit ? 'backSites' : 'close'}">${draft.fromUnit ? '任務を選び直す' : 'やめる'}</button><button class="btn pri grow" data-act="go" ${us.length && us.length <= free ? '' : 'disabled'}>出撃</button></div>`);
}
function planetModal(i) {
  const P = PLANETS[i], p = S.planets[i];
  openModal(`<div class="reveal">${planetImg(i, 96)}<h3>${P.name}</h3><div class="sub">${P.d}</div>
    <div class="sub">探査 <span class="num">${Math.floor(p.prog)}%</span>　守護個体 ${p.boss ? '<span class="good">撃破済み</span>' : '<span class="bad">健在</span>'}</div><div class="bar"><i style="width:${p.prog}%"></i></div></div>
    ${Object.values(SITES).filter(s => s.planet === i).map(s => siteRow(s, [])).join('')}
    <button class="btn wide" data-act="close">とじる</button>`);
}

// ================= 操作 =================
function claim(id) {
  const u = unitById(id); if (!u?.done) return;
  const r = u.done; u.done = null; applyRes(r, newReport()); save(); render(); showResultModal(r);
}
const actions = {
  close: closeModal,
  claim(el) { claim(+el.dataset.id); return false; },
  claimAll() {
    const rep = newReport(); for (const u of S.units) if (u.done) { const r = u.done; u.done = null; applyRes(r, rep); }
    save(); render(); if (rep.n) showReportModal(rep, '帰還報告'); return false;
  },
  sendUnit(el) {
    const u = unitById(+el.dataset.id); if (!u || u.job || u.done) return false;
    const fit = Object.values(SITES).filter(s => siteOpen(s) && chanceOf([u], s) >= .6).map(s => s.planet);
    draft = {members: [u.id], site: null, planet: fit.length ? Math.max(...fit) : 0, fromUnit: true};
    dispatchModal(); return false;
  },
  dPlanet(el) { draft.planet = +el.dataset.i; dispatchModal(); return false; },
  pickSite(el) {
    const site = SITES[el.dataset.id]; if (!site || !siteOpen(site)) return false;
    if (!draft.fromUnit) draft.members = [];
    draft.site = site.id;
    if (!isFight(site)) draft.members = draft.members.slice(0, 1);
    if (!draft.members.length) { const best = idleUnits().sort((a, b) => chanceOf([b], site) - chanceOf([a], site))[0]; if (best) draft.members = [best.id]; }
    dispatchModal(); return false;
  },
  backSites() { draft.site = null; dispatchModal(); return false; },
  pick(el) {
    const id = +el.dataset.id, site = SITES[draft.site], k = draft.members.indexOf(id);
    if (!isFight(site)) draft.members = [id];
    else if (k >= 0) draft.members.splice(k, 1);
    else if (draft.members.length < SQUAD_MAX) draft.members.push(id);
    else toast(`部隊は${SQUAD_MAX}体までです`);
    dispatchModal(); return false;
  },
  go() {
    const site = SITES[draft.site], us = draft.members.map(unitById);
    if (!site || !siteOpen(site) || !us.length || us.some(u => !u || u.job || u.done) || us.length > slotsMax() - slotsUsed()) return false;
    for (const u of us) u.hold = false;
    startJob(draft.members, site.id, now(), R('loop') > 0 && site.type !== 'boss');
    closeModal(); toast(`${ui('map', 16)} ${us.map(u => u.name).join('・')}が出撃：${site.name}`); Sound.sfx('pop');
    draft = {members: [], site: null, planet: 0};
  },
  planet(el) { const i = +el.dataset.i; if (i < S.open) { draft = {members: [], site: null, planet: i}; planetModal(i); } return false; },
  loop(el) { const u = unitById(+el.dataset.id); if (u?.job && SITES[u.job.site].type !== 'boss') u.job.loop = !u.job.loop; },
  // 呼び戻す: 任務を取りやめて即帰還（成果なし）。AI管制の対象外になる
  recall(el) {
    const u = unitById(+el.dataset.id); if (!u?.job || u.job.leader !== undefined) return;
    const us = squadOf(u); for (const m of us) { m.job = null; m.hold = true; }
    toast(`${us.map(m => m.name).join('・')}を呼び戻しました${aiOn() ? '（AIの対象外）' : ''}`);
  },
  unhold() { for (const u of S.units) u.hold = false; aiAssign(now(), newReport()); },
  trade() { S.tradeOn = !S.tradeOn; S.tradeAt = now(); },
  ai() { S.ai = !S.ai; if (S.ai) aiAssign(now(), newReport()); },
  focus(el) { S.focus = el.dataset.id; },
  quest(el) {
    const q = S.board?.quests[+el.dataset.i]; if (!q || !questReady(q)) return;
    questDo(q); toast(`${ui('contract', 16)} 契約達成！ ${rewardHtml(q)}`, true); Sound.sfx('quest');
  },
  sell() { const g = sellSurplus(true); toast(g ? `${ii('cr', 16)} +${fmt(g)} で売却` : '売る余りはありません'); if (g) Sound.sfx('coin'); },
  build(el) {
    const k = el.dataset.id, m = MODELS[k]; if (!m || m.tier >= S.open) return;
    const c = buildCost(k, S.units.length); if (!canPay(c)) return;
    pay(c); const u = newUnit(k, S.units); S.units.push(u);
    toast(`${unitImg(k, 24)} ${u.name}が完成！`, true); Sound.sfx('forge');
  },
  rank(el) {
    const u = unitById(+el.dataset.id); if (!u || u.rank >= RANK_MAX) return;
    const c = rankCost(u.rank); if (!canPay(c)) return;
    pay(c); u.rank++; toast(`${ui('up', 16)} ${u.name}を改修：改${u.rank}`, true); Sound.sfx('forge'); if (navigator.vibrate) navigator.vibrate(40);
  },
  tower() { if (S.tower >= TOWER_MAX) return; const c = towerCost(S.tower); if (!canPay(c)) return; pay(c); S.tower++; toast(`${ui('slot', 16)} 管制枠が${slotsMax()}になった`, true); Sound.sfx('level'); },
  research(el) {
    const r = RESEARCH.find(x => x.id === el.dataset.id); if (!r) return;
    const lv = R(r.id); if (lv >= r.max) return;
    const c = r.cost[lv]; if (!canPay(c)) return;
    pay(c); S.res[r.id] = lv + 1;
    if (r.id === 'loop') for (const u of S.units) if (u.job && u.job.leader === undefined && SITES[u.job.site].type !== 'boss') u.job.loop = true;
    if (r.id === 'trade') S.tradeAt = now();
    if (r.id === 'ai') { S.ai = true; aiAssign(now(), newReport()); }
    toast(`${ui('lab', 16)} 研究完了：${r.n}`, true); Sound.sfx('level');
  },
  keep(el) { S.keep = +el.dataset.n; },
  snd(el) { Sound.set(el.dataset.k, !Sound.cfg[el.dataset.k]); },
  export() {
    const txt = btoa(unescape(encodeURIComponent(JSON.stringify(S))));
    $('#io').value = txt; $('#io').select();
    if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast('コピーしました'), () => toast('上の文字列をコピーしてください'));
    else toast('上の文字列をコピーしてください');
    return false;
  },
  import() {
    try { const o = normalize(JSON.parse(decodeURIComponent(escape(atob($('#io').value.trim()))))); o.lastSeen = now(); const old = S; S = o; try { ensureBoard(); VIEWS.base(); } catch (e) { S = old; throw e; } save(); toast('読み込みました', true); }
    catch (e) { toast('読み込み失敗：文字列を確認してください'); return false; }
  },
  reset() { if (confirm('本当に最初からやり直しますか？')) { S = fresh(); ensureBoard(); save(); tab = 'base'; } },
};
const QUIET = ['claim', 'quest', 'build', 'rank', 'tower', 'research', 'sell', 'go'];
document.addEventListener('click', e => {
  const t = e.target.closest('[data-tab],[data-act]'); if (!t || t.disabled) return;
  if (t.dataset.tab) { tab = t.dataset.tab; Sound.scene(tab); Sound.sfx('tap'); render(); window.scrollTo(0, 0); return; }
  const f = actions[t.dataset.act];
  if (f) { if (!QUIET.includes(t.dataset.act)) Sound.sfx('tap'); const r = f(t); save(); if (r !== false) render(); }
});
document.addEventListener('input', e => { if (e.target.id === 'vol') Sound.set('vol', +e.target.value); });
// 星図から呼ばれる
function mapInfo(t) {
  return {
    planets: PLANETS.map((P, i) => ({name: P.name, open: i < S.open, prog: S.planets[i].prog, boss: S.planets[i].boss, next: i === S.open - 1,
      busy: S.units.some(u => u.job && SITES[u.job.site].planet === i)})),
    jobs: S.units.filter(u => u.job && u.job.leader === undefined).map(u => { const site = SITES[u.job.site]; return {planet: site.planet, t: Math.min(1, Math.max(0, (t - u.job.start) / (u.job.end - u.job.start))), fight: isFight(site)}; }),
  };
}
function mapTap(i) { Sound.sfx('tap'); if (i < S.open) { draft = {members: [], site: null, planet: i}; planetModal(i); } else toast(`${ui('lock', 16)} まだ航路が開いていません`); }
window.Game = {get S() { return S; }, mapInfo, mapTap, chanceOf, stat, SITES};

// ================= 起動 =================
document.querySelectorAll('[data-ui]').forEach(el => el.outerHTML = ui(el.dataset.ui, 20));
S = load();
try { catchUp(); }
catch (e) {   // それでも描けないデータなら退避して新しく始める
  console.error(e);
  try { localStorage.setItem(SAVE_KEY + '-broken-' + now(), JSON.stringify(S)); } catch (_) {}
  S = fresh(); bootMsg = 'セーブデータが読めなかったため新しく始めました（元のデータは退避済み）'; catchUp();
}
if (bootMsg) toast(bootMsg);
setInterval(() => {
  const t = now();
  if (t - S.lastSeen > 10000) { catchUp(); return; }   // スリープ復帰などで止まっていた: 上限つきで処理
  const rep = newReport();
  const changed = tick(t, rep);
  S.lastSeen = t;
  if (S.board?.day !== today()) { ensureBoard(); requestRender(); }
  if (changed) { announceLive(rep); requestRender(); save(); } else if (pendingRender) requestRender();
  updateBars();
}, 500);
setInterval(save, 5000);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); else catchUp(); });
window.addEventListener('pagehide', save);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
