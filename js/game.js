'use strict';
(() => {
const {STATS, MODELS, ENEMY_TYPES, MATCH, ENGINEER_BONUS, SQUAD_MAX, PLANETS, ITEMS, ENEMIES, SITES, STATION_SLOW, TYPE_NAMES, RARE_RATE, PITY, STATION_PITY, GREAT_RATE,
  SLOT_BASE, TOWER_MAX, towerCost, RESEARCH, buildCost, RANK_MAX, rankCost, LV_MAX, needXp, TRAITS, EN_BASE, BAT_MAX, DOCK_MAX, enCapOf, chargeRate, batteryCost, dockCost,
  FARM_START, FARM_MAX, GROW_MIN, farmCost} = DATA;
const SAVE_KEY = 'mattari-colony-save-v1';
const VERSION = 2;
// 星晶（せいしょう）: めったに手に入らない財産。これでしかできないことに使う
const GEM = {trait: 3, finish: 1, grow: 1, charge: 1};
const GEM_SLOT_COST = [10, 20];
const MIN = 60e3, TRADE_EVERY = 10 * MIN, AI_CHECK_EVERY = 3 * MIN, CATCHUP_STEP = 5 * MIN;
const BG_PLANETS = [0, 1, 2, 3, 4, 5];   // 地表の背景画像がある惑星（assets/bg/p{番号}.jpg）
const ii = (id, size) => ICONS.item(id, size), ui = (n, size, cls) => ICONS.ui(n, size, cls);

// ================= 状態・セーブ =================
let S = null, tab = 'base', sub = 'build', bootMsg = '';
const $ = s => document.querySelector(s);
const now = () => Date.now();
const freshPlanets = () => PLANETS.map(() => ({prog: 0, boss: false}));
function newUnit(model, units) {
  const n = units.filter(u => u.model === model).length + 1, id = units.reduce((a, u) => Math.max(a, u.id), 0) + 1;
  return {id, model, name: `${MODELS[model].name}-${String(n).padStart(2, '0')}`, trait: pick(Object.keys(TRAITS)), lv: 1, xp: 0, rank: 0, bat: 0, en: EN_BASE, enAt: now(), job: null, done: null, hold: false, last: null};
}
const freshFarm = () => ({plots: Array.from({length: FARM_START}, () => ({seed: null, start: 0, end: 0}))});
function fresh() {
  const units = [];
  for (const m of ['miner', 'harvester', 'scout']) units.push(newUnit(m, units));
  return {v: VERSION, cr: 400, inv: {wheatseed: 2}, units, tower: 0, dock: 0, res: {}, planets: freshPlanets(), open: 1, dex: {}, sites: {}, board: null,
    ai: true, focus: 'bal', keep: 50, tradeOn: true, tradeAt: 0, aiCheck: 0, missions: 0, lastSeen: now(), log: [], farm: freshFarm(),
    seen: {wheatseed: 1}, stats: {items: 0, events: 0, harvests: 0, gems: 0, since: now()}, gem: 0, gemSlots: 0, dexAward: 0, guide: 0, tips: {}};
}
const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(+v || 0)));
const esc = v => String(v).replace(/[<>&"']/g, c => ({'<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;'}[c]));
const KEEPS = [20, 50, 100, 200, 500, 1000];
const finite = v => typeof v === 'number' && Number.isFinite(v);
// 帰還結果（受け取り前）を検証。おかしければ捨てる
function cleanDone(d) {
  if (!d || !SITES[d.site] || SITES[d.site].station || !Array.isArray(d.ids) || !Array.isArray(d.models) || !d.models.length || !d.models.every(m => MODELS[m])) return null;
  const items = {}; for (const [k, n] of Object.entries(d.items && typeof d.items === 'object' ? d.items : {})) if (ITEMS[k] && n > 0) items[k] = Math.floor(n);
  return {site: d.site, ids: d.ids.map(x => x | 0), names: esc(d.names || ''), models: d.models.slice(0, SQUAD_MAX), ok: !!d.ok, great: !!d.great, items,
    cr: Math.max(0, +d.cr || 0), xp: Math.max(0, +d.xp || 0), rare: !!d.rare, prog: Math.max(0, +d.prog || 0), note: esc(d.note || '')};
}
function cleanJob(j) {
  if (!j || !SITES[j.site] || !finite(j.start)) return null;
  // 常駐: 旧版の「採掘任務」もここで常駐に置き換える（部隊のメンバーは外れる）
  if (SITES[j.site].station) {
    if (j.leader !== undefined) return null;
    const last = finite(j.last) ? j.last : j.start;
    return {site: j.site, start: j.start, last, drainAt: finite(j.drainAt) ? j.drainAt : last, station: true, manual: !!j.manual, got: Math.max(0, j.got | 0)};
  }
  if (!finite(j.end) || j.end <= j.start) return null;
  const x = {site: j.site, start: j.start, end: j.end, cost: finite(j.cost) ? Math.max(0, j.cost) : 0};
  if (j.leader !== undefined) x.leader = j.leader | 0;
  else { x.party = [...new Set(Array.isArray(j.party) ? j.party.map(i => i | 0) : [])].slice(0, SQUAD_MAX); x.loop = !!j.loop && SITES[j.site].type !== 'boss'; }
  return x;
}
function cleanBoard(b) {
  if (!b || typeof b.day !== 'string' || !Array.isArray(b.quests) || b.v !== 2) return null;
  const ok = b.quests.every(q => q && finite(q.n) && finite(q.cr) && q.reward && typeof q.reward === 'object' && Object.keys(q.reward).every(k => ITEMS[k])
    && (q.type === 'missions' ? TYPE_NAMES[q.mtype] && finite(q.prog) : q.type === 'deliver' && ITEMS[q.item]));
  return ok ? {v: 2, day: b.day, bonus: !!b.bonus, quests: b.quests.map(q => ({...q, done: !!q.done}))} : null;
}
// 古いセーブや不正な文字列を、今の形に補完・検証する（失敗したら例外）
function normalize(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.units) || !o.units.length) throw new Error('bad save');
  const s = fresh(), t = now();
  s.cr = Math.max(0, +o.cr || 0);
  s.inv = {}; for (const [k, n] of Object.entries(o.inv || {})) if (ITEMS[k] && n > 0) s.inv[k] = Math.floor(n);
  s.tower = clampInt(o.tower, 0, TOWER_MAX); s.dock = clampInt(o.dock, 0, DOCK_MAX);
  for (const r of RESEARCH) { const l = clampInt(o.res?.[r.id], 0, r.max); if (l) s.res[r.id] = l; }
  s.open = clampInt(o.open, 1, PLANETS.length);
  if (Array.isArray(o.planets)) s.planets.forEach((p, i) => { const x = o.planets[i]; if (x) { p.prog = Math.max(0, Math.min(100, +x.prog || 0)); p.boss = !!x.boss; } });
  const ids = new Set();
  s.units = o.units.filter(u => u && MODELS[u.model]).map(u => {
    const bat = clampInt(u.bat, 0, BAT_MAX), cap = enCapOf(bat);
    const x = {id: u.id | 0, model: u.model, name: esc(String(u.name || MODELS[u.model].name).slice(0, 30)), lv: clampInt(u.lv, 1, LV_MAX), xp: Math.max(0, +u.xp || 0),
      trait: TRAITS[u.trait] ? u.trait : pick(Object.keys(TRAITS)), rank: clampInt(u.rank, 0, RANK_MAX), bat, en: finite(u.en) ? Math.max(0, Math.min(cap, u.en)) : cap, enAt: finite(u.enAt) ? Math.min(u.enAt, t) : t,
      job: cleanJob(u.job), done: null, hold: !!u.hold, last: null, loopWait: null};
    if (!x.job) x.done = cleanDone(u.done);
    if (u.loopWait && SITES[u.loopWait.site] && Array.isArray(u.loopWait.party)) x.loopWait = {site: u.loopWait.site, party: u.loopWait.party.map(i => i | 0).slice(0, SQUAD_MAX)};
    if (u.last && SITES[u.last.site] && Array.isArray(u.last.party)) x.last = {site: u.last.site, party: u.last.party.map(i => i | 0).slice(0, SQUAD_MAX)};
    return x;
  }).filter(u => !ids.has(u.id) && ids.add(u.id));
  if (!s.units.length) throw new Error('no units');
  // 部隊の整合性: リーダーのいないメンバーは待機に戻す
  const byId = Object.fromEntries(s.units.map(u => [u.id, u]));
  for (const u of s.units) {
    if (u.job?.leader !== undefined && !byId[u.job.leader]?.job?.party?.includes(u.id)) u.job = null;
    if (u.job && !u.job.station && u.job.leader === undefined) {
      u.job.party = u.job.party.filter(id => byId[id] && id !== u.id); u.job.party.unshift(u.id);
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
  s.tradeAt = +o.tradeAt || 0; s.aiCheck = +o.aiCheck || 0; s.missions = o.missions | 0;
  s.lastSeen = finite(o.lastSeen) ? Math.min(o.lastSeen, t) : t;
  s.log = Array.isArray(o.log) ? o.log.slice(0, 40).map(l => esc(String(l).slice(0, 120))) : [];
  for (const k of Object.keys(o.seen || {})) if (ITEMS[k]) s.seen[k] = 1;
  for (const k of Object.keys(s.inv)) s.seen[k] = 1;
  const st = o.stats || {}; s.stats = {items: Math.max(0, +st.items || 0), events: Math.max(0, st.events | 0), harvests: Math.max(0, st.harvests | 0), gems: Math.max(0, st.gems | 0), since: finite(st.since) ? st.since : t};
  s.gem = Math.max(0, o.gem | 0); s.gemSlots = clampInt(o.gemSlots, 0, GEM_SLOT_COST.length); s.dexAward = clampInt(o.dexAward, 0, 10);
  s.guide = clampInt(o.guide, 0, GUIDE.length); for (const k of Object.keys(o.tips || {})) if (HELP[k]) s.tips[k] = 1;
  const plots = Array.isArray(o.farm?.plots) ? o.farm.plots.slice(0, FARM_MAX) : [];
  s.farm = {plots: Array.from({length: Math.max(FARM_START, plots.length)}, (_, i) => {
    const p = plots[i]; return p && ITEMS[p.seed]?.grows && finite(p.start) && finite(p.end) && p.end > p.start ? {seed: p.seed, start: p.start, end: p.end} : {seed: null, start: 0, end: 0};
  })};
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
const addInv = (id, n) => { S.inv[id] = (S.inv[id] || 0) + n; if (n > 0) { S.seen[id] = 1; if (id !== 'data') S.stats.items += n; } if (S.inv[id] <= 0) delete S.inv[id]; };
const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : String(Math.floor(n));
const crs = n => `${ii('cr', 16)}<span class="num">${fmt(n)}</span>`;
const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600); return (h ? h + ':' + String(Math.floor(s % 3600 / 60)).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0'); };
const every = ms => { const s = ms / 1000; return s < 60 ? `${Math.max(1, Math.round(s))}秒` : s < 3600 ? `${Math.round(s / 60)}分` : `${(s / 3600).toFixed(1)}時間`; };
const minsText = m0 => { const m = Math.max(0, Math.round(m0)); return m >= 60 ? `${Math.floor(m / 60)}時間${m % 60 ? m % 60 + '分' : ''}` : `${m}分`; };
const pick = a => a[Math.floor(Math.random() * a.length)];
const R = id => S.res[id] || 0;
const capMs = () => [2, 4, 8, 12][R('offline')] * 3600e3;
const unitById = id => S.units.find(u => u.id === id);
const tr = (u, k, d = 1) => TRAITS[u.trait]?.[k] ?? d;
const stat = (u, k) => (MODELS[u.model].base[k] * (1 + .1 * (u.lv - 1)) + (k === 'cargo' || k === 'speed' ? tr(u, k, 0) : 0)) * (1 + .4 * u.rank);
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
const chanceOf = (us, site) => Math.min(.98, chanceR(powerOf(us, site) / site.req) + tr(us[0], 'chance', 0));
const durOf = (us, site) => site.dur * 1000 * tr(us[0], 'dur') * Math.max(.4, 1 / (1 + .03 * Math.min(...us.map(u => stat(u, 'speed'))))) * (1 - [0, .1, .19, .27][R('speed')]);
const yieldMult = (us, site) => {
  const r = powerOf(us, site) / site.req;
  const cargo = isFight(site) || site.type === 'scan' || site.type === 'ruin' ? 1 : Math.min(3, 1 + stat(us[0], 'cargo') * .04);
  return cargo * (r > 1 ? Math.min(2, 1 + .5 * (r - 1)) : 1) * (1 + .15 * R('cargo'));
};
// 常駐: 1個集めるのにかかる時間（ミリ秒）。能力が足りないとゆっくり
const stationQty = site => Object.values(site.out)[0];
const stationEvery = (u, site) => durOf([u], site) / tr(u, 'dur') * STATION_SLOW / (stationQty(site) * yieldMult([u], site) * chanceOf([u], site) * tr(u, 'work'));
// ---- エネルギー（単位: 分） ----
const enCap = u => enCapOf(u.bat);
const drainOf = u => tr(u, 'drain');
const missionCost = (us, site) => Math.max(.1, Math.round(durOf(us, site) / MIN * Math.max(...us.map(drainOf)) * 10) / 10);
function enNow(u, t = now()) {
  if (u.job?.station) return Math.max(0, u.en - (t - u.job.drainAt) / MIN * drainOf(u));
  if (u.job) return u.en;
  return Math.min(enCap(u), u.en + chargeRate(S.dock) * Math.max(0, t - u.enAt) / MIN);
}
const syncEn = (u, t) => { if (!u.job) { u.en = enNow(u, t); u.enAt = Math.max(u.enAt, t); } };
const readyFor = (u, site, t) => site.station ? enNow(u, t) >= 1 : enNow(u, t) >= missionCost([u], site);
// 燃料（作物）を1つ使う。安いものから
function feed(u, rep) {
  const crop = Object.keys(S.inv).filter(k => ITEMS[k].en).sort((a, b) => ITEMS[a].en - ITEMS[b].en)[0];
  if (!crop) return false;
  addInv(crop, -1); u.en = Math.min(enCap(u), u.en + ITEMS[crop].en);
  if (rep) rep.fed = (rep.fed || 0) + 1;
  return true;
}
const slotsMax = () => SLOT_BASE + S.tower + S.gemSlots;
const slotsUsed = () => S.units.filter(u => u.job).length;
const squadOf = u => (u.job?.party || [u.id]).map(unitById).filter(Boolean);
const canPay = c => S.cr >= (c.cr || 0) && (c.data || 0) <= inv('data') && Object.entries(c.need || {}).every(([k, n]) => inv(k) >= n);
const pay = c => { S.cr -= c.cr || 0; if (c.data) addInv('data', -c.data); for (const [k, n] of Object.entries(c.need || {})) addInv(k, -n); };
const costHtml = c => [c.cr ? `<span class="${S.cr >= c.cr ? 'good' : 'bad'}">${crs(c.cr)}</span>` : '', c.data ? `<span class="${inv('data') >= c.data ? 'good' : 'bad'}">${ii('data', 16)}${inv('data')}/${c.data}</span>` : '',
  ...Object.entries(c.need || {}).map(([k, n]) => `<span class="${inv(k) >= n ? 'good' : 'bad'}">${ii(k, 16)}${fmt(inv(k))}/${n}</span>`)].filter(Boolean).join(' ');
const siteOpen = site => site.planet < S.open && S.planets[site.planet].prog >= site.need;
const idleUnits = () => S.units.filter(u => !u.job && !u.done);
// いま画面に出ている費用に必要な素材の数。自動交易はここまで売らず、AIはここが足りない素材を優先する
function reserve() {
  const need = {}, add = c => { for (const [k, n] of Object.entries(c.need || {})) need[k] = Math.max(need[k] || 0, n); };
  if (S.tower < TOWER_MAX) add(towerCost(S.tower));
  if (S.dock < DOCK_MAX) add(dockCost(S.dock));
  for (const u of S.units) { if (u.rank < RANK_MAX) add(rankCost(u.rank)); if (u.bat < BAT_MAX) add(batteryCost(u.bat)); }
  for (const [k, m] of Object.entries(MODELS)) if (m.tier < S.open) add(buildCost(k, S.units.length));
  if (S.farm.plots.length < FARM_MAX) add(farmCost(S.farm.plots.length));
  for (let i = 0; i < S.open; i++) need[PLANETS[i].res[5]] = Math.max(need[PLANETS[i].res[5]] || 0, S.farm.plots.length);   // 種は区画の数だけ残す
  return need;
}
function gainXp(u, xp, rep) {
  if (!u || u.lv >= LV_MAX || !xp) return;
  u.xp += xp; const lv0 = u.lv;
  while (u.lv < LV_MAX && u.xp >= needXp(u.lv)) { u.xp -= needXp(u.lv); u.lv++; }
  if (u.lv >= LV_MAX) u.xp = 0;
  if (u.lv > lv0 && rep) { rep.lvMap[u.name] = [rep.lvMap[u.name]?.[0] ?? lv0, u.lv]; rep.lv = Object.entries(rep.lvMap).map(([n, [a, b]]) => `${n} Lv${a}→${b}`); }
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
  const Rn = seeded(day + S.open), top = S.open - 1, P = PLANETS[top], f = Math.pow(3, top);
  const item = P.res[Math.floor(Rn() * 2)], n1 = 20 + Math.floor(Rn() * 21);
  // 今いるユニットでこなせる（成功率60%以上）種類から選ぶ
  const can = k => Object.values(SITES).some(st => st.type === k && siteOpen(st) && S.units.some(u => chanceOf([u], st) >= .6));
  const types = ['scan', 'fight', 'ruin'].filter(can), r2 = Rn(), type = types.length ? types[Math.floor(r2 * types.length)] : 'scan', n2 = 4 + Math.floor(Rn() * 5);
  // 3つ目: 討伐素材か、作物（農場を使っていれば）
  const crops = PLANETS.slice(0, S.open).map(p => p.res[6]).filter(k => S.farm.plots.some(pl => ITEMS[pl.seed]?.grows === k) || inv(k));
  const r3 = Rn(), r4 = Rn(), r5 = Rn();
  const third = crops.length && r3 < .5 ? crops[Math.floor(r4 * crops.length)] : PLANETS[Math.floor(r5 * S.open)].res[2];
  const n3 = ITEMS[third].kind === 'crop' ? 6 + Math.floor(Rn() * 7) : 5 + Math.floor(Rn() * 6);
  S.board = {v: 2, day, quests: [
    {type: 'deliver', item, n: n1, cr: Math.round(n1 * ITEMS[item].val * 3 + 100 * f), reward: {data: 3 + top * 2}},
    {type: 'missions', mtype: type, n: n2, prog: 0, cr: Math.round(150 * f), reward: {data: 5 + top * 3}},
    {type: 'deliver', item: third, n: n3, cr: Math.round(n3 * ITEMS[third].val * 3), reward: {[P.res[3]]: 1}},
  ].map(q => ({...q, done: false}))};
}
const questReady = q => !q.done && (q.type === 'missions' ? q.prog >= q.n : inv(q.item) >= q.n);
function questDo(q, rep) {
  if (q.type === 'deliver') addInv(q.item, -q.n);
  q.done = true; S.cr += q.cr;
  for (const [k, n] of Object.entries(q.reward)) addInv(k, n);
  if (S.board.quests.every(x => x.done) && !S.board.bonus) { S.board.bonus = true; gainGem(1, '本日の契約をすべて達成', rep); }
}
// 星晶を得る
function gainGem(n, why, rep) {
  S.gem += n; S.stats.gems += n;
  S.log.unshift(`${why}：星晶+${n}`); S.log.length = Math.min(S.log.length, 40);
  if (rep) { rep.gems += n; (rep.gemWhy = rep.gemWhy || []).push(`${why} +${n}`); }
  else toast(`${ii('sg', 16)} ${why}：星晶+${n}`, true);
}
const dexPct = () => { const all = Object.keys(ITEMS), foes = Object.keys(ENEMIES); return (all.filter(k => S.seen[k]).length + foes.filter(k => S.dex[k]?.n).length) / (all.length + foes.length); };
function dexCheck(rep) { const d = Math.floor(dexPct() * 10); if (d > S.dexAward) { const n = d - S.dexAward; S.dexAward = d; gainGem(2 * n, `図鑑が${d * 10}%に到達`, rep); return true; } return false; }
const questTitle = q => q.type === 'missions' ? `${TYPE_NAMES[q.mtype]}任務を${q.n}回成功` : `${ITEMS[q.item].name}を${q.n}個納品`;
const questIcon = q => q.type === 'missions' ? ui({scan: 'map', ruin: 'dex', fight: 'sword'}[q.mtype] || 'map', 24) : ii(q.item, 24);
const rewardHtml = q => crs(q.cr) + ' ' + Object.entries(q.reward).map(([k, n]) => `${ii(k, 16)}×${n}`).join(' ');

// ================= 任務と常駐 =================
function newReport() { return {n: 0, ok: 0, cr: 0, items: {}, lv: [], lvMap: {}, unlocks: [], bosses: [], found: [], tired: [], events: [], gems: 0, rares: 0, greats: 0, sold: 0, quests: 0, sent: 0, harvests: 0, fed: 0, live: [], leaders: []}; }
// ids: 出撃するユニット（先頭がリーダー）。任務はエネルギーを先に払う。常駐は働いた分だけ減る
function startJob(ids, siteId, at, loop, byAi) {
  const us = ids.map(unitById), site = SITES[siteId], lead = us[0];
  for (const u of us) { syncEn(u, at); u.hold = false; u.loopWait = null; }
  lead.last = {site: siteId, party: [...ids]};
  if (site.station) { lead.job = {site: siteId, start: at, last: at, drainAt: at, station: true, manual: !byAi && aiOn(), got: 0}; return; }
  const end = at + durOf(us, site), cost = missionCost(us, site);
  for (const u of us) u.en = Math.max(0, u.en - cost);
  lead.job = {site: siteId, start: at, end, cost, party: [...ids], loop: !!loop && site.type !== 'boss'};
  for (const u of us.slice(1)) u.job = {site: siteId, start: at, end, cost, leader: lead.id};
}
// 任務から戻った（または常駐を終えた）ユニットは、その時点から充電を始める
const backHome = (u, at) => { u.job = null; u.enAt = at; };
// 常駐ユニットが t までに集めた分を受け取る。エネルギーが切れたらそこで帰還
function stationCollect(u, t, rep) {
  const j = u.job, site = SITES[j.site];
  let empty = j.drainAt + u.en * MIN / drainOf(u);
  while (empty < t && R('fuel') && feed(u, rep)) empty = j.drainAt + u.en * MIN / drainOf(u);
  const until = Math.min(t, empty), out = empty <= t;
  const iv = stationEvery(u, site), n = Math.min(100000, Math.max(0, Math.floor((until - j.last) / iv)));
  if (n > 0) {
    j.last += n * iv; j.got += n;
    const item = Object.keys(site.out)[0], st = S.sites[site.id] = S.sites[site.id] || {n: 0, dry: 0};
    st.n += n; addInv(item, n); rep.items[item] = (rep.items[item] || 0) + n;
    gainXp(u, n * site.xp / 4, rep);
  }
  // 希少石: 働いた時間10分ごとに抽選（集める速さには左右されない）。STATION_PITY 回外れが続いたら確定
  { const st = S.sites[site.id] = S.sites[site.id] || {n: 0, dry: 0}; let rares = 0;
    const rolls = Math.floor((until - j.drainAt) / (10 * MIN)) + (Math.random() < ((until - j.drainAt) % (10 * MIN)) / (10 * MIN) ? 1 : 0);
    for (let i = 0; i < Math.min(rolls, 500); i++) { st.dry++; if (st.dry >= PITY || Math.random() < RARE_RATE[site.type] * tr(u, 'rare')) { rares++; st.dry = 0; } }
    if (rares) { addInv(site.rare, rares); rep.items[site.rare] = (rep.items[site.rare] || 0) + rares; rep.rares += rares; rep.stationRare = true; } }
  // 出来事: 働いた10分ごとに抽選
  const evs = Math.floor((until - j.drainAt) / (10 * MIN)) + (Math.random() < ((until - j.drainAt) % (10 * MIN)) / (10 * MIN) ? 1 : 0);
  for (let i = 0; i < Math.min(evs, 50); i++) if (Math.random() < .18 * tr(u, 'ev')) stationEvent(u, site, rep);
  u.en = Math.max(0, u.en - (until - j.drainAt) / MIN * drainOf(u)); j.drainAt = until;
  if (out) {
    u.en = 0; backHome(u, until); rep.tired.push(u.name);
    S.log.unshift(`${u.name}：${site.name}でエネルギー切れ、帰還して充電中`); S.log.length = Math.min(S.log.length, 40);
  }
  return n > 0 || out;
}
// ================= 出来事 =================
function addEvent(rep, text) {
  S.stats.events++; S.log.unshift(text); S.log.length = Math.min(S.log.length, 40);
  if (rep && rep.events.length < 30) rep.events.push(text);
}
const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
function stationEvent(u, site, rep) {
  const item = Object.keys(site.out)[0], P = PLANETS[site.planet], gain = (k, n) => { addInv(k, n); rep.items[k] = (rep.items[k] || 0) + n; };
  const evs = [
    [3, () => { const n = randInt(3, 8); gain(item, n); return `${u.name}が${site.name}で小さな当たりを見つけた（${ITEMS[item].name}+${n}）`; }],
    [2, () => { const n = randInt(1, 3) * (site.planet + 1); gain('data', n); return `${u.name}が謎の信号を記録した（解析データ+${n}）`; }],
    [2, () => { const c = randInt(20, 60) * Math.pow(3, site.planet); S.cr += c; rep.cr += c; return `${u.name}が古い部品を拾って売った（+${fmt(c)}cr）`; }],
    [2, () => { const k = P.res[7]; const n = randInt(2, 6); gain(k, n); return `${u.name}が帰り道で${ITEMS[k].name}を${n}個拾った`; }],
    [1, () => { u.en = Math.max(0, u.en - 5); return `${P.name}で天候が荒れ、${u.name}は物陰でひと休みした（エネルギー-5）`; }],
    [1, () => { gainXp(u, site.xp * 3, rep); return `${u.name}は${P.name}の現地生物とにらめっこした。なぜか少し賢くなった`; }],
    [.12, () => { gainGem(1, `${u.name}が星晶のかけらを見つけた`, rep); return `${u.name}が${site.name}できらめく星晶のかけらを見つけた！`; }],
    [site.planet < S.open && S.planets[site.planet].prog >= 50 ? 1 : 0, () => { const k = P.res[5]; gain(k, 1); return `${u.name}の脚に${ITEMS[k].name}がくっついていた`; }],
  ];
  const tot = evs.reduce((a, e) => a + e[0], 0); let x = Math.random() * tot;
  for (const [w, f] of evs) { if ((x -= w) < 0) { addEvent(rep, f()); return; } }
}
function missionEvent(lead, site, r) {
  const P = PLANETS[site.planet];
  const evs = [
    () => { const k = P.res[7], n = randInt(3, 8); r.items[k] = (r.items[k] || 0) + n; return `${lead.name}が途中で${ITEMS[k].name}を${n}個持ち帰った`; },
    () => { const n = randInt(1, 3) * (site.planet + 1); r.items.data = (r.items.data || 0) + n; return `${lead.name}が古い記録装置を見つけた（解析データ+${n}）`; },
    () => { r.xp = Math.round(r.xp * 1.5); return `${lead.name}は道中で新しい動き方を覚えた（経験値×1.5）`; },
    () => { const c = randInt(20, 60) * Math.pow(3, site.planet); r.cr += c; return `${lead.name}が漂流物の中から換金できる部品を見つけた（+${fmt(c)}cr）`; },
  ];
  r.event = pick(evs)();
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
    if (again && ITEMS[k].rare) { r.items[k] = 1; continue; }   // 2回目以降も希少石は1つ
    // 解析データは積載や能力の余裕では増えない
    r.items[k] = k === 'data' ? q * g : Math.max(1, Math.round(q * ym * g * (again ? .3 : site.type === 'boss' ? 1 : .8 + Math.random() * .4)));
  }
  if (site.cr) r.cr = Math.round(site.cr * (.9 + Math.random() * .2) * g * (again ? .3 : 1));
  if (site.prog) r.prog = site.prog * (1 + .5 * R('sensor')) * g;
  // 希少石: 任務の長さに比例した確率（10分の任務で RARE_RATE）。働いた時間が PITY×10分 たまると確定
  const st = S.sites[site.id] = S.sites[site.id] || {n: 0, dry: 0}, w = Math.min(3, j.end - j.start > 0 ? (j.end - j.start) / (10 * MIN) : 1);
  r.work = w;
  if (site.type !== 'boss' && (st.dry + w >= PITY || Math.random() < RARE_RATE[site.type] * g * w * tr(lead, 'rare'))) { r.items[site.rare] = (r.items[site.rare] || 0) + 1; r.rare = true; }
  r.xp = Math.round(site.xp * (r.great ? 1.5 : 1) / Math.sqrt(n));
  r.note = pick(r.great ? NOTES.great : NOTES.ok);
  // 出来事（任務）
  if (Math.random() < .15 * tr(lead, 'ev')) missionEvent(lead, site, r);
  return r;
}
function applyRes(r, rep) {
  const site = SITES[r.site], st = S.sites[site.id] = S.sites[site.id] || {n: 0, dry: 0};
  S.missions++; rep.n++;
  if (r.ok) {
    st.n++; rep.ok++;
    if (r.rare) { st.dry = 0; rep.rares++; } else if (site.type !== 'boss') st.dry += r.work || 1;
    if (r.great) rep.greats++;
    if (site.enemy) { const d = S.dex[site.enemy] = S.dex[site.enemy] || {n: 0, fail: 0}; d.n++; }
    const P = S.planets[site.planet];
    if (r.prog) {
      const before = P.prog; P.prog = Math.min(100, P.prog + r.prog);
      // 探査で新しい地点が見つかる
      for (const s2 of Object.values(SITES)) if (s2.planet === site.planet && s2.need > before && s2.need <= P.prog) { (r.found = r.found || []).push(s2.id); rep.found.push(s2.id); gainGem(1, `新しい場所を発見（${s2.name}）`, rep); }
    }
    if (site.type === 'boss' && !P.boss) { P.boss = true; r.bossFirst = true; rep.bosses.push(site.planet); gainGem(5, `${ENEMIES[site.enemy].name}を初めて撃破`, rep); if (site.planet === PLANETS.length - 1) r.ending = rep.ending = true; }
    for (const q of S.board?.quests || []) if (q.type === 'missions' && !q.done && (q.mtype === site.type || (q.mtype === 'fight' && site.type === 'boss'))) q.prog = Math.min(q.n, q.prog + 1);
  } else if (site.enemy) { const d = S.dex[site.enemy] = S.dex[site.enemy] || {n: 0, fail: 0}; d.fail++; }
  S.cr += r.cr; rep.cr += r.cr;
  for (const [k, n] of Object.entries(r.items)) { addInv(k, n); rep.items[k] = (rep.items[k] || 0) + n; }
  for (const id of r.ids) gainXp(unitById(id), r.xp, rep);
  // 惑星の解放: 探査100% かつ 守護個体を撃破
  const P = S.planets[S.open - 1];
  if (S.open < PLANETS.length && P.prog >= 100 && P.boss) { S.open++; r.unlock = S.open - 1; rep.unlocks.push(S.open - 1); }
  if (rep.live.length < 60) rep.live.push(r);
  if (!rep.leaders.includes(r.ids[0])) rep.leaders.push(r.ids[0]);
  if (r.event) addEvent(rep, r.event);
  S.log.unshift(`${r.names}：${site.name} ${r.ok ? (r.great ? '大成功' : '成功') : '失敗'}${r.rare ? '（レア）' : ''}`);
  S.log.length = Math.min(S.log.length, 40);
}
// ================= AI管制 =================
const FOCUS = {bal: '均等', mine: '採掘重視', bio: '採取重視', scan: '探査重視', fight: '討伐重視'};
const focusOf = site => ({mine: 'mine', bio: 'bio', seed: 'bio', scan: 'scan', ruin: 'scan', fight: 'fight'}[site.type]);
// AIの物の値打ち: 足りない素材はとても高く、希少石は足りない時だけ、解析データは研究に要る時だけ
const dataNeeded = () => RESEARCH.some(r => (S.res[r.id] || 0) < r.max && r.cost[S.res[r.id] || 0].data > inv('data'));
function itemWorth(k, want) {
  if (k === 'data') return dataNeeded() ? 15 : 1;
  const it = ITEMS[k], short = inv(k) < (want[k] || 0);
  if (it.rare) return short ? it.val * 25 : it.val * .1;   // 改修に足りない希少石は、昔の星へ戻ってでも探す
  const over = inv(k) > Math.max(S.keep, want[k] || 0) * 4;   // 大量に余っている物は後回し
  return Math.max(it.val, 3) * (short ? 6 : over ? .3 : 1);
}
// そのユニットをその場所に出したときの、1秒あたりの価値
function siteScore(u, site, want) {
  const c = chanceOf([u], site); if (c < .6) return 0;
  let v;
  if (site.station) v = itemWorth(Object.keys(site.out)[0], want) / stationEvery(u, site) * 1000 + RARE_RATE[site.type] * ITEMS[site.rare].val / 600;
  else {
    v = Object.entries(site.out).reduce((a, [k, q]) => a + q * itemWorth(k, want), 0) * yieldMult([u], site) + (site.cr || 0) + RARE_RATE[site.type] * ITEMS[site.rare].val;
    if (site.type === 'scan' && S.planets[site.planet].prog < 100) v += 120 * Math.pow(2.5, site.planet);   // 探査中の星は優先
    v = c * v / durOf([u], site) * 1000;
  }
  return v * (S.focus === focusOf(site) ? 3 : 1) * (topStat(u) === site.stat ? 1.3 : 1);
}
function bestSite(u, want = reserve(), t = now()) {
  let best = null, bs = 0;
  for (const site of Object.values(SITES)) {
    if (site.type === 'boss' || !siteOpen(site) || !readyFor(u, site, t)) continue;
    const sc = siteScore(u, site, want); if (sc > bs) { bs = sc; best = site; }
  }
  return best && {site: best, score: bs};
}
const aiOn = () => R('ai') > 0 && S.ai;
// AIは、充電が8割を超えたユニットだけを出す
function aiAssign(at, rep) {
  if (!aiOn()) return false;
  let sent = false, want = null;
  for (const u of S.units) {
    if (slotsUsed() >= slotsMax()) break;
    if (u.job || u.done || u.hold || enNow(u, at) < enCap(u) * .8) continue;
    const b = bestSite(u, want = want || reserve(), at); if (!b) continue;
    startJob([u.id], b.site.id, at, false, true); rep.sent++; sent = true;
  }
  return sent;
}
// AIが置いた常駐を時々見直す（もっと良い場所が見つかったら移る）
function aiRebalance(t, rep) {
  if (!aiOn() || t - S.aiCheck < AI_CHECK_EVERY) return false;
  S.aiCheck = t; const want = reserve(); let moved = false;
  for (const u of S.units) {
    if (!u.job?.station || u.job.manual) continue;   // AI管制ON中に手で置いた常駐は動かさない
    const cur = siteScore(u, SITES[u.job.site], want), b = bestSite(u, want, t);
    if (b && b.site.id !== u.job.site && b.score > cur * 1.4) {
      stationCollect(u, t, rep); if (!u.job) continue;
      backHome(u, t); startJob([u.id], b.site.id, t, false, true); moved = true;
    }
  }
  return moved;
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
// ================= 農場 =================
const growMs = seed => GROW_MIN[ITEMS[seed].planet] * MIN;
function plant(p, seed, at) { if (!inv(seed)) return false; addInv(seed, -1); p.seed = seed; p.start = at; p.end = at + growMs(seed); return true; }
function harvest(p, rep) {
  const crop = ITEMS[p.seed].grows, n = 3 + Math.floor(Math.random() * 3), back = 1 + (Math.random() < .5 ? 1 : 0);
  addInv(crop, n); addInv(p.seed, back);
  rep.items[crop] = (rep.items[crop] || 0) + n; rep.items[p.seed] = (rep.items[p.seed] || 0) + back; rep.harvests++; S.stats.harvests++;
  const seed = p.seed, end = p.end; p.seed = null; p.start = p.end = 0;
  return {seed, end};
}
function farmTick(t, rep) {
  if (!R('farm')) return false;
  let any = false;
  for (const p of S.farm.plots) {
    let guard = 0;
    while (p.seed && p.end <= t && guard++ < 1000) { const h = harvest(p, rep); any = true; plant(p, h.seed, h.end); }
  }
  return any;
}
const farmReady = () => S.farm.plots.filter(p => p.seed && p.end <= now()).length;

function tick(t, rep) {
  let changed = false;
  for (let pass = 0; pass < 8; pass++) {
    let any = false;
    for (const u of S.units) {
      if (!u.job || u.job.station || u.job.leader !== undefined) continue;
      let guard = 0;
      while (u.job && !u.job.station && u.job.end <= t && guard++ < 5000) {
        const r = roll(u), endAt = u.job.end, site = u.job.site, party = u.job.party, loop = u.job.loop && R('loop') > 0 && SITES[site].type !== 'boss';
        for (const m of squadOf(u)) backHome(m, endAt);
        changed = any = true;
        if (loop || aiOn()) {
          applyRes(r, rep);
          const ms = party.map(unitById);
          if (loop && ms.every(m => m && !m.job && !m.done && !m.hold) && ms.every(m => enNow(m, endAt) >= missionCost(ms, SITES[site]))) startJob(party, site, endAt, true);
          else { if (loop && !aiOn()) u.loopWait = {site, party: [...party]}; aiAssign(endAt, rep); }   // エネルギー不足なら、充電がたまり次第再出発
        } else u.done = r;
      }
    }
    if (aiAssign(t, rep)) changed = any = true;
    if (!any) break;
  }
  // 自動反復の充電待ち：全員のエネルギーがたまったら同じ任務へ再出発
  for (const u of S.units) {
    const w = u.loopWait; if (!w) continue;
    const ms = w.party.map(unitById), site = SITES[w.site];
    if (!site || !siteOpen(site) || !R('loop') || ms.some(m => !m || m.done || m.hold || (m.job && m !== u)) || u.job) { if (u.job || ms.some(m => !m || m.done || m.hold)) u.loopWait = null; continue; }
    if (ms.every(m => !m.job) && slotsUsed() + ms.length <= slotsMax()) {
      const ready = ms.reduce((a, m) => Math.max(a, m.enAt + Math.max(0, missionCost(ms, site) - m.en) / chargeRate(S.dock) * MIN), 0);
      if (ready <= t) { u.loopWait = null; startJob(w.party, w.site, Math.max(ready, ms.reduce((a, m) => Math.max(a, m.enAt), 0)), true); changed = true; }
    }
  }
  for (const u of S.units) if (u.job?.station && stationCollect(u, t, rep)) changed = true;
  if (aiRebalance(t, rep)) changed = true;
  if (farmTick(t, rep)) changed = true;
  if (dexCheck(rep)) changed = true;
  // AIは任務回数の契約と、残す数を超えている分の納品だけを自動で済ませる
  if (aiOn()) for (const q of S.board?.quests || []) if (questReady(q) && (q.type === 'missions' || inv(q.item) - q.n >= Math.max(S.keep, reserve()[q.item] || 0))) { questDo(q, rep); rep.quests++; changed = true; }
  if (R('trade') && S.tradeOn && t - S.tradeAt >= TRADE_EVERY) { S.tradeAt = t; const g = sellSurplus(); if (g) { rep.sold += g; changed = true; } }
  return changed;
}
// 起動時・復帰時の追いつき処理（放置上限つき）。充電→再出撃が繰り返されるよう、5分きざみで進める
function catchUp() {
  const t = now(), gap = Math.max(0, t - S.lastSeen), cap = capMs();
  if (gap > cap) {   // 上限を超えた分の時間は、なかったことにする
    const ex = gap - cap;
    for (const u of S.units) {
      if (u.job) { u.job.start += ex; if (u.job.station) { u.job.last += ex; u.job.drainAt += ex; } else u.job.end += ex; }
      else u.enAt += ex;
    }
    for (const p of S.farm.plots) if (p.seed) { p.start += ex; p.end += ex; }
    S.tradeAt += ex; S.aiCheck += ex;
  }
  const rep = newReport(), from = t - Math.min(gap, cap);
  ensureBoard();
  aiAssign(from, rep);   // 待機していたユニットは留守にした時点から動いていた扱い
  for (let s = from + CATCHUP_STEP; s < t; s += CATCHUP_STEP) tick(s, rep);
  tick(t, rep);
  save(); render();
  if (gap > 5 * MIN && (rep.n || rep.sold || Object.keys(rep.items).length)) showReportModal(rep, `おかえりなさい（${fmtGap(Math.min(gap, cap))}）`, gap > cap ? `放置の上限（${cap / 3600e3}時間）を超えた分は進んでいません。研究「長期稼働プログラム」で延ばせます。` : '');
  else announceLive(rep);
}
const fmtGap = ms => { const h = Math.floor(ms / 3600e3), m = Math.floor(ms % 3600e3 / 60e3); return (h ? h + '時間' : '') + m + '分'; };

// ================= 画面の部品 =================
const unitImg = (model, size = 64, cls = '') => `<img class="unit ${cls}" src="assets/units/${model}.png" style="height:${size}px" alt="">`;
const enemyImg = (id, size = 56, cls = '') => { const e = ENEMIES[id]; return `<img class="enemy ${cls}" src="assets/enemies/${e.img}.png" style="height:${size}px;${e.f ? 'filter:' + e.f : ''}" alt="">`; };
const planetImg = (i, size = 40) => `<img class="planet" src="assets/planets/p${i}.png" style="height:${size}px" alt="">`;
const siteIcon = (site, size = 44) => site.enemy ? enemyImg(site.enemy, size) : `<span class="siteic t-${site.type}" style="width:${size}px;height:${size}px">${ii(Object.keys(site.out).find(k => k !== 'data') || 'data', Math.round(size * .62))}</span>`;
const typeTag = site => `<span class="tt t-${site.type}">${TYPE_NAMES[site.type]}${site.station ? '・常駐' : ''}</span>`;
const bar = (s, e) => `<div class="bar"><i data-s="${s}" data-e="${e}"></i></div>`;
const pctClass = p => p >= 80 ? 'good' : p >= 50 ? 'gold' : 'bad';
const h2 = (icon, text, right = '') => `<h2>${ui(icon, 16)} <span>${text}</span>${right ? `<span class="h2r">${right}</span>` : ''}</h2>`;
const traitTag = u => `<span class="tag trait" title="${TRAITS[u.trait].d}">${TRAITS[u.trait].n}</span>`;
// エネルギーのゲージ（data-en で毎秒更新）
const enBar = u => { const e = enNow(u), c = enCap(u); return `<div class="en ${u.job?.station ? 'drain' : u.job ? '' : 'charge'}" data-en="${u.id}"><i style="width:${e / c * 100}%"></i></div>`; };
const enText = u => { const e = enNow(u), c = enCap(u); return u.job?.station ? `残り${minsText(e / drainOf(u))}` : u.job ? `${Math.floor(e)}/${c}` : e >= c ? `満タン ${c}` : `充電中 ${Math.floor(e)}/${c}・満タンまで${minsText((c - e) / chargeRate(S.dock))}${u.loopWait ? '（たまったら反復を再開）' : ''}`; };
function statBars(u) {
  const vals = Object.keys(STATS).map(k => [k, stat(u, k)]), mx = Math.max(20, ...vals.map(v => v[1]));
  return `<div class="stats">${vals.map(([k, v]) => `<div class="st"><span>${STATS[k]}</span><div class="sb"><i style="width:${v / mx * 100}%"></i></div><b class="num">${Math.round(v)}</b></div>`).join('')}</div>`;
}
function jobPhase(u, t) { const j = u.job, p = Math.min(1, Math.max(0, (t - j.start) / (j.end - j.start))); return p < .25 ? 'go' : p < .75 ? 'work' : 'back'; }
function jobStatus(u, t) {
  const site = SITES[u.job.site], ph = jobPhase(u, t), far = site.planet > 0;
  return {go: far ? `${PLANETS[site.planet].name}へ航行中` : `${site.name}へ移動中`, work: isFight(site) ? '交戦中！' : `${TYPE_NAMES[site.type]}中`, back: far ? '基地へ帰投中' : '基地へ帰還中'}[ph];
}

// ================= 各画面 =================
function viewBase() {
  const t = now(), used = slotsUsed(), mx = slotsMax();
  // 格納庫: 待機中のユニットが床に並ぶ（タップで出撃）
  const home = idleUnits().slice(0, 6);
  let h = `<div class="hangar">${home.map((u, i) => `<button class="hu" data-act="sendUnit" data-id="${u.id}" style="left:${(i + .5) / Math.max(home.length, 3) * 100}%">${unitImg(u.model, 64)}${enBar(u)}</button>`).join('')}
    ${home.length ? '' : '<div class="hempty">全ユニット出撃中</div>'}</div>`;
  h += `<div class="card status"><div class="row"><div class="grow">${ui('slot', 18)} 管制枠 <b class="num">${used}/${mx}</b><div class="slots">${Array.from({length: mx}, (_, i) => `<i class="${i < used ? 'on' : ''}"></i>`).join('')}</div></div>
    ${R('ai') ? `<button class="btn ${S.ai ? 'on' : ''}" data-act="ai">${ui('ai', 16)} AI管制 ${S.ai ? 'ON' : 'OFF'}</button>` : ''}</div>
    ${R('ai') && S.ai ? `<div class="seg" style="margin-top:6px">${Object.entries(FOCUS).map(([k, n]) => `<button class="btn sm ${S.focus === k ? 'on' : ''}" data-act="focus" data-id="${k}">${n}</button>`).join('')}</div>` : ''}</div>`;
  h += guideCard();
  // 帰還報告
  const done = S.units.filter(u => u.done);
  if (done.length) {
    h += h2('check', '帰還報告', done.length > 1 ? `<button class="btn sm pri" data-act="claimAll">まとめて受け取る</button>` : '');
    for (const u of done) { const site = SITES[u.done.site];
      h += `<div class="card row hl">${u.done.models.map(m => unitImg(m, 44)).join('')}<div class="grow"><b>${u.done.names}</b><div class="sub">${site.name}から帰還</div></div><button class="btn pri" data-act="claim" data-id="${u.id}">報告を見る</button></div>`; }
  }
  // 常駐中
  const st = S.units.filter(u => u.job?.station);
  if (st.length) {
    h += h2('pick', `常駐中（${st.length}）`);
    for (const u of st) {
      const site = SITES[u.job.site], iv = stationEvery(u, site), item = Object.keys(site.out)[0];
      h += `<div class="card"><div class="row">${unitImg(u.model, 44)}<div class="grow"><div>${typeTag(site)} <b>${site.name}</b></div>
        <div class="sub">${u.name}／${ii(item, 14)} ${every(iv)}に1個・計<span class="num">${u.job.got}</span></div>
        <div class="row small" style="gap:5px">${ui('bolt', 12)}${enBar(u)}<span class="sub" data-entext="${u.id}">${enText(u)}</span></div></div>
        <div class="right">${Object.keys(S.inv).some(k => ITEMS[k].en) ? `<button class="btn sm" data-act="feed" data-id="${u.id}">${ui('fuel', 14)} 給油</button>` : ''}<button class="btn sm" data-act="recall" data-id="${u.id}">呼び戻す</button></div></div>${bar(u.job.last, u.job.last + iv)}</div>`;
    }
  }
  // 任務中
  const leaders = S.units.filter(u => u.job && !u.job.station && u.job.leader === undefined);
  h += h2('map', `任務中（${leaders.length}）`);
  if (!leaders.length) h += `<div class="card sub">任務に出ている部隊はいません。探査・遺跡調査・討伐は、行って帰ってくる「任務」です。</div>`;
  for (const u of leaders) {
    const site = SITES[u.job.site], us = squadOf(u);
    h += `<div class="card"><div class="row"><div class="imgs">${us.map(m => unitImg(m.model, 48)).join('')}</div><div class="grow"><div>${typeTag(site)} <b>${site.name}</b></div>
      <div class="sub">${PLANETS[site.planet].name}／<span data-status="${u.id}">${jobStatus(u, t)}</span></div><div class="sub">${us.map(m => m.name).join('・')}</div></div>
      <div class="right"><span class="num small" data-left="${u.job.end}"></span>${R('loop') && site.type !== 'boss' ? `<button class="btn sm ${u.job.loop ? 'on' : ''}" data-act="loop" data-id="${u.id}">${ui('loop', 14)} 反復</button>` : ''}<button class="btn sm" data-act="recall" data-id="${u.id}">呼び戻す</button>${S.gem >= GEM.finish ? `<button class="btn sm gembtn" data-act="gemFinish" data-id="${u.id}">${ii('sg', 14)}${GEM.finish} すぐ完了</button>` : ''}</div></div>${bar(u.job.start, u.job.end)}</div>`;
  }
  // 待機中
  const idle = idleUnits();
  const held = aiOn() && idle.some(u => u.hold);
  h += h2('base', `待機中（${idle.length}）`, held ? '<button class="btn sm" data-act="unhold">待機指示を解除してAIに任せる</button>' : '');
  h += `<div class="grid">${idle.map(u => `<button class="ucard" data-act="sendUnit" data-id="${u.id}">${unitImg(u.model, 64)}<b>${u.name}</b><span class="sub">Lv${u.lv}${u.rank ? '・改' + u.rank : ''}　${STATS[topStat(u)]}${Math.round(stat(u, topStat(u)))}</span>
    ${enBar(u)}<span class="sub" data-entext="${u.id}">${enText(u)}</span>${u.hold && aiOn() ? '<span class="tag">待機指示</span>' : ''}</button>`).join('') || '<span class="sub">全員出撃中</span>'}</div>`;
  h += viewBoard();
  // 資源
  const have = Object.keys(S.inv).filter(k => S.inv[k] > 0);
  h += h2('factory', '資源');
  h += `<div class="card">` + (have.length ? PLANETS.map((P, i) => { const ks = P.res.filter(k => inv(k)); return ks.length ? `<div class="invrow">${planetImg(i, 18)}${ks.map(k => `<span class="chip ${ITEMS[k].rare ? 'r' : ''}">${ii(k)} ${ITEMS[k].name} <b class="num">${fmt(inv(k))}</b></span>`).join('')}</div>` : ''; }).join('') : '<span class="sub">まだ何もありません</span>')
    + (inv('data') ? `<div class="invrow"><span class="chip">${ii('data')} 解析データ <b class="num">${fmt(inv('data'))}</b></span></div>` : '')
    + `<button class="btn" style="margin-top:6px;width:100%" data-act="sell">${ui('trade', 16)} 余りを売る（各${S.keep}個と、製造・強化に要る分は残す）</button></div>`;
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
  let h = `<div class="scene"><canvas id="starmap"></canvas></div><div class="sub center">惑星をタップで場所の一覧。探査が進むと新しい場所が見つかり、100%で守護個体が現れます。倒すと次の星へ。</div>`;
  PLANETS.forEach((P, i) => {
    const open = i < S.open, p = S.planets[i];
    if (!open) { h += `<div class="card row dim">${ui('lock', 28)}<div class="grow">？？？<div class="sub">${i === S.open ? `${PLANETS[i - 1].name}の探査を100%にし、守護個体を倒すと解放` : '未知の星'}</div></div></div>`; return; }
    const busy = S.units.filter(u => u.job && u.job.leader === undefined && SITES[u.job.site].planet === i).length;
    const sites = Object.values(SITES).filter(s => s.planet === i), found = sites.filter(siteOpen).length;
    h += `<button class="card row pl" data-act="planet" data-i="${i}">${planetImg(i, 48)}<div class="grow"><b>${P.name}</b>${busy ? ` <span class="tag">出撃中 ${busy}</span>` : ''}<div class="sub">${P.d}</div>
      <div class="sub">探査 <span class="num">${Math.floor(p.prog)}%</span>　発見 <span class="num">${found}/${sites.length}</span>　守護個体 ${p.boss ? '<span class="good">撃破済み</span>' : p.prog >= 100 ? '<span class="bad">出現中</span>' : '<span class="sub">未発見</span>'}</div><div class="bar"><i style="width:${p.prog}%"></i></div></div></button>`;
  });
  return h + viewDex();
}
function viewDex() {
  const all = Object.keys(ITEMS), seen = all.filter(k => S.seen[k]).length, foes = Object.keys(ENEMIES), met = foes.filter(k => S.dex[k]?.n).length;
  let h = h2('dex', '図鑑', `<span class="num">${Math.floor((seen + met) / (all.length + foes.length) * 100)}%</span>`);
  h += `<div class="card"><div class="sub" style="margin-bottom:5px">資源 ${seen}/${all.length}</div><div class="inv">${all.map(k => S.seen[k] ? `<span class="chip ${ITEMS[k].rare ? 'r' : ''}">${ii(k)} ${ITEMS[k].name}</span>` : '<span class="chip dim">？？？</span>').join('')}</div></div>`;
  h += `<div class="sub" style="margin:8px 2px 4px">敵性生物 ${met}/${foes.length}</div>`;
  for (const [id, e] of Object.entries(ENEMIES)) {
    const d = S.dex[id], pl = +id.slice(1);
    if (!d?.n && !d?.fail) { h += `<div class="card row dim">${ui('lock', 24)}<div class="grow">？？？<div class="sub">${pl < S.open ? PLANETS[pl].name + 'のどこかに' : '未知の星に'}生息</div></div></div>`; continue; }
    h += `<div class="card row">${enemyImg(id, 56)}<div class="grow"><b>${e.name}</b> <span class="tt t-fight">${ENEMY_TYPES[e.type]}</span>${id[0] === 'b' ? ' <span class="tt t-boss">守護個体</span>' : ''}<div class="sub">${e.d}</div>
      <div class="sub">${PLANETS[pl].name}／撃破 <span class="num">${d.n}</span>　撤退 <span class="num">${d.fail}</span></div></div></div>`;
  }
  const days = Math.max(1, Math.ceil((now() - S.stats.since) / 86400e3));
  h += h2('star', '統計') + `<div class="card small stats2">
    <div>開拓 <b class="num">${days}</b>日目</div><div>任務 <b class="num">${fmt(S.missions)}</b>回</div><div>集めた資源 <b class="num">${fmt(S.stats.items)}</b>個</div>
    <div>収穫 <b class="num">${fmt(S.stats.harvests)}</b>回</div><div>出来事 <b class="num">${fmt(S.stats.events)}</b>件</div><div>ユニット <b class="num">${S.units.length}</b>体</div></div>`;
  h += h2('star', '星晶（せいしょう）', `${ii('sg', 16)}<span class="num">${S.gem}</span>`) + `<div class="card small">めったに手に入らない結晶。これでしかできないことに使えます。
    <div class="sub" style="margin-top:4px">手に入る：守護個体の初撃破(+5)、新しい場所の発見(+1)、その日の契約を全部達成(+1)、図鑑10%ごと(+2)、ごくまれな出来事</div>
    <div class="sub">使いみち：個性を選ぶ(${GEM.trait})、任務をすぐ完了(${GEM.finish})、作物をすぐ実らせる(${GEM.grow})、エネルギー満タン(${GEM.charge})、特別管制枠(${GEM_SLOT_COST.join('/')})</div>
    <div class="sub">これまでに得た数：<span class="num">${S.stats.gems}</span></div></div>`;
  h += h2('contract', '記録（出来事・任務）') + `<div class="card log">${S.log.length ? S.log.map(l => `<div>${l}</div>`).join('') : '<span class="sub">まだ記録がありません</span>'}</div>`;
  return h;
}
function viewFarm() {
  const t = now(), seeds = Object.keys(S.inv).filter(k => ITEMS[k].grows);
  let h = h2('farm', '農場', R('farm') ? '<span class="sub">自動農場：稼働中</span>' : '');
  h += `<div class="sub" style="margin:0 2px 8px">種を植えると時間で作物が実ります。作物はユニットの<b>燃料</b>で、与えるとエネルギーが回復します（常駐中の「給油」）。種は探査で見つかる「種集め」の場所で集めます。</div>`;
  const ready = farmReady();
  if (ready) h += `<button class="btn pri wide" style="margin:0 0 8px" data-act="harvestAll">${ui('farm', 16)} 実った${ready}区画を収穫する</button>`;
  h += `<div class="plots">${S.farm.plots.map((p, i) => {
    if (!p.seed) return `<button class="plot empty" data-act="plantPick" data-i="${i}">${ui('farm', 28)}<span class="sub">${seeds.length ? 'タップで植える' : `種がありません<br>探査${SITES.p0seed.need}%で「種集め」が見つかります`}</span></button>`;
    const crop = ITEMS[p.seed].grows, done = p.end <= t;
    return `<button class="plot ${done ? 'ready' : ''}" data-act="${done ? 'harvest' : 'plotInfo'}" data-i="${i}">${ii(done ? crop : p.seed, done ? 40 : 28)}<b class="small">${ITEMS[crop].name}</b>
      ${done ? '<span class="good small">収穫できます</span>' : `<span class="num small" data-left="${p.end}"></span>${bar(p.start, p.end)}`}</button>`;
  }).join('')}</div>`;
  if (S.farm.plots.length < FARM_MAX) { const c = farmCost(S.farm.plots.length);
    h += `<div class="card" style="margin-top:8px"><div class="row"><div class="grow">区画を増やす <span class="tag">${S.farm.plots.length}/${FARM_MAX}</span></div></div>
      <div class="row"><div class="grow small">${costHtml(c)}</div><button class="btn pri" data-act="plot" ${canPay(c) ? '' : 'disabled'}>増やす</button></div></div>`; }
  h += h2('fuel', '燃料（作物）') + `<div class="card">${PLANETS.slice(0, S.open).map(P => { const k = P.res[6], s2 = P.res[5];
    return `<div class="row small" style="margin-bottom:4px">${ii(k, 20)}<div class="grow">${S.seen[k] ? ITEMS[k].name : '？？？'} <span class="sub">エネルギー+${ITEMS[k].en}・${GROW_MIN[ITEMS[k].planet]}分で実る</span></div><b class="num">${fmt(inv(k))}</b><span class="sub">種${fmt(inv(s2))}</span></div>`; }).join('')}</div>`;
  return h;
}
const clsText = cls => ({assault: '群体に強い／装甲に弱い', sniper: '飛行に強い／群体に弱い', heavy: '装甲に強い／飛行に弱い', engineer: '部隊の戦闘力+15%'}[cls]);
function viewFactory() {
  let h = `<div class="seg subtabs"><button class="btn ${sub === 'build' ? 'on' : ''}" data-act="sub" data-id="build">${ui('factory', 16)} 製造</button><button class="btn ${sub === 'tune' ? 'on' : ''}" data-act="sub" data-id="tune">${ui('up', 16)} 強化</button></div>`;
  if (sub === 'build') {
    for (const [k, m] of Object.entries(MODELS)) {
      const locked = m.tier >= S.open, c = buildCost(k, S.units.length);
      const probe = {model: k, lv: 1, rank: 0, trait: ''};
      h += `<div class="card ${locked ? 'dim' : ''}"><div class="row">${unitImg(k, 80)}<div class="grow"><b>${m.name}</b> <span class="tag">${m.role}</span>${m.cls ? ` <span class="tag">${clsText(m.cls)}</span>` : ''}<div class="sub">${m.d}</div>${statBars(probe)}</div></div>
        ${locked ? `<div class="sub">${ui('lock', 14)} ${PLANETS[m.tier].name}に到達すると製造できます</div>` :
        `<div class="row"><div class="grow small">${costHtml(c)}</div><button class="btn pri" data-act="build" data-id="${k}" ${canPay(c) ? '' : 'disabled'}>製造</button></div>`}</div>`;
    }
    return h + `<div class="sub center">製造したユニットには、ランダムで「個性」が1つ付きます。</div>`;
  }
  h += `<div class="card small hint">${h2('up', 'ユニットを強くする方法')}
    <div>・<b>レベル</b>：任務や常駐で経験を積むと上がる（全能力+10%/Lv）</div>
    <div>・<b>改修</b>：素材を使って全能力+40%。個性も付け直される</div>
    <div>・<b>バッテリー増設</b>：連続で働ける時間が+30分</div>
    <div>・基地の<b>充電ドック</b>（施設・研究タブ）で、充電が速くなる</div></div>`;
  for (const u of S.units) {
    const c = u.rank < RANK_MAX ? rankCost(u.rank) : null, b = u.bat < BAT_MAX ? batteryCost(u.bat) : null;
    h += `<div class="card"><div class="row">${unitImg(u.model, 68)}<div class="grow"><b>${u.name}</b> <span class="tag">Lv${u.lv}</span><span class="tag">改${u.rank}</span>${traitTag(u)}
      <div class="sub">${TRAITS[u.trait].d} <button class="btn sm gembtn" data-act="gemTrait" data-id="${u.id}">${ii('sg', 12)}${GEM.trait} 個性を選ぶ</button></div>
      <div class="bar"><i style="width:${u.lv >= LV_MAX ? 100 : u.xp / needXp(u.lv) * 100}%;background:var(--acc)"></i></div>${statBars(u)}</div></div>
      <div class="tune">${ui('up', 14)} 改修 ${c ? `<span class="sub">改${u.rank}→${u.rank + 1}</span>` : '<span class="good">最大</span>'}</div>
      ${c ? `<div class="row"><div class="grow small">${costHtml(c)}</div><button class="btn pri" data-act="rank" data-id="${u.id}" ${canPay(c) ? '' : 'disabled'}>改修</button></div>` : ''}
      <div class="tune">${ui('bolt', 14)} バッテリー <span class="sub">連続稼働 ${minsText(enCap(u))}${b ? `→${minsText(enCapOf(u.bat + 1))}` : '（最大）'}</span></div>
      ${b ? `<div class="row"><div class="grow small">${costHtml(b)}</div><button class="btn pri" data-act="battery" data-id="${u.id}" ${canPay(b) ? '' : 'disabled'}>増設</button></div>` : ''}</div>`;
  }
  return h;
}
function viewLab() {
  const l = S.tower, c = l < TOWER_MAX ? towerCost(l) : null, d = S.dock, dc = d < DOCK_MAX ? dockCost(d) : null;
  let h = h2('slot', '基地の施設');
  h += `<div class="card"><div class="row">${ui('slot', 32)}<div class="grow">管制塔 <span class="tag">Lv${l}</span><div class="sub">同時に動かせるユニット数：<b class="num">${slotsMax()}</b>${c ? ` → <b class="num good">${slotsMax() + 1}</b>` : ''}</div></div></div>
    ${c ? `<div class="row"><div class="grow small">${costHtml(c)}</div><button class="btn pri" data-act="tower" ${canPay(c) ? '' : 'disabled'}>増設</button></div>` : '<div class="sub good">最大です</div>'}</div>`;
  h += `<div class="card"><div class="row">${ui('bolt', 32)}<div class="grow">充電ドック <span class="tag">Lv${d}</span><div class="sub">待機中の充電：1分に<b class="num">${chargeRate(d)}</b>${dc ? ` → <b class="num good">${chargeRate(d + 1)}</b>` : ''}</div></div></div>
    ${dc ? `<div class="row"><div class="grow small">${costHtml(dc)}</div><button class="btn pri" data-act="dock" ${canPay(dc) ? '' : 'disabled'}>増設</button></div>` : '<div class="sub good">最大です</div>'}</div>`;
  const gs = GEM_SLOT_COST[S.gemSlots];
  h += `<div class="card"><div class="row">${ii('sg', 32)}<div class="grow">特別管制枠 <span class="tag">${S.gemSlots}/${GEM_SLOT_COST.length}</span><div class="sub">星晶でしか増やせない管制枠（管制塔とは別に+1ずつ）</div></div></div>
    ${gs !== undefined ? `<div class="row"><div class="grow small"><span class="${S.gem >= gs ? 'good' : 'bad'}">${ii('sg', 16)}${S.gem}/${gs}</span></div><button class="btn pri" data-act="gemSlot" ${S.gem >= gs ? '' : 'disabled'}>増設</button></div>` : '<div class="sub good">最大です</div>'}</div>`;
  h += h2('lab', '研究', `${ii('data', 16)}<span class="num">${fmt(inv('data'))}</span>`);
  h += `<div class="sub" style="margin:0 2px 6px">解析データは「探査」「遺跡調査」で手に入ります。</div>`;
  for (const r of RESEARCH) {
    const lv = R(r.id), done = lv >= r.max, rc = done ? null : r.cost[lv];
    h += `<div class="card"><div class="row"><div class="grow"><b>${r.n}</b> <span class="tag">${lv}/${r.max}</span>
      ${r.d.slice(0, lv).map(x => `<div class="sub good">${ui('check', 12)} ${x}</div>`).join('')}${done ? '' : `<div class="sub">${lv ? '次：' : ''}${r.d[lv]}</div>`}</div></div>
      ${done ? '' : `<div class="row"><div class="grow small">${costHtml(rc)}</div><button class="btn pri" data-act="research" data-id="${r.id}" ${canPay(rc) ? '' : 'disabled'}>研究</button></div>`}</div>`;
  }
  return h;
}
function viewSet() {
  const C = Sound.cfg;
  let h = h2('star', '遊び方') + helpList() + h2('gear', 'サウンド') + `<div class="seg"><button class="btn ${C.bgm ? 'on' : ''}" data-act="snd" data-k="bgm">BGM ${C.bgm ? 'ON' : 'OFF'}</button><button class="btn ${C.sfx ? 'on' : ''}" data-act="snd" data-k="sfx">効果音 ${C.sfx ? 'ON' : 'OFF'}</button></div>
  <div class="row" style="margin-top:6px"><span class="small">音量</span><input id="vol" class="grow" type="range" min="0" max="1" step="0.05" value="${C.vol}"></div>`;
  if (R('trade')) h += h2('trade', '自動交易') + `<div class="seg"><button class="btn ${S.tradeOn ? 'on' : ''}" data-act="trade">自動交易 ${S.tradeOn ? 'ON' : 'OFF'}</button></div>`;
  h += h2('trade', '売るときに残す数（各資源）') + `<div class="sub" style="margin-bottom:5px">製造・強化・施設に要る分は、これとは別に残します。</div><div class="seg">${KEEPS.map(n => `<button class="btn ${S.keep === n ? 'on' : ''}" data-act="keep" data-n="${n}">${n}個</button>`).join('')}</div>`;
  h += h2('clock', '放置の上限') + `<div class="card small">アプリを閉じていても最大 ${capMs() / 3600e3} 時間分まで進みます。</div>
  ${h2('dex', 'セーブデータ（この端末のブラウザ内に保存）')}
  <div class="seg"><button class="btn" data-act="export">書き出し（コピー）</button><button class="btn" data-act="import">読み込み</button><button class="btn danger" data-act="reset">最初から</button></div>
  <textarea id="io" placeholder="書き出し／読み込み用"></textarea>
  <div class="sub" style="margin-top:8px">機種変更やバックアップは「書き出し」の文字列を保存し、新しい端末で貼り付けて「読み込み」。<br>iPhoneはホーム画面に追加して遊ぶと、データが消えにくくなります。</div>`;
  return h;
}
function renderHeader() {
  $('#cr').innerHTML = `<button class="gemtap" data-act="help" data-k="gem" aria-label="星晶とは">${ii('sg', 16)}<span class="num gemc">${S.gem}</span></button>　${ii('data', 16)}<span class="num">${fmt(inv('data'))}</span>　${crs(S.cr)}`;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  const n = S.units.filter(u => u.done).length + (S.board?.quests || []).filter(questReady).length, b = $('#badge'); b.hidden = !n; b.textContent = n;
  const f = farmReady(), fb = $('#fbadge'); if (fb) { fb.hidden = !f; fb.textContent = f; }
}
const VIEWS = {base: viewBase, map: viewMap, farm: viewFarm, factory: viewFactory, lab: viewLab, set: viewSet};
function render() {
  renderHeader();
  const y = window.scrollY; $('#view').innerHTML = VIEWS[tab](); window.scrollTo(0, y);
  Starmap.mount();
  updateBars();
}
// 時間経過による再描画。指が触れている間・スクロール直後・前回から2秒以内は見送って、次の機会にまとめて描く
let pointerDown = false, pendingRender = false, lastRender = 0, lastScroll = 0;
function requestRender() {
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
  document.querySelectorAll('[data-status]').forEach(el => { const u = unitById(+el.dataset.status); if (u?.job && !u.job.station) el.textContent = jobStatus(u, t); });
  document.querySelectorAll('.en[data-en]').forEach(el => { const u = unitById(+el.dataset.en); if (u) el.firstChild.style.width = enNow(u, t) / enCap(u) * 100 + '%'; });
  document.querySelectorAll('[data-entext]').forEach(el => { const u = unitById(+el.dataset.entext); if (u) el.textContent = enText(u); });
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
    return `<div class="loot ${it.rare ? 'rarebox' : ''}" style="animation-delay:${Math.min(d, 2.5).toFixed(2)}s">${ii(k, 22)} ${it.name} <b class="num">×${fmt(n)}</b></div>`;
  }).join('');
}
const foundHtml = ids => ids.map(id => `${typeTag(SITES[id])} ${SITES[id].name}`).join('、');
const ENDING = `<div>${ui('star', 20)} 全星域の開拓を達成！<div class="sub">古代守護機は沈黙し、オルディアの遺跡に灯がともった。<br>ここから先は、のんびり艦隊を育てましょう。</div></div>`;
// 同じ任務へもう一度出せるか
function againOk(u) {
  const L = u?.last; if (!L || !SITES[L.site] || !siteOpen(SITES[L.site])) return false;
  const us = L.party.map(unitById);
  return us.every(m => m && !m.job && !m.done) && us.length <= slotsMax() - slotsUsed() && us.every(m => readyFor(m, SITES[L.site], now()) && enNow(m) >= (SITES[L.site].station ? 1 : missionCost(us, SITES[L.site])));
}
function showResultModal(r, rep) {
  const site = SITES[r.site], n = Object.keys(r.items).length, end = .5 + n * .2 + (r.rare ? .6 : 0), lead = unitById(r.ids[0]);
  if ((r.bossFirst || r.unlock !== undefined) && navigator.vibrate) navigator.vibrate([60, 40, 120]);
  Sound.sfx(r.ok ? 'ok' : 'fail'); if (r.rare || r.great || r.bossFirst) setTimeout(() => Sound.sfx('rare'), 700);
  openModal(`<div class="reveal"><div class="qc ${r.ok ? (r.great ? 'great' : '') : 'ng'}">${r.ok ? (r.great ? '大成功！' : '任務成功') : '任務失敗'}</div>
    <div class="stage" ${BG_PLANETS.includes(site.planet) ? `style="background-image:url(assets/bg/p${site.planet}.jpg)"` : ''}><div class="imgs big">${site.enemy ? `<span class="vs">${enemyImg(site.enemy, 90, r.ok ? 'down' : '')}</span>` : ''}${r.models.map(m => unitImg(m, 110, 'bob')).join('')}</div></div>
    <h3>${r.names}</h3><div class="sub">${PLANETS[site.planet].name}／${site.name}　「${r.note}」</div>
    ${r.cr ? `<div class="big2">${ii('cr', 26)} +<span class="num" data-count="${r.cr}">0</span></div>` : ''}
    ${lootHtml(r.items, .3)}
    ${r.event ? delayed(`${ui('star', 16)} ${r.event}`, end - .3, 'event') : ''}
    ${r.prog ? delayed(`${ui('map', 18)} ${PLANETS[site.planet].name}の探査 +${Math.round(r.prog)}%（${Math.floor(S.planets[site.planet].prog)}%）`, end - .2, 'good') : ''}
    ${r.found ? delayed(`${ui('map', 18)} 新しい場所を発見：${foundHtml(r.found)}`, end, 'gold') : ''}
    ${r.rare ? delayed(`${ui('star', 20)} 希少資源を発見！`, end, 'rarebox') : ''}
    ${r.bossFirst ? delayed(`${ui('sword', 20)} 守護個体を撃破！`, end + .2, 'gold') : ''}
    ${rep?.gems ? delayed(`${ii('sg', 20)} 星晶 +${rep.gems}<div class="sub">${rep.gemWhy.slice(0, 4).join('／')}</div>`, end + .3, 'gemline') : ''}
    ${rep?.lv.length ? delayed(`${ui('up', 16)} ${rep.lv.join('、')}`, end + .3, 'good') : ''}
    ${r.unlock !== undefined ? delayed(`${planetImg(r.unlock, 36)} 新しい星への航路が開いた：${PLANETS[r.unlock].name}`, end + .5, 'gold') : ''}
    ${r.ending ? delayed(ENDING, end + .7, 'gold') : ''}
    <div class="row" style="margin-top:12px">${againOk(lead) ? `<button class="btn grow" data-act="again" data-id="${lead.id}">${ui('again', 16)} 同じ任務でもう一度</button>` : ''}<button class="btn pri grow" data-act="close">OK</button></div></div>`);
}
let lastLeaders = [];
function showReportModal(rep, title, note = '') {
  if (rep.n) Sound.sfx(rep.rares || rep.greats || rep.unlocks.length ? 'rare' : 'ok');
  let d = .5 + Math.min(10, Object.keys(rep.items).length) * .15;
  const next = () => (d += .3);
  lastLeaders = rep.leaders.filter(id => againOk(unitById(id)));
  openModal(`<div class="reveal"><h3>${title}</h3>
    ${rep.n ? `<div>${ui('map', 16)} 任務 ${rep.n}回（成功 ${rep.ok}）</div>` : ''}
    ${rep.cr + rep.sold ? `<div class="big2">${ii('cr', 26)} +<span class="num" data-count="${rep.cr + rep.sold}">0</span></div>` : ''}
    ${rep.sold ? delayed(`${ui('trade', 16)} 自動交易の売り上げ ${fmt(rep.sold)}`, .3) : ''}
    ${lootHtml(rep.items, .3)}
    ${rep.harvests ? delayed(`${ui('farm', 16)} 自動農場で${rep.harvests}回収穫`, next(), 'good') : ''}
    ${rep.fed ? delayed(`${ui('fuel', 16)} 作物を${rep.fed}個、燃料に使った`, next()) : ''}
    ${rep.found.length ? delayed(`${ui('map', 16)} 新しい場所：${foundHtml(rep.found)}`, next(), 'gold') : ''}
    ${rep.quests ? delayed(`${ui('contract', 16)} 契約達成 ×${rep.quests}`, next(), 'gold') : ''}
    ${rep.gems ? delayed(`${ii('sg', 20)} 星晶 +${rep.gems}<div class="sub">${rep.gemWhy.slice(0, 4).join('／')}</div>`, next(), 'gemline') : ''}
    ${rep.lv.length ? delayed(`${ui('up', 16)} ${rep.lv.slice(0, 6).join('、')}${rep.lv.length > 6 ? ' ほか' : ''}`, next(), 'good') : ''}
    ${rep.greats ? delayed(`大成功 ×${rep.greats}`, next(), 'gold') : ''}
    ${rep.rares ? delayed(`${ui('star', 16)} 希少資源 ×${rep.rares}！`, next(), 'rarebox') : ''}
    ${rep.bosses.length ? delayed(`${ui('sword', 16)} 守護個体を撃破：${rep.bosses.map(i => ENEMIES['b' + i].name).join('、')}`, next(), 'gold') : ''}
    ${rep.unlocks.length ? delayed(`${ui('planet', 16)} 新しい星：${rep.unlocks.map(i => PLANETS[i].name).join('、')}`, next(), 'gold') : ''}
    ${rep.ending ? delayed(ENDING, next(), 'gold') : ''}
    ${rep.events.length ? `<div class="events">${h2('star', '留守中の出来事')}${rep.events.slice(0, 6).map(e => `<div>${e}</div>`).join('')}${rep.events.length > 6 ? `<div class="sub">ほか${rep.events.length - 6}件（星図タブの記録で見られます）</div>` : ''}</div>` : ''}
    ${rep.tired.length ? `<div class="sub" style="margin-top:6px">${ui('bolt', 12)} エネルギー切れで戻ったユニットは、基地で充電中です。</div>` : ''}
    ${note ? `<div class="sub" style="margin-top:8px">${note}</div>` : ''}
    <div class="row" style="margin-top:12px">${lastLeaders.length ? `<button class="btn grow" data-act="againAll">${ui('again', 16)} 全員、同じ任務へ</button>` : ''}<button class="btn pri grow" data-act="close">受け取る</button></div></div>`);
}
// 起動中に届いた結果: 大きな出来事（守護個体の初撃破・新しい星）だけ演出つき。他はトースト
function announceLive(rep) {
  if (rep.sold) { toast(`${ui('trade', 16)} 自動交易 +${fmt(rep.sold)}`); Sound.sfx('coin'); }
  if (rep.quests) { toast(`${ui('contract', 16)} AIが契約を納品しました`, true); Sound.sfx('quest'); }
  const special = rep.live.filter(r => r.bossFirst || r.unlock !== undefined || r.ending);
  const shown = special.length && !modalOpen() ? special[special.length - 1] : null;
  if (shown) showResultModal(shown);
  for (const i of rep.unlocks) if (shown?.unlock !== i) toast(`${ui('planet', 16)} 新しい星への航路：${PLANETS[i].name}`, true);
  for (const id of rep.found) toast(`${ui('map', 16)} 新しい場所を発見：${SITES[id].name}`, true);
  const normal = rep.live.filter(r => r !== shown);
  if (normal.length && normal.length <= 2) normal.forEach(r => toast(`${unitImg(r.models[0], 20)} ${SITES[r.site].name} ${r.ok ? (r.great ? '大成功' : '成功') : '失敗'}${Object.keys(r.items).length ? ' ' + Object.entries(r.items).map(([k, n]) => ii(k, 14) + n).join(' ') : ''}`, r.rare || r.great));
  else if (normal.length) toast(`${ui('check', 14)} ${normal.length}件の任務が帰還${normal.some(r => r.rare) ? '（希少資源あり！）' : ''}`, normal.some(r => r.rare));
  if (rep.stationRare) toast(`${ui('star', 16)} 常駐先で希少石を見つけた！`, true);
  if (normal.some(r => r.rare) || rep.stationRare) Sound.sfx('rare');
  for (const e of rep.events.slice(0, 2)) toast(`${ui('star', 14)} ${e}`);
  for (const n of rep.tired.slice(0, 2)) toast(`${ui('bolt', 14)} ${n}がエネルギー切れで帰還、充電中`);
  if (rep.harvests) toast(`${ui('farm', 14)} 自動農場で${rep.harvests}回収穫しました`);
  for (const w of (rep.gemWhy || []).slice(0, 3)) toast(`${ii('sg', 16)} ${w}`, true);
  for (const l of rep.lv) toast(`${ui('up', 14)} レベルアップ ${l}`, true);
  if (rep.lv.length) Sound.sfx('level');
}

// ================= 出撃 =================
// draft.members: 出撃するユニット（先頭がリーダー）、draft.site: 場所、draft.planet: 一覧で見ている星
let draft = {members: [], site: null, planet: 0};
function siteRow(site, us) {
  const u = us[0], out = Object.keys(site.out).map(k => ii(k, 16)).join('') + (site.cr ? ii('cr', 16) : '');
  let right = '';
  if (u) right = site.station ? `<span class="pct small num ${pctClass(chanceOf(us, site) * 100)}">${every(stationEvery(u, site))}<br><span class="sub">に1個</span></span>` : `<span class="pct ${pctClass(chanceOf(us, site) * 100)} num">${Math.round(chanceOf(us, site) * 100)}%</span>`;
  return `<button class="card row site" data-act="pickSite" data-id="${site.id}">${siteIcon(site, 44)}<div class="grow"><div>${typeTag(site)} <b>${site.name}</b></div>
    <div class="sub">必要${isFight(site) ? '戦闘力' : STATS[site.stat]} <span class="num">${site.req}</span>${site.enemy ? `（${ENEMY_TYPES[ENEMIES[site.enemy].type]}）` : ''}／${site.station ? '時間で1個ずつ' : mmss(u ? durOf(us, site) : site.dur * 1000)}　${out}</div></div>${right}</button>`;
}
// 星の場所一覧。まだ見つかっていない場所は「？？？」
function siteList(i, us) {
  return Object.values(SITES).filter(s => s.planet === i).map(s => siteOpen(s) ? siteRow(s, us) : `<div class="card row dim">${ui('lock', 24)}<div class="grow">？？？<div class="sub">探査${s.need}%で見つかる</div></div></div>`).join('');
}
function dispatchModal() {
  draft.members = draft.members.filter(id => { const u = unitById(id); return u && !u.job && !u.done; });
  const site = draft.site && SITES[draft.site];
  if (!site) {   // 場所を選ぶ（ユニットから開いた時）
    const us = draft.members.map(unitById), u = us[0];
    const tabs = PLANETS.slice(0, S.open).map((P, i) => `<button class="btn sm ${draft.planet === i ? 'on' : ''}" data-act="dPlanet" data-i="${i}">${planetImg(i, 16)} ${P.name}</button>`).join('');
    const again = u && againOk(u) ? `<button class="card row hl" data-act="again" data-id="${u.id}">${ui('again', 24)}<div class="grow"><b>前回と同じ内容で出撃</b><div class="sub">${SITES[u.last.site].name}${u.last.party.length > 1 ? `（${u.last.party.map(id => unitById(id).name).join('・')}）` : ''}</div></div></button>` : '';
    openModal(`<h3>${us.length ? us.map(x => x.name).join('・') + 'の仕事' : '場所を選ぶ'}</h3>
      ${u ? `<div class="row">${unitImg(u.model, 56)}<div class="grow small">${traitTag(u)} ${TRAITS[u.trait].d}<div class="row" style="gap:5px">${ui('bolt', 12)}${enBar(u)}<span class="sub">${enText(u)}</span></div></div></div>` : ''}
      ${again}<div class="seg" style="margin:6px 0">${tabs}</div>${siteList(draft.planet, us.slice(0, 1))}
      <button class="btn wide" data-act="close">やめる</button>`);
    return;
  }
  const fight = isFight(site), us = draft.members.map(unitById), free = slotsMax() - slotsUsed(), t = now();
  const val = u => fight ? stat(u, 'combat') * matchOf(u, site) : stat(u, site.stat);
  const idle = idleUnits().sort((a, b) => val(b) - val(a));
  const c = us.length ? Math.round(chanceOf(us, site) * 100) : 0, cost = us.length && !site.station ? missionCost(us, site) : 0;
  const lowEn = us.filter(u => site.station ? enNow(u, t) < 1 : enNow(u, t) < cost);
  const unitBtn = u => { const on = draft.members.includes(u.id), m = fight ? matchOf(u, site) : 1;
    return `<button class="ucard sm ${on ? 'on' : ''}" data-act="pick" data-id="${u.id}">${unitImg(u.model, 48)}<b>${u.name}</b><span class="sub">${fight ? '戦闘' : STATS[site.stat]} <span class="num">${Math.round(val(u))}</span>${m > 1 ? ' <span class="good">有利</span>' : m < 1 ? ' <span class="bad">不利</span>' : ''}</span>${enBar(u)}</button>`; };
  let info;
  if (!us.length) info = '<span class="sub">ユニットを選んでください</span>';
  else if (site.station) { const u = us[0], iv = stationEvery(u, site);
    info = `<div>${ii(Object.keys(site.out)[0], 16)} <b class="num">${every(iv)}</b>に1個集める</div><div class="sub">エネルギーが続くあいだ（いま<b>${minsText(enNow(u, t) / drainOf(u))}</b>）働き、切れたら戻って充電します</div>`; }
  else { const expect = Object.entries(site.out).map(([k, q]) => `${ii(k, 16)}約${k === 'data' ? q : Math.max(1, Math.round(q * yieldMult(us, site)))}`).join(' ') + (site.cr ? ` ${ii('cr', 16)}約${site.cr}` : '');
    info = `成功率 <b class="pct ${pctClass(c)} num">${c}%</b>　所要 <span class="num">${mmss(durOf(us, site))}</span>　${ui('bolt', 14)}エネルギー −<span class="num">${cost}</span><div class="sub">${fight ? `部隊の戦闘力 <span class="num">${Math.round(powerOf(us, site))}</span>　` : ''}見込み ${expect}</div>`; }
  openModal(`<div class="reveal">${siteIcon(site, 72)}<h3>${typeTag(site)} ${site.name}</h3><div class="sub">${PLANETS[site.planet].name}／必要${fight ? '戦闘力' : STATS[site.stat]} <span class="num">${site.req}</span>${site.enemy ? `／敵の種類：${ENEMY_TYPES[ENEMIES[site.enemy].type]}` : ''}</div></div>
    <div class="sub" style="margin:8px 0 4px">${fight ? `部隊を編成（最大${SQUAD_MAX}体。兵科の相性で戦闘力が変わる）` : site.station ? '常駐させるユニットを1体選ぶ（能力が高いほど速く集まる）' : '出撃するユニットを1体選ぶ（能力が必要値以上なら成功率・収穫量アップ）'}</div>
    <div class="grid">${idle.map(unitBtn).join('') || '<span class="sub">待機中のユニットがいません</span>'}</div>
    <div class="card" style="margin-top:8px">${info}
    ${us.length > free ? `<div class="bad small">${ui('warn', 14)} 管制枠が足りません（空き ${free}）</div>` : ''}
    ${lowEn.length ? `<div class="bad small">${ui('bolt', 14)} エネルギー不足：${lowEn.map(u => u.name).join('・')}（基地で充電中）</div>${lowEn.map(u => `${Object.keys(S.inv).some(k => ITEMS[k].en) ? `<button class="btn sm" data-act="feed" data-id="${u.id}">${ui('fuel', 12)} ${u.name}に給油</button> ` : ''}<button class="btn sm gembtn" data-act="gemCharge" data-id="${u.id}">${ii('sg', 12)}${GEM.charge} ${u.name}を満タンに</button>`).join(' ')}` : ''}</div>
    <div class="row"><button class="btn grow" data-act="${draft.fromUnit ? 'backSites' : 'close'}">${draft.fromUnit ? '場所を選び直す' : 'やめる'}</button><button class="btn pri grow" data-act="go" ${us.length && us.length <= free && !lowEn.length ? '' : 'disabled'}>${site.station ? '常駐させる' : '出撃'}</button></div>`);
}
function planetModal(i) {
  const P = PLANETS[i], p = S.planets[i];
  openModal(`<div class="reveal">${planetImg(i, 96)}<h3>${P.name}</h3><div class="sub">${P.d}</div>
    <div class="sub">探査 <span class="num">${Math.floor(p.prog)}%</span>　守護個体 ${p.boss ? '<span class="good">撃破済み</span>' : p.prog >= 100 ? '<span class="bad">出現中</span>' : '未発見'}</div><div class="bar"><i style="width:${p.prog}%"></i></div></div>
    ${siteList(i, [])}
    <button class="btn wide" data-act="close">とじる</button>`);
}
function seedModal(i) {
  const seeds = Object.keys(S.inv).filter(k => ITEMS[k].grows);
  openModal(`<h3>${ui('farm', 18)} 何を植える？</h3>${seeds.length ? seeds.map(k => { const c = ITEMS[ITEMS[k].grows];
    return `<button class="card row" data-act="plant" data-i="${i}" data-id="${k}">${ii(k, 28)}<div class="grow"><b>${ITEMS[k].name}</b> <span class="sub">×${inv(k)}</span><div class="sub">${GROW_MIN[ITEMS[k].planet]}分で${c.name}が3〜5個（燃料：エネルギー+${c.en}）</div></div></button>`; }).join('')
    : '<div class="card sub">種がありません。探査を50%まで進めると「種集め」の場所が見つかります。</div>'}
    ${seeds.length > 0 && S.farm.plots.filter(p => !p.seed).length > 1 ? `<button class="btn wide" data-act="plantAll" data-id="${seeds[0]}">空いている区画すべてに${ITEMS[seeds[0]].name}を植える</button>` : ''}
    <button class="btn wide" data-act="close">やめる</button>`);
}
function feedModal(u) {
  const crops = Object.keys(S.inv).filter(k => ITEMS[k].en);
  openModal(`<h3>${ui('fuel', 18)} ${u.name}に給油</h3><div class="row" style="gap:5px">${ui('bolt', 14)}${enBar(u)}<span class="sub">${enText(u)}</span></div>
    ${crops.map(k => `<button class="card row" data-act="feedOne" data-id="${u.id}" data-k="${k}">${ii(k, 28)}<div class="grow"><b>${ITEMS[k].name}</b> <span class="sub">×${inv(k)}</span><div class="sub">エネルギー+${ITEMS[k].en}</div></div></button>`).join('') || '<div class="card sub">作物がありません（農場で育てます）</div>'}
    <button class="btn wide" data-act="close">とじる</button>`);
}

// ================= 操作 =================
function spendGem(n, what) {
  if (S.gem < n) { toast(`${ii('sg', 16)} 星晶が足りません（${n}個必要・所持${S.gem}）`); return false; }
  if (!confirm(`星晶を${n}個使って「${what}」しますか？（所持${S.gem}個）`)) return false;
  S.gem -= n; Sound.sfx('rare'); return true;
}
function traitModal(u) {
  openModal(`<h3>${ii('sg', 18)} ${u.name}の個性を選ぶ</h3><div class="sub">星晶${GEM.trait}個で、好きな個性に付け直せます（所持${S.gem}個）</div>
    ${Object.entries(TRAITS).map(([k, t]) => `<button class="card row ${u.trait === k ? 'hl' : ''}" data-act="setTrait" data-id="${u.id}" data-k="${k}"><div class="grow"><b>${t.n}</b>${u.trait === k ? ' <span class="tag">いま</span>' : ''}<div class="sub">${t.d}</div></div></button>`).join('')}
    <button class="btn wide" data-act="close">やめる</button>`);
}
function claim(id) {
  const u = unitById(id); if (!u?.done) return;
  const r = u.done, rep = newReport(); u.done = null; applyRes(r, rep); save(); render(); showResultModal(r, rep);
}
function sendAgain(u) {
  if (!againOk(u)) { toast('いまは同じ内容で出せません（エネルギー・管制枠・出撃中のユニットを確認）'); return false; }
  const L = u.last, site = SITES[L.site];
  startJob(L.party, site.id, now(), R('loop') > 0 && !site.station && site.type !== 'boss');
  return true;
}
const actions = {
  close: closeModal,
  sub(el) { sub = el.dataset.id; },
  claim(el) { claim(+el.dataset.id); return false; },
  claimAll() {
    const rep = newReport(); for (const u of S.units) if (u.done) { const r = u.done; u.done = null; applyRes(r, rep); }
    save(); render(); if (rep.n) showReportModal(rep, '帰還報告'); return false;
  },
  again(el) { const u = unitById(+el.dataset.id); if (sendAgain(u)) { closeModal(); toast(`${ui('again', 16)} ${u.name}が同じ任務へ`); Sound.sfx('pop'); } },
  againAll() { let n = 0; for (const id of lastLeaders) if (sendAgain(unitById(id))) n++; closeModal(); if (n) { toast(`${ui('again', 16)} ${n}部隊が同じ任務へ`); Sound.sfx('pop'); } },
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
    const site = SITES[draft.site], us = draft.members.map(unitById), t = now();
    if (!site || !siteOpen(site) || !us.length || us.some(u => !u || u.job || u.done) || us.length > slotsMax() - slotsUsed()) return false;
    if (us.some(u => site.station ? enNow(u, t) < 1 : enNow(u, t) < missionCost(us, site))) return false;
    startJob(draft.members, site.id, t, R('loop') > 0 && site.type !== 'boss');
    closeModal(); toast(`${ui('map', 16)} ${us.map(u => u.name).join('・')}が${site.station ? '常駐' : '出撃'}：${site.name}`); Sound.sfx('pop');
    draft = {members: [], site: null, planet: 0};
  },
  planet(el) { const i = +el.dataset.i; if (i < S.open) { draft = {members: [], site: null, planet: i}; planetModal(i); } return false; },
  loop(el) { const u = unitById(+el.dataset.id); if (u?.job && !u.job.station && SITES[u.job.site].type !== 'boss') u.job.loop = !u.job.loop; },
  // 呼び戻す: 常駐はそこまで集めた分を受け取って帰還。任務は取りやめ（成果なし）。AI管制の対象外になる
  recall(el) {
    const u = unitById(+el.dataset.id), t = now(); if (!u?.job || u.job.leader !== undefined) return;
    if (u.job.station) { const rep = newReport(); stationCollect(u, t, rep); if (u.job) backHome(u, t); u.hold = true; announceLive(rep); toast(`${u.name}を呼び戻しました`); return; }
    if (!confirm('任務を取りやめて呼び戻しますか？（この任務の成果はなし。残りの時間ぶんのエネルギーは戻ります）')) return;
    const us = squadOf(u), left = Math.max(0, (u.job.end - t) / (u.job.end - u.job.start));
    for (const m of us) { const back = m.job?.cost ? m.job.cost * left : 0; backHome(m, t); m.en = Math.min(enCap(m), enNow(m, t) + back); m.enAt = t; m.hold = true; }
    toast(`${us.map(m => m.name).join('・')}を呼び戻しました${aiOn() ? '（AIの対象外）' : ''}`);
  },
  feed(el) { const u = unitById(+el.dataset.id); if (u) feedModal(u); return false; },
  feedOne(el) {
    const u = unitById(+el.dataset.id), k = el.dataset.k; if (!u || !inv(k) || !ITEMS[k]?.en) return false;
    if (u.job?.station) stationCollect(u, now(), newReport()); else syncEn(u, now());
    if (enNow(u) >= enCap(u)) { toast('エネルギーは満タンです'); return false; }
    addInv(k, -1); u.en = Math.min(enCap(u), u.en + ITEMS[k].en); Sound.sfx('coin'); feedModal(u); render(); return false;
  },
  // ---- 星晶でしかできないこと ----
  gemFinish(el) {
    const u = unitById(+el.dataset.id); if (!u?.job || u.job.station || u.job.leader !== undefined) return;
    if (!spendGem(GEM.finish, `${SITES[u.job.site].name}をすぐ完了`)) return;
    const t = now(), d = u.job.end - t; for (const m of squadOf(u)) { m.job.end = t; m.job.start = Math.min(m.job.start, t - 1); }
    if (d > 0) toast(`${ii('sg', 16)} 任務を完了させました`, true);
  },
  gemGrow(el) {
    const p = S.farm.plots[+el.dataset.i]; if (!p?.seed || p.end <= now()) return;
    if (!spendGem(GEM.grow, 'この区画の作物をすぐ実らせる')) return;
    p.end = now(); p.start = Math.min(p.start, p.end - 1); closeModal();
  },
  gemCharge(el) {
    const u = unitById(+el.dataset.id); if (!u) return;
    if (u.job?.station) stationCollect(u, now(), newReport()); else syncEn(u, now());
    if (enNow(u) >= enCap(u)) { toast('エネルギーは満タンです'); return false; }
    if (!spendGem(GEM.charge, `${u.name}のエネルギーを満タンにする`)) return false;
    u.en = enCap(u); if (draft.site && modalOpen()) dispatchModal(); else closeModal();
  },
  gemTrait(el) { const u = unitById(+el.dataset.id); if (u) traitModal(u); return false; },
  setTrait(el) {
    const u = unitById(+el.dataset.id), k = el.dataset.k; if (!u || !TRAITS[k] || u.trait === k) return false;
    if (!spendGem(GEM.trait, `${u.name}の個性を「${TRAITS[k].n}」にする`)) return false;
    if (u.job?.station) stationCollect(u, now(), newReport());
    u.trait = k; closeModal(); toast(`${ii('sg', 16)} ${u.name}の個性：${TRAITS[k].n}`, true);
  },
  gemSlot() {
    const c = GEM_SLOT_COST[S.gemSlots]; if (c === undefined) return;
    if (!spendGem(c, `特別管制枠を増やす（同時に動かせる数+1）`)) return;
    S.gemSlots++; toast(`${ii('sg', 16)} 管制枠が${slotsMax()}になった`, true); Sound.sfx('level');
  },
  unhold() { for (const u of S.units) u.hold = false; aiAssign(now(), newReport()); },
  trade() { S.tradeOn = !S.tradeOn; S.tradeAt = now(); },
  ai() { S.ai = !S.ai; if (S.ai) aiAssign(now(), newReport()); },
  focus(el) { S.focus = el.dataset.id; S.aiCheck = 0; },
  quest(el) {
    const q = S.board?.quests[+el.dataset.i]; if (!q || !questReady(q)) return;
    questDo(q, null); toast(`${ui('contract', 16)} 契約達成！ ${rewardHtml(q)}`, true); Sound.sfx('quest');
  },
  sell() { const g = sellSurplus(true); toast(g ? `${ii('cr', 16)} +${fmt(g)} で売却` : '売る余りはありません'); if (g) Sound.sfx('coin'); },
  build(el) {
    const k = el.dataset.id, m = MODELS[k]; if (!m || m.tier >= S.open) return;
    const c = buildCost(k, S.units.length); if (!canPay(c)) return;
    pay(c); const u = newUnit(k, S.units); S.units.push(u);
    toast(`${unitImg(k, 24)} ${u.name}が完成！ 個性：${TRAITS[u.trait].n}`, true); Sound.sfx('forge');
  },
  rank(el) {
    const u = unitById(+el.dataset.id); if (!u || u.rank >= RANK_MAX) return;
    const c = rankCost(u.rank); if (!canPay(c)) return;
    if (u.job?.station) stationCollect(u, now(), newReport());
    pay(c); u.rank++;
    toast(`${ui('up', 16)} ${u.name}を改修：改${u.rank}（全能力アップ）`, true); Sound.sfx('forge'); if (navigator.vibrate) navigator.vibrate(40);
  },
  battery(el) {
    const u = unitById(+el.dataset.id); if (!u || u.bat >= BAT_MAX) return;
    const c = batteryCost(u.bat); if (!canPay(c)) return;
    if (u.job?.station) stationCollect(u, now(), newReport()); else syncEn(u, now());
    pay(c); u.bat++; toast(`${ui('bolt', 16)} ${u.name}のバッテリー増設：連続稼働${minsText(enCap(u))}`, true); Sound.sfx('forge');
  },
  tower() { if (S.tower >= TOWER_MAX) return; const c = towerCost(S.tower); if (!canPay(c)) return; pay(c); S.tower++; toast(`${ui('slot', 16)} 管制枠が${slotsMax()}になった`, true); Sound.sfx('level'); },
  dock() {
    if (S.dock >= DOCK_MAX) return; const c = dockCost(S.dock); if (!canPay(c)) return;
    const t = now(); for (const u of S.units) syncEn(u, t);
    pay(c); S.dock++; toast(`${ui('bolt', 16)} 充電ドック Lv${S.dock}：1分に${chargeRate(S.dock)}充電`, true); Sound.sfx('level');
  },
  research(el) {
    const r = RESEARCH.find(x => x.id === el.dataset.id); if (!r) return;
    const lv = R(r.id); if (lv >= r.max) return;
    const c = r.cost[lv]; if (!canPay(c)) return;
    pay(c); S.res[r.id] = lv + 1;
    if (r.id === 'loop') for (const u of S.units) if (u.job && !u.job.station && u.job.leader === undefined && SITES[u.job.site].type !== 'boss') u.job.loop = true;
    if (r.id === 'trade') S.tradeAt = now();
    if (r.id === 'ai') { S.ai = true; aiAssign(now(), newReport()); }
    toast(`${ui('lab', 16)} 研究完了：${r.n}`, true); Sound.sfx('level');
  },
  help(el) { helpModal(el.dataset.k); return false; },
  guideGo() { const g = GUIDE[S.guide]; if (!g) return; tab = g.go; if (g.sub) sub = g.sub; Sound.scene(tab); window.scrollTo(0, 0); },
  guideClaim() {
    const g = GUIDE[S.guide]; if (!g || !g.ok()) return;
    S.guide++; if (g.gem) gainGem(g.gem, '手引きの報酬'); else { S.cr += g.cr; toast(`${ui('star', 16)} 手引き達成：${ii('cr', 14)}+${g.cr}`, true); }
    Sound.sfx('level'); if (S.guide >= GUIDE.length) toast(`${ui('star', 16)} 手引きをすべてこなしました！ ここからは自由に開拓しましょう`, true);
  },
  plantPick(el) { seedModal(+el.dataset.i); return false; },
  uproot(el) { const i = +el.dataset.i, p = S.farm.plots[i]; if (!p?.seed) return false; addInv(p.seed, 1); p.seed = null; p.start = p.end = 0; seedModal(i); render(); return false; },
  plant(el) { const p = S.farm.plots[+el.dataset.i]; if (p && !p.seed && plant(p, el.dataset.id, now())) { closeModal(); Sound.sfx('pop'); } },
  plantAll(el) { let n = 0; for (const p of S.farm.plots) if (!p.seed && plant(p, el.dataset.id, now())) n++; closeModal(); if (n) { toast(`${ui('farm', 16)} ${n}区画に植えました`); Sound.sfx('pop'); } },
  plotInfo(el) {
    const i = +el.dataset.i, p = S.farm.plots[i]; if (!p?.seed) return false;
    openModal(`<div class="reveal">${ii(p.seed, 48)}<h3>${ITEMS[ITEMS[p.seed].grows].name}</h3><div class="sub">あと<span class="num" data-left="${p.end}">${mmss(p.end - now())}</span>で実ります</div></div>
      <button class="btn wide gembtn" data-act="gemGrow" data-i="${i}">${ii('sg', 16)}${GEM.grow} すぐ実らせる（所持${S.gem}）</button><button class="btn wide" data-act="uproot" data-i="${i}">抜いて別の種を植える（種は戻ります）</button><button class="btn wide" data-act="close">とじる</button>`);
    return false;
  },
  harvest(el) {
    const p = S.farm.plots[+el.dataset.i]; if (!p?.seed || p.end > now()) return;
    const rep = newReport(), h = harvest(p, rep); plant(p, h.seed, now());
    toast(`${ui('farm', 16)} 収穫：${Object.entries(rep.items).map(([k, n]) => `${ii(k, 14)}${n}`).join(' ')}${p.seed ? '（植え直しました）' : ''}`, true); Sound.sfx('coin');
  },
  harvestAll() {
    const rep = newReport(), t = now();
    for (const p of S.farm.plots) if (p.seed && p.end <= t) { const h = harvest(p, rep); plant(p, h.seed, t); }
    toast(`${ui('farm', 16)} 収穫：${Object.entries(rep.items).map(([k, n]) => `${ii(k, 14)}${n}`).join(' ')}`, true); Sound.sfx('coin');
  },
  plot() { if (S.farm.plots.length >= FARM_MAX) return; const c = farmCost(S.farm.plots.length); if (!canPay(c)) return; pay(c); S.farm.plots.push({seed: null, start: 0, end: 0}); toast(`${ui('farm', 16)} 区画が${S.farm.plots.length}つになった`, true); Sound.sfx('forge'); },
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
const QUIET = ['claim', 'quest', 'build', 'rank', 'battery', 'tower', 'dock', 'research', 'sell', 'go', 'again', 'againAll', 'plant', 'plantAll', 'harvest', 'harvestAll', 'plot', 'feedOne'];
document.addEventListener('click', e => {
  const t = e.target.closest('[data-tab],[data-act]'); if (!t || t.disabled) return;
  if (t.dataset.tab) { tab = t.dataset.tab; Sound.scene(tab); Sound.sfx('tap'); render(); window.scrollTo(0, 0); const k = TAB_HELP[tab]; if (k && !S.tips[k]) { S.tips[k] = 1; save(); helpModal(k); } return; }
  const f = actions[t.dataset.act];
  if (f) { if (!QUIET.includes(t.dataset.act)) Sound.sfx('tap'); const r = f(t); save(); if (r !== false) render(); }
});
document.addEventListener('input', e => { if (e.target.id === 'vol') Sound.set('vol', +e.target.value); });
// 星図から呼ばれる
function mapInfo(t) {
  return {
    planets: PLANETS.map((P, i) => ({name: P.name, open: i < S.open, prog: S.planets[i].prog, boss: !(S.planets[i].prog >= 100 && !S.planets[i].boss), next: i === S.open - 1,   // boss が false のとき星図に赤い点（守護個体が出現中）
      busy: S.units.some(u => u.job && SITES[u.job.site].planet === i)})),
    jobs: S.units.filter(u => u.job && u.job.leader === undefined).map(u => { const site = SITES[u.job.site]; return {planet: site.planet, t: u.job.station ? .5 : Math.min(1, Math.max(0, (t - u.job.start) / (u.job.end - u.job.start))), fight: isFight(site)}; }),
  };
}
function mapTap(i) { Sound.sfx('tap'); if (i < S.open) { draft = {members: [], site: null, planet: i}; planetModal(i); } else toast(`${ui('lock', 16)} まだ航路が開いていません`); }
window.Game = {get S() { return S; }, mapInfo, mapTap, chanceOf, stat, SITES};

// ================= 手引き・遊び方 =================
// 遊び方の説明（設定タブの「遊び方」と、各タブを初めて開いたときに出す）
const HELP = {
  start: {i: 'base', t: 'ようこそ、司令官', b: [
    'ロボットのユニットを惑星へ<b>派遣</b>して、資源を集め、星域を開拓していくゲームです。',
    'アプリを閉じている間もユニットは働きます。ときどき開いて、帰ってきたユニットを次の仕事へ送りましょう。',
    '基地タブの<b>「手引き」</b>に、次にやることが出ます。こなすとクレジットがもらえます。',
    'わからなくなったら、設定タブの<b>「遊び方」</b>でいつでも説明を見られます。']},
  station: {i: 'pick', t: '常駐（採掘・採取・種集め）', b: [
    'ユニットが現地に残って、時間とともに<b>1個ずつ</b>集めます。',
    '働いている間はエネルギーが1分に1ずつ減り、<b>空になると基地に戻って充電</b>します。',
    '集める速さはユニットの能力で決まります。採掘はドリラー、採取はハーベスターが得意です。',
    '「呼び戻す」で、そこまで集めた分を受け取って帰還します。']},
  energy: {i: 'bolt', t: 'エネルギー', b: [
    'ユニットごとにエネルギーがあり、働くと減ります。常駐は1分に1、任務は出発時にまとめて使います。',
    '基地で待機している間に<b>自動で充電</b>されます（施設・研究タブの<b>充電ドック</b>で速くなる）。',
    '上限は工場→強化の<b>バッテリー</b>で増やせます。',
    '農場の<b>作物</b>を「給油」すると、その場で回復します。']},
  scan: {i: 'map', t: '探査と惑星', b: [
    'スカウトを「探査」に出すと、その星の<b>探査率</b>が上がります。',
    '探査率が上がるたびに、新しい場所（<b>？？？</b>）が見つかります：25%で新しい鉱床、50%で種集め、75%で遺跡。',
    '100%になると<b>守護個体</b>（星図の赤い点）が現れ、倒すと次の惑星への航路が開きます。',
    '新しい星ほど、価値の高い素材が取れます。']},
  fight: {i: 'sword', t: '討伐と兵科', b: [
    '討伐には最大3体の部隊で出撃します。部隊の戦闘力が必要値を上回るほど成功率が上がります。',
    'アサルトは<b>群体</b>、スナイパーは<b>飛行</b>、ヘビーは<b>装甲</b>の敵に強く、苦手な相手には弱くなります。エンジニアは部隊全体を強くします。',
    '討伐で手に入る素材（甲殻片など）は、<b>改修</b>に使います。']},
  tune: {i: 'up', t: 'ユニットを強くする', b: [
    '<b>レベル</b>：働くと経験値がたまって上がります（最大40）。',
    '<b>改修</b>（工場→強化）：素材を使って全能力を<b>+40%</b>。いちばん大きく強くなる方法です。',
    '<b>バッテリー</b>（工場→強化）：エネルギーの上限+30。長く働けるようになります。',
    '<b>個性</b>：ユニットごとに1つ。星晶で好きな個性に選び直せます。',
    '<b>研究</b>（施設・研究）：速さや運べる量など、全ユニットに効く強化もあります。']},
  farm: {i: 'farm', t: '農場', b: [
    '種を植えると、時間で<b>作物</b>が実ります。収穫すると種も1〜2個戻ります。',
    '作物はユニットの<b>燃料</b>：「給油」でエネルギーを回復できます。売ることもできます。',
    '種は、探査50%で見つかる<b>「種集め」</b>の場所で集めます。',
    '研究「自動農場」で、収穫と植え直しが自動になります。']},
  lab: {i: 'lab', t: '施設・研究', b: [
    '<b>管制塔</b>：同時に動かせるユニットの数（管制枠）が増えます。',
    '<b>充電ドック</b>：待機中の充電が速くなります。',
    '<b>研究</b>：探査で集めた<b>解析データ</b>を使います。おすすめは「自動反復」→「AI管制」。',
    'AI管制を研究すると、手の空いたユニットを自動で一番合う仕事に割り当ててくれます。']},
  gem: {i: 'sg', t: '星晶（せいしょう）', b: [
    'めったに手に入らない、とても貴重な結晶です（課金はありません）。',
    '<b>手に入る</b>：守護個体を初めて倒す（+5）／新しい場所を見つける（+1）／その日の契約を全部こなす（+1）／図鑑を10%埋めるごと（+2）／常駐中の出来事でまれに。',
    '<b>使いみち</b>：個性を選ぶ（3）／任務をすぐ完了（1）／作物をすぐ実らせる（1）／エネルギーを満タン（1）／<b>特別管制枠</b>（10・20）。',
    '特別管制枠は星晶でしか増やせません。大事に貯めるのもおすすめです。']},
  map: {i: 'map', t: '星図と図鑑', b: [
    '惑星をタップすると、その星の場所の一覧から派遣できます。',
    '下の<b>図鑑</b>には、見つけた素材・敵・場所が記録されます。10%埋めるごとに星晶+2。']},
};
const TAB_HELP = {map: 'map', farm: 'farm', factory: 'tune', lab: 'lab'};
function helpModal(k) {
  const H = HELP[k]; if (!H) return;
  openModal(`<h3>${k === 'gem' ? ii('sg', 20) : ui(H.i, 20)} ${H.t}</h3><div class="help">${H.b.map(x => `<p>${x}</p>`).join('')}</div><button class="btn pri wide" data-act="close">わかった</button>`);
}
const helpList = () => Object.entries(HELP).map(([k, H]) => `<button class="card row" data-act="help" data-k="${k}">${k === 'gem' ? ii('sg', 22) : ui(H.i, 22)}<div class="grow">${H.t}</div><span class="sub">›</span></button>`).join('');
// 手引き: 上から順にこなす。達成したら報酬を受け取って次へ
const GUIDE = [
  {t: 'ドリラーを採掘に「常駐」させる', d: '基地の待機中のドリラーをタップ→「採掘」の場所を選ぶ。時間で1個ずつ集まります。', ok: () => S.units.some(u => u.job?.station) || Object.keys(S.sites).some(k => SITES[k].station), go: 'base', h: 'station', cr: 100},
  {t: 'スカウトを「探査」に出す', d: '探査が進むと新しい場所が見つかり、100%で守護個体が現れます。', ok: () => S.planets[0].prog > 0, go: 'base', h: 'scan', cr: 100},
  {t: '工場でアサルト（戦闘ユニット）を製造する', d: '工場タブ→製造。アサルトは群体の敵に強い近接兵です。', ok: () => S.units.some(u => MODELS[u.model].cls), go: 'factory', sub: 'build', h: 'fight', cr: 150},
  {t: '「討伐」に出て甲殻片を手に入れる', d: '待機中のアサルトをタップ→討伐。甲殻片は改修の素材です。', ok: () => (S.sites.p0fight?.n || 0) > 0, go: 'base', h: 'fight', cr: 150},
  {t: '農場に種を植える', d: '光麦の種を2つ持っています。実った作物はエネルギーを回復する燃料になります。', ok: () => S.farm.plots.some(p => p.seed) || S.stats.harvests > 0, go: 'farm', h: 'farm', cr: 100},
  {t: '工場→強化で、どれかのユニットを改修する', d: '改修は全能力+40%。ユニットを強くするいちばんの方法です。', ok: () => S.units.some(u => u.rank > 0), go: 'factory', sub: 'tune', h: 'tune', cr: 250},
  {t: '施設・研究で「自動反復」を研究する', d: '探査・討伐から帰ったユニットが、自動で同じ任務に再出発します。', ok: () => R('loop') > 0, go: 'lab', h: 'lab', cr: 200},
  {t: '管制塔を増設する', d: '同時に動かせるユニットが1体増えます。', ok: () => S.tower > 0, go: 'lab', h: 'lab', cr: 300},
  {t: 'アステラの守護個体を倒す', d: '探査100%で現れる守護個体を、部隊（最大3体）で倒すと次の星へ行けます。', ok: () => S.planets[0].boss, go: 'map', h: 'fight', gem: 2},
];
function guideCard() {
  const i = S.guide; if (i >= GUIDE.length) return '';
  const g = GUIDE[i], ok = g.ok(), rw = g.gem ? `${ii('sg', 14)}星晶+${g.gem}` : `${ii('cr', 14)}+${g.cr}`;
  return `<div class="card hint guide">${h2('star', `手引き ${i + 1}/${GUIDE.length}`, `<button class="btn sm" data-act="help" data-k="${g.h}">くわしく</button>`)}
    <div class="${ok ? 'good' : ''}"><b>${ok ? ui('check', 14) + ' ' : ''}${g.t}</b></div><div class="sub">${g.d}</div>
    <div class="row" style="margin-top:6px"><span class="small grow">報酬 ${rw}</span>${ok ? `<button class="btn pri" data-act="guideClaim">報酬を受け取る</button>` : g.go !== tab || (g.sub && g.sub !== sub) ? `<button class="btn" data-act="guideGo">そこへ行く</button>` : ''}</div></div>`;
}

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
if (!S.tips.start) { S.tips.start = 1; helpModal('start'); }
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
