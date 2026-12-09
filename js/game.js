'use strict';
(() => {
const SAVE_KEY = 'mattari-hunt-save-v1';
const VERSION = 2;

// ================= データ表（★バランス調整はここ） =================
const CROPS = {
  herb:  {name:'薬草', emoji:'🌿', sec:45,  yield:2, val:3},
  honey: {name:'はちみつ', emoji:'🍯', sec:120, yield:1, val:12},
  berry: {name:'スパイスベリー', emoji:'🫐', sec:300, yield:1, val:30},
};
const MEALS = {
  none:  {name:'なし', bonus:0},
  bento: {name:'狩人弁当', emoji:'🍱', bonus:.25, cost:{herb:2, honey:1}},
  nabe:  {name:'きのこ鍋', emoji:'🍲', bonus:.4,  cost:{mushroom:2, herb:1}},
  feast: {name:'ごちそう', emoji:'🍖', bonus:.6,  cost:{herb:2, honey:1, berry:1}},
};
// 採集ポイント（村はずれ）。regen=回復秒
const NODES = {
  rock:   {name:'岩', regen:180, n:3},
  tree:   {name:'木', regen:240, n:3},
  forage: {name:'草むら', regen:300, n:2},
};
const ORES = ['copper','iron','silver','stariron'];
const MINE_NAMES = ['浅い坑道','鉄の層','銀の層','星鉄の層'];
// req=必要火力 dur=所要秒 zeny=報酬 xp=経験値 cap=これ以上のLvでは経験値が入らない
const MONS = [
  {id:'boar',  name:'モスボア',        emoji:'🐗', req:10,  dur:20,  zeny:30,   xp:6,   cap:6,  mats:['苔の毛皮','太い牙','翠の牙玉']},
  {id:'sand',  name:'サンドガル',      emoji:'🐊', req:20,  dur:60,  zeny:80,   xp:14,  cap:10, mats:['砂鱗','鋭い爪','黄金の鱗']},
  {id:'frost', name:'フロストファング', emoji:'🐺', req:40,  dur:240, zeny:220,  xp:32,  cap:14, mats:['氷の毛皮','霜の牙','蒼氷の核']},
  {id:'ember', name:'エンバーラ',      emoji:'🦎', req:80,  dur:600, zeny:600,  xp:72,  cap:18, mats:['熱殻','火炎袋','紅蓮の宝珠']},
  {id:'volt',  name:'ライジング',      emoji:'🐉', req:160, dur:1500, zeny:1700, xp:160, cap:22, mats:['雷鱗','雷角','轟雷の逆鱗']},
  {id:'star',  name:'星喰らい',        emoji:'🌌', req:400, dur:3600, zeny:6000, xp:450, cap:99, mats:['星屑','星骨','天の欠片']},
];
const UNLOCK_KILLS = 3;   // 次のモンスター解放に必要な討伐数
const RARE_RATE = .06, CROWN_RATE = .06, PITY = 30;   // PITY回レアが出なければ確定
const SOUV_RATE = .07;
const SOUVENIRS = [
  ['flower','🌸','押し花','道ばたで見つけたらしい。いい匂い。'], ['stone','🪨','へんな石','顔に見える…気がする。'],
  ['feather','🪶','虹色の羽','光にかざすと色が変わる。'], ['shell','🐚','砂漠の貝','なぜ砂漠に貝が？'],
  ['photo','📷','記念写真','狩人がピースしている。'], ['acorn','🌰','大きなどんぐり','リスと取り合ったらしい。'],
  ['icicle','🧊','溶けない氷柱','ずっと冷たい。夏に便利。'], ['map','🗺️','古い地図','×印の場所は…湖の中。'],
  ['bell','🔔','小さな鈴','モンスターの首輪だった？'], ['mush','🍄','光るキノコ','夜になるとぼんやり光る。'],
  ['coin','🪙','異国の硬貨','どこの国のものだろう。'], ['letter','✉️','誰かの手紙','「また会おうね」とだけ書いてある。'],
  ['ember','🔥','消えない火種','焚き火にちょうどいい。'], ['star','⭐','流れ星のかけら','願いごとは秘密らしい。'],
  ['doll','🧸','手作りのお守り','村の子どもにもらった。'], ['tea','🍵','珍しい茶葉','みんなで飲んだ。'],
].map(([id,emoji,name,text]) => ({id, emoji, name, text}));
const DIARY = {
  boar: ['泥だらけになったけど楽しかった。','苔のいい匂いがした。'],
  sand: ['砂嵐の中でも見失わなかった！','靴の中が砂だらけ…。'],
  frost:['吐く息が真っ白だった。','遠吠えが山に響いていた。'],
  ember:['火山の熱で弁当が温まった。','しっぽの炎がきれいだった。'],
  volt: ['髪の毛が逆立ったまま戻らない。','雷鳴と一緒に飛んでいった。'],
  star: ['夜空がまるごと動いているようだった。','帰り道、星がいつもより近かった。'],
  fail: ['今日は逃げられた。次こそ！','足跡は見つけたんだけど…。','弁当だけ食べて帰ってきた。'],
};
const NAMES = ['アオバ','ソラ','ミナト','カエデ','ヒスイ'];
const UPS = [
  {id:'plots', n:'🌱 畑を広げる', d:'畑 +1マス', max:5, cost:l=>({zeny:Math.round(80*Math.pow(2.2,l)), need:{wood:4+l*4}})},
  {id:'fert',  n:'🪱 肥料', d:'成長時間 -10%', max:5, cost:l=>({zeny:Math.round(120*Math.pow(2.4,l))})},
  {id:'auto',  n:'🤖 自動収穫', d:'畑が実ったら自動で収穫', max:1, cost:()=>({zeny:400, need:{wood:15}})},
  {id:'mine',  n:'⛏️ 鉱山を掘り進める', d:'深い鉱石が出る（銅→鉄→銀→星鉄）', max:3, cost:l=>({zeny:[600,4000,20000][l], need:{stone:[15,50,120][l], wood:[10,30,60][l]}})},
  {id:'gather',n:'🧺 採集係', d:'岩・木・草むらが回復したら自動で採集', max:1, cost:()=>({zeny:1500, need:{wood:25, stone:25}})},
  {id:'repeat',n:'📋 ギルド事務員', d:'帰還報告の受取と再派遣を自動化', max:1, cost:()=>({zeny:2500, need:{wood:30, stone:30}})},
  {id:'hire',  n:'🧑‍🌾 仲間を雇う（家を建てる）', d:'狩人 +1人（最大5人）', max:4, cost:l=>({zeny:Math.round(300*Math.pow(4,l)), need:{wood:10+l*15, stone:5+l*15}})},
  {id:'cap',   n:'⏳ 放置の上限', d:'オフライン進行 2h→4h→8h→12h', max:3, cost:l=>({zeny:[500,4000,30000][l], need:{stone:[10,40,100][l]}})},
];

const ITEMS = {};
for (const m of MONS) ['c','u','r'].forEach((k,i) => {
  ITEMS[m.id+'_'+k] = {name:m.mats[i], emoji:['🟤','🔷','💎'][i], rank:i, rare:i===2, val:Math.round(m.zeny*[.12,.5,3][i])};
});
for (const [id,c] of Object.entries(CROPS)) ITEMS[id] = {name:c.name, emoji:c.emoji, rank:0, val:c.val};
ITEMS.bento = {name:'狩人弁当', emoji:'🍱', rank:0, val:0}; ITEMS.feast = {name:'ごちそう', emoji:'🍖', rank:0, val:0}; ITEMS.nabe = {name:'きのこ鍋', emoji:'🍲', rank:0, val:0};
Object.assign(ITEMS, {
  stone:{name:'石材', emoji:'🪨', rank:0, val:2}, wood:{name:'木材', emoji:'🪵', rank:0, val:2}, mushroom:{name:'キノコ', emoji:'🍄', rank:0, val:6},
  copper:{name:'銅鉱石', emoji:'🟠', rank:1, val:8}, iron:{name:'鉄鉱石', emoji:'⚫', rank:1, val:20}, silver:{name:'銀鉱石', emoji:'⚪', rank:1, val:60},
  stariron:{name:'星鉄', emoji:'🌠', rank:1, val:200}, gem:{name:'宝石', emoji:'💠', rank:2, rare:true, val:300},
});

// ================= 状態・セーブ =================
let S = null, tab = 'village', bootMsg = '';
const $ = s => document.querySelector(s);
const now = () => Date.now();
const newHunter = (i, wp=0) => ({name:NAMES[i] || '新人', lv:1, xp:0, wp, hunt:null, done:null});

const freshNodes = () => Object.entries(NODES).flatMap(([type, d]) => Array.from({length: d.n}, () => ({type, at: 0})));
function fresh() {
  return {v:VERSION, zeny:50, inv:{herb:4, honey:1, bento:1}, plots:[0,1,2].map(() => ({crop:null, at:0})),
    hunters:[newHunter(0)], up:{plots:0,fert:0,hire:0,cap:0,auto:0,repeat:0,mine:0,gather:0}, dex:{}, souv:{}, board:null, nodes:freshNodes(),
    mealPref:'none', repeatOn:true, lastCrop:'herb', lastSeen:now(), log:[]};
}
// 古いセーブや不正な文字列を、今の形に補完・検証する（失敗したら例外）
function normalize(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.hunters) || !o.hunters.length) throw new Error('bad save');
  const s = fresh();
  for (const k of Object.keys(s.up)) s.up[k] = Math.max(0, Math.min(UPS.find(u => u.id === k).max, Math.floor(+o.up?.[k] || 0)));
  s.zeny = Math.max(0, +o.zeny || 0);
  s.inv = {};
  for (const [k,n] of Object.entries(o.inv || {})) if (ITEMS[k] && n > 0) s.inv[k] = Math.floor(n);
  for (const [k,d] of Object.entries(o.dex || {})) if (MONS.some(m => m.id === k))
    s.dex[k] = {n:d.n|0, fail:d.fail|0, crown:d.crown|0, rare:d.rare|0, dry:d.dry|0};
  for (const [k,n] of Object.entries(o.souv || {})) if (SOUVENIRS.some(x => x.id === k)) s.souv[k] = n|0;
  s.hunters = o.hunters.slice(0, 1 + s.up.hire).map((h,i) => {
    const x = Object.assign(newHunter(i), h);
    x.lv = Math.max(1, x.lv|0); x.xp = Math.max(0, +x.xp || 0); x.wp = Math.max(0, x.wp|0);
    if (x.hunt && !MONS.some(m => m.id === x.hunt.mon)) x.hunt = null;
    if (x.done && !MONS.some(m => m.id === x.done.mon)) x.done = null;
    return x;
  });
  s.hunters.forEach((h, i) => {
    if (h.hunt?.party) h.hunt.party = h.hunt.party.filter(j => s.hunters[j]);
    if (h.hunt && h.hunt.leader !== undefined && !s.hunters[h.hunt.leader]?.hunt?.party?.includes(i)) h.hunt = null;
  });
  const np = 3 + s.up.plots;
  s.plots = (Array.isArray(o.plots) ? o.plots : []).slice(0, np).map(p => ({crop: CROPS[p?.crop] ? p.crop : null, at: +p?.at || 0}));
  while (s.plots.length < np) s.plots.push({crop:null, at:0});
  if (o.board && Array.isArray(o.board.quests)) s.board = o.board;
  if (Array.isArray(o.nodes)) s.nodes.forEach((n, i) => { const x = o.nodes[i]; if (x && x.type === n.type) n.at = +x.at || 0; });
  if (MEALS[o.mealPref]) s.mealPref = o.mealPref;
  if (CROPS[o.lastCrop]) s.lastCrop = o.lastCrop;
  s.repeatOn = o.repeatOn !== false;
  s.lastSeen = +o.lastSeen || now();
  s.log = Array.isArray(o.log) ? o.log.slice(0, 30).map(String) : [];
  return s;
}
function load() {
  let t = null;
  try { t = localStorage.getItem(SAVE_KEY); } catch(e) {}
  if (!t) return fresh();
  try { return normalize(JSON.parse(t)); }
  catch(e) {
    try { localStorage.setItem(SAVE_KEY + '-broken-' + now(), t); } catch(_) {}
    bootMsg = 'セーブデータが読めなかったため新しく始めました（元のデータは退避済み）';
    return fresh();
  }
}
function save() { S.lastSeen = now(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch(e) {} }

// ================= 計算 =================
const inv = id => S.inv[id] || 0;
const addInv = (id,n) => { S.inv[id] = (S.inv[id]||0) + n; if (S.inv[id] <= 0) delete S.inv[id]; };
const fmt = n => n >= 1e6 ? (n/1e6).toFixed(1)+'M' : n >= 1e4 ? (n/1e3).toFixed(1)+'k' : String(Math.floor(n));
const mmss = ms => { const s = Math.max(0, Math.ceil(ms/1000)); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); };
const mon = id => MONS.find(m => m.id === id);
const pick = a => a[Math.floor(Math.random() * a.length)];
const capMs = () => [2,4,8,12][S.up.cap] * 3600e3;
const growMs = crop => CROPS[crop].sec * 1000 * Math.pow(.9, S.up.fert);
const needXp = lv => Math.round(15 * Math.pow(1.35, lv-1));
const power = (h, meal) => 10 * Math.pow(1.3, h.wp) * (1 + .06*(h.lv-1)) * (1 + (MEALS[meal]?.bonus || 0));
// 火力が必要火力と同じで85%、半分で30%、1.11倍以上で97%
const chance = (h, m, meal) => Math.min(.97, Math.max(.05, 1.1 * power(h,meal) / m.req - .25));
// パーティ: 火力は合計×(1-0.1×(人数-1))。報酬は1回分を(1+0.3×(人数-1))倍
const PARTY_MAX = 3;
const partyPower = (hs, meal) => hs.reduce((a, h) => a + power(h, 'none'), 0) * (1 - .1 * (hs.length - 1)) * (1 + (MEALS[meal]?.bonus || 0));
const chanceP = (hs, m, meal) => Math.min(.97, Math.max(.05, 1.1 * partyPower(hs, meal) / m.req - .25));
const partyOf = h => (h.hunt?.party || [S.hunters.indexOf(h)]).map(i => S.hunters[i]).filter(Boolean);
const unlocked = m => { const i = MONS.indexOf(m); return i === 0 || (S.dex[MONS[i-1].id]?.n || 0) >= UNLOCK_KILLS; };
const forgeCost = h => {
  const L = h.wp, t = Math.min(Math.floor(L/2), 5), mid = MONS[t].id, need = {};
  need[mid+'_c'] = 2 + L;
  if (L % 2 === 1) need[mid+'_u'] = 1 + Math.floor(L/4);
  if ((L+1) % 5 === 0) need[mid+'_r'] = 1;          // +5, +10, +15… の節目はレア素材が必要
  need[ORES[Math.min(3, Math.floor(L/3))]] = 1 + L % 3;   // 鉱石: +0〜2 銅, +3〜5 鉄, +6〜8 銀, +9〜 星鉄
  return {zeny: Math.round(60 * Math.pow(1.7, L)), need};
};
const canPay = c => S.zeny >= c.zeny && Object.entries(c.need||{}).every(([k,n]) => inv(k) >= n);
const pay = c => { S.zeny -= c.zeny; for (const [k,n] of Object.entries(c.need||{})) addInv(k,-n); };
const mealCan = id => Object.entries(MEALS[id].cost).every(([k,n]) => inv(k) >= n);

// ================= 依頼掲示板（日替わり） =================
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`; };
function seeded(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
  return () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
function ensureBoard() {
  const day = today();
  if (S.board?.day === day) return;
  const R = seeded(day), un = MONS.filter(unlocked), top = un[un.length-1];
  const crop = ['herb','honey','berry','wood','stone'][Math.floor(R()*5)], cn = {herb:20, honey:6, berry:3, wood:15, stone:12}[crop] * (1 + Math.floor(R()*2));
  const hm = un[Math.max(0, un.length - 1 - Math.floor(R()*2))], hn = 3 + Math.floor(R()*4);
  const mm = un[Math.floor(R()*un.length)], mn = 8 + Math.floor(R()*8);
  S.board = {day, quests: [
    {type:'deliver', item:crop, n:cn, zeny:Math.round(cn*ITEMS[crop].val*3 + top.zeny), reward:{}},
    {type:'hunt', mon:hm.id, n:hn, prog:0, zeny:hm.zeny*hn, reward:{[hm.id+'_u']:2}},
    {type:'deliver', item:mm.id+'_c', n:mn, zeny:mm.zeny*2, reward:{[top.id+'_r']:1}},
  ].map(q => ({...q, done:false}))};
}
const questReady = q => !q.done && (q.type === 'hunt' ? q.prog >= q.n : inv(q.item) >= q.n);

// ================= 採集 =================
const nodeRegen = n => NODES[n.type].regen * 1000;
const nodeReady = (n, t = now()) => t - n.at >= nodeRegen(n);
function gatherRoll(type) {
  const got = {}, add = (k, n) => got[k] = (got[k] || 0) + n, R = Math.random;
  if (type === 'rock') {
    add('stone', 1 + Math.floor(R() * 2));
    for (let tier = S.up.mine; tier >= 0; tier--) if (R() < [.7, .45, .3, .15][tier]) { add(ORES[tier], 1); break; }
    if (R() < .03) add('gem', 1);
  } else if (type === 'tree') {
    add('wood', 2 + Math.floor(R() * 2));
    if (R() < .08) add('honey', 1);
  } else {
    add('mushroom', 1 + Math.floor(R() * 2));
    if (R() < .5) add('herb', 1);
    if (R() < .1) add('berry', 1);
  }
  return got;
}
function gatherNode(i) {
  const n = S.nodes[i]; if (!n || !nodeReady(n)) return null;
  const got = gatherRoll(n.type);
  for (const [k, v] of Object.entries(got)) addInv(k, v);
  n.at = now();
  return got;
}

// ================= 狩猟の進行 =================
function newReport() { return {hunts:0, ok:0, zeny:0, items:{}, crowns:0, rares:0, crops:{}, gathered:{}, lv:[], lvMap:{}, first:[], unlocks:[], souv:[], live:[]}; }

// party: 参加する狩人の番号（先頭がリーダー）。メンバーには leader を記録し、結果はリーダーがまとめて受け取る
function startHunt(h, monId, startAt, party) {
  const m = mon(monId); let meal = null;
  const li = S.hunters.indexOf(h); party = party && party.length ? party : [li];
  if (S.mealPref !== 'none' && inv(S.mealPref) > 0) { addInv(S.mealPref, -1); meal = S.mealPref; }
  const end = startAt + m.dur*1000;
  h.hunt = {mon:monId, start:startAt, end, meal, party};
  for (const j of party) if (j !== li) S.hunters[j].hunt = {mon:monId, start:startAt, end, meal:null, leader:li};
}
function roll(h) {
  const hu = h.hunt, m = mon(hu.mon), hs = partyOf(h), n = hs.length;
  const firstEver = !Object.values(S.dex).some(d => d.n || d.fail);   // 人生最初の狩りは必ず成功
  const ok = firstEver || Math.random() < chanceP(hs, m, hu.meal);
  const r = {hunter:hs.map(x => x.name).join('・'), party:hu.party || [S.hunters.indexOf(h)], mon:m.id, ok, zeny:0, items:{}, crown:false, rare:false, first:false, xp:0, note:'', souv:null};
  if (!ok) { r.zeny = Math.round(m.zeny*.1); r.xp = Math.ceil(m.xp/4/Math.sqrt(n)); r.note = pick(DIARY.fail); return r; }
  const mult = 1 + .3 * (n - 1);
  r.crown = Math.random() < CROWN_RATE;
  r.zeny = Math.round(m.zeny * mult * (.85 + Math.random()*.3) * (r.crown ? 2 : 1));
  // 経験値: 強すぎる相手では減る。パーティは1人あたり 1/√人数 に分配
  r.xp = Math.max(1, Math.round(m.xp * Math.min(1, 1.2 * m.req / partyPower(hs, 'none')) / Math.sqrt(n)));
  const add = (k,n) => r.items[m.id+'_'+k] = (r.items[m.id+'_'+k]||0) + n;
  add('c', 1 + Math.floor(Math.random()*3) + (r.crown ? 2 : 0) + (n - 1));
  if (Math.random() < .35 * mult) add('u', 1);
  const dry = S.dex[m.id]?.dry || 0;
  if (dry + 1 >= PITY || Math.random() < RARE_RATE * mult * (r.crown ? 2.5 : 1)) { add('r', 1); r.rare = true; }
  if (Math.random() < SOUV_RATE) r.souv = pick(SOUVENIRS).id;
  r.note = pick(DIARY[m.id]);
  return r;
}
function applyRes(r, hs, rep) {
  const m = mon(r.mon);
  const d = S.dex[r.mon] = S.dex[r.mon] || {n:0, fail:0, crown:0, rare:0, dry:0};
  if (r.ok) {
    if (d.n === 0) { r.first = true; r.zeny *= 3; rep.first.push(r.mon); }   // 初討伐ボーナス（受取時に判定）
    d.n++; rep.ok++;
    if (r.rare) { d.rare++; d.dry = 0; rep.rares++; } else d.dry++;
    if (r.crown) { d.crown++; rep.crowns++; }
    const next = MONS[MONS.indexOf(m) + 1];
    if (next && d.n === UNLOCK_KILLS) { r.unlock = next.id; rep.unlocks.push(next.id); }
    for (const q of S.board?.quests || []) if (q.type === 'hunt' && q.mon === r.mon && !q.done) q.prog = Math.min(q.n, q.prog + 1);
  } else d.fail++;
  if (r.souv) { r.souvNew = !S.souv[r.souv]; S.souv[r.souv] = (S.souv[r.souv]||0) + 1; rep.souv.push(r.souv); }
  S.zeny += r.zeny; rep.zeny += r.zeny; rep.hunts++;
  for (const [k,n] of Object.entries(r.items)) { addInv(k,n); rep.items[k] = (rep.items[k]||0) + n; }
  for (const h of hs) {
    if (h.lv >= m.cap) continue;   // 適正Lvを超えた狩人には経験値が入らない
    h.xp += r.xp;
    const lv0 = h.lv;
    while (h.xp >= needXp(h.lv)) { h.xp -= needXp(h.lv); h.lv++; }
    if (h.lv > lv0) { rep.lvMap[h.name] = [rep.lvMap[h.name]?.[0] ?? lv0, h.lv]; rep.lv = Object.entries(rep.lvMap).map(([n,[a,b]]) => `${n} Lv${a}→${b}`); }
  }
  rep.live.push(r);
  S.log.unshift(`${r.hunter}：${m.emoji}${m.name} ${r.ok ? '討伐' : '失敗'} +${r.zeny}💰${r.crown?' 👑':''}${r.rare?' 💎':''}${r.souv?' 🎁':''}`);
  S.log.length = Math.min(S.log.length, 30);
}
function tick(t, rep) {
  let changed = false;
  for (const p of S.plots) {
    if (!p.crop) continue;
    const g = growMs(p.crop), c = CROPS[p.crop];
    if (S.up.auto) {
      const n = Math.floor((t - p.at) / g);
      if (n > 0) { addInv(p.crop, n*c.yield); rep.crops[p.crop] = (rep.crops[p.crop]||0) + n*c.yield; p.at += n*g; changed = true; }
    } else if (!p.ready && t - p.at >= g) { p.ready = true; changed = true; }
  }
  if (S.up.gather) for (const n of S.nodes) {   // 採集係: 回復したぶんだけ自動で採る
    const g = nodeRegen(n), k = Math.min(2000, Math.floor((t - n.at) / g));
    if (k <= 0) continue;
    for (let j = 0; j < k; j++) for (const [id, v] of Object.entries(gatherRoll(n.type))) { addInv(id, v); rep.gathered[id] = (rep.gathered[id]||0) + v; }
    n.at += k * g; changed = true;
  }
  for (const h of S.hunters) {
    if (h.hunt && h.hunt.leader !== undefined) continue;   // パーティのメンバーはリーダーがまとめて処理
    let guard = 0;
    while (h.hunt && h.hunt.end <= t && guard++ < 10000) {
      const r = roll(h), endAt = h.hunt.end, m = h.hunt.mon, party = h.hunt.party, hs = partyOf(h);
      for (const x of hs) x.hunt = null;
      changed = true;
      if (S.up.repeat && S.repeatOn) { applyRes(r, hs, rep); startHunt(h, m, endAt, party); }
      else h.done = r;
    }
  }
  return changed;
}
// 起動時・復帰時・タイマーが長く止まっていた時の追いつき処理（放置上限つき）
function catchUp() {
  const t = now(), gap = t - S.lastSeen, cap = capMs();
  if (gap > cap) {   // 上限を超えた分の時間は、なかったことにする
    const ex = gap - cap;
    for (const p of S.plots) if (p.crop) p.at += ex;
    for (const n of S.nodes) n.at += ex;
    for (const h of S.hunters) if (h.hunt) { h.hunt.start += ex; h.hunt.end += ex; }
  }
  const rep = newReport();
  tick(t, rep);
  ensureBoard();
  save();
  render();
  if (gap > 30000 && (rep.hunts || Object.keys(rep.crops).length || Object.keys(rep.gathered).length)) showReportModal(rep, `おかえりなさい（${fmtGap(Math.min(gap, cap))}）`);
  else announceLive(rep);
}
const fmtGap = ms => { const h = Math.floor(ms/3600e3), m = Math.floor(ms%3600e3/60e3); return (h ? h+'時間' : '') + m + '分'; };

// ================= 画面 =================
const monIcon = (id, size=32, cls='') => `<img class="px ${cls}" width="${size}" height="${size}" src="${Sprites.spriteURL(id, 1)}" alt="">`;
function itemChip(id, n) { const it = ITEMS[id]; return `<span class="chip ${it.rare?'r':''}">${it.emoji} ${it.name} ×${n}</span>`; }
function bar(s, e) { return `<div class="bar"><i data-s="${s}" data-e="${e}"></i></div>`; }
function rewardText(q) { return `💰${fmt(q.zeny)}` + Object.entries(q.reward).map(([k,n]) => ` ${ITEMS[k].emoji}${ITEMS[k].name}×${n}`).join(''); }

function viewBoard() {
  ensureBoard();
  let h = `<h2>📋 今日の依頼（毎日0時に更新）</h2>`;
  for (const [i,q] of S.board.quests.entries()) {
    const title = q.type === 'hunt' ? `${mon(q.mon).emoji} ${mon(q.mon).name}を${q.n}回討伐` : `${ITEMS[q.item].emoji} ${ITEMS[q.item].name}を${q.n}個納品`;
    const prog = q.type === 'hunt' ? q.prog : Math.min(inv(q.item), q.n);
    const btn = q.done ? `<span class="good">完了✓</span>` :
      `<button class="btn ${questReady(q)?'pri':''}" data-act="quest" data-i="${i}" ${questReady(q)?'':'disabled'}>${q.type==='hunt'?'受け取る':'納品'}</button>`;
    h += `<div class="card row ${q.done?'dim':''}"><div class="grow">${title}<div class="sub">${q.done?'':prog+'/'+q.n+'　'}報酬 ${rewardText(q)}</div></div>${btn}</div>`;
  }
  return h;
}
function viewVillage() {
  const t = now();
  const nReady = S.up.auto ? 0 : S.plots.filter(p => p.crop && t - p.at >= growMs(p.crop)).length;
  let h = `<div class="scene"><canvas id="village"></canvas></div>
    <div class="sub center">畑で収穫・植え替え、岩・木・草むらで採集、狩人で派遣・報告${nReady?`　<span class="gold">実り ${nReady}</span>`:''}</div>
    <div class="row" style="margin-top:6px"><button class="btn grow" data-act="plantAll">空きに全部植える</button>${S.up.auto?'':'<button class="btn grow" data-act="harvestAll">全部収穫</button>'}</div>`;
  if (S.up.auto) h += `<div class="sub" style="margin-top:6px">🤖 自動収穫が有効：実ったら自動で倉庫へ</div>`;
  h += viewBoard();
  h += `<h2>🍳 料理（出発時に自動で1つ使用。設定で選択）</h2>`;
  for (const id of ['bento','nabe','feast']) {
    const ml = MEALS[id], ok = mealCan(id);
    h += `<div class="card row"><div class="grow">${ml.emoji} ${ml.name} <span class="tag">火力+${ml.bonus*100}%</span><div class="sub">${Object.entries(ml.cost).map(([k,n])=>ITEMS[k].emoji+'×'+n).join(' ')} → 所持 ${inv(id)}</div></div>
      <button class="btn" data-act="cook" data-id="${id}" data-n="1" ${ok?'':'disabled'}>作る</button><button class="btn" data-act="cook" data-id="${id}" data-n="5" ${ok?'':'disabled'}>×5</button></div>`;
  }
  h += `<h2>📦 倉庫</h2><div class="inv">` + (Object.keys(S.inv).length ? Object.entries(S.inv).map(([k,n]) => itemChip(k,n)).join('') : '<span class="sub">空っぽ</span>') + `</div>`;
  if (Object.keys(S.inv).some(k => ITEMS[k].val > 0 && !ITEMS[k].rare)) h += `<div style="margin-top:8px"><button class="btn" data-act="sellSurplus">余りを売る（各20個は残す。レア素材は売らない）</button></div>`;
  return h;
}
function huntStatus(hu) {
  const m = mon(hu.hunt.mon), ph = Scenes.phase(hu, now());
  const who = hu.hunt.leader !== undefined ? `（${S.hunters[hu.hunt.leader].name}のパーティ）` : hu.hunt.party?.length > 1 ? `（${hu.hunt.party.length}人パーティ）` : '';
  return {go:`🚶 ${m.name}のすみかへ移動中`, hunt:`⚔️ ${m.name}と戦闘中！`, back:`🏃 村へ帰還中`}[ph.name] + who;
}
function viewHunt() {
  let h = `<div class="scene"><canvas id="worldmap"></canvas></div><div class="sub center">地域をタップで派遣先の詳細。小屋をタップで報告を受け取る</div><h2>狩人たち</h2>`;
  S.hunters.forEach((hu,i) => {
    h += `<div class="card"><div class="row"><div class="grow"><b>${hu.name}</b> <span class="tag">Lv${hu.lv}</span><span class="tag">武器+${hu.wp}</span><span class="tag">火力${Math.round(power(hu,'none'))}</span>
      <div class="bar"><i style="width:${hu.xp/needXp(hu.lv)*100}%;background:var(--acc)"></i></div></div></div>`;
    if (hu.done) h += `<button class="btn pri" style="width:100%;margin-top:8px" data-act="claim" data-i="${i}">📜 帰還報告を見る</button>`;
    else if (hu.hunt) { const m = mon(hu.hunt.mon);
      h += `<div class="row" style="margin-top:8px">${monIcon(m.id, 32)}<div class="grow"><span data-status="${i}">${huntStatus(hu)}</span>${hu.hunt.meal?' '+MEALS[hu.hunt.meal].emoji:''}</div><span class="small" data-left="${hu.hunt.end}"></span></div>${bar(hu.hunt.start, hu.hunt.end)}`; }
    else h += `<button class="btn pri" style="width:100%;margin-top:8px" data-act="dispatch" data-i="${i}">派遣する</button>`;
    h += `</div>`;
  });
  if (S.hunters.filter(x => x.done).length > 1) h += `<button class="btn" data-act="claimAll">まとめて受け取る</button>`;
  h += `<h2>ログ</h2><div class="log card">${S.log.length ? S.log.map(l=>`<div>${l}</div>`).join('') : '<span class="sub">まだ狩りに出ていません</span>'}</div>`;
  return h;
}
function viewForge() {
  let h = `<h2>🔨 武器を鍛える（狩人ごと。+5ごとにレア素材が必要）</h2>`;
  S.hunters.forEach((hu,i) => {
    const c = forgeCost(hu);
    h += `<div class="card"><div class="row"><div class="grow"><b>${hu.name}</b> 武器+${hu.wp} → +${hu.wp+1}<div class="sub">火力 ${Math.round(power(hu,'none'))} → ${Math.round(power({...hu,wp:hu.wp+1},'none'))}</div>
      <div class="small"><span class="${S.zeny>=c.zeny?'good':'bad'}">💰${fmt(c.zeny)}</span> ${Object.entries(c.need).map(([k,n])=>`<span class="${inv(k)>=n?'good':'bad'}">${ITEMS[k].emoji}${ITEMS[k].name}${inv(k)}/${n}</span>`).join(' ')}</div></div>
      <button class="btn pri" data-act="forge" data-i="${i}" ${canPay(c)?'':'disabled'}>鍛える</button></div></div>`;
  });
  h += `<h2>🏠 村の施設</h2>`;
  for (const u of UPS) {
    const l = S.up[u.id], done = l >= u.max, c = done ? null : u.cost(l);
    const needTxt = c ? Object.entries(c.need || {}).map(([k,n]) => `<span class="${inv(k)>=n?'good':'bad'}">${ITEMS[k].emoji}${inv(k)}/${n}</span>`).join(' ') : '';
    h += `<div class="card row"><div class="grow">${u.n} <span class="tag">${l}/${u.max}</span><div class="sub">${u.id==='mine'?`いま：${MINE_NAMES[l]}　`:''}${u.d}</div>${needTxt?`<div class="small">${needTxt}</div>`:''}</div>
      <button class="btn" data-act="up" data-id="${u.id}" ${(!done && canPay(c))?'':'disabled'}>${done?'完了':'💰'+fmt(c.zeny)}</button></div>`;
  }
  return h;
}
function viewDex() {
  let h = `<h2>📖 モンスター図鑑</h2>`;
  MONS.forEach((m, i) => {
    const d = S.dex[m.id];
    if (!unlocked(m)) {
      const prev = MONS[i-1], left = UNLOCK_KILLS - (S.dex[prev.id]?.n || 0);
      h += `<div class="card sub">❓ ？？？（${unlocked(prev) ? `${prev.name}をあと${left}回討伐で解放` : 'まだ見ぬ大物'}）</div>`; return;
    }
    h += `<div class="card"><div class="row">${monIcon(m.id, 48)}<div class="grow"><b>${m.name}</b> <span class="tag">必要火力${m.req}</span><span class="tag">経験値はLv${m.cap}まで</span>
      <div class="sub">討伐 ${d?.n||0} ／ 失敗 ${d?.fail||0} ／ 👑 ${d?.crown||0} ／ 💎 ${d?.rare||0}　💎確定まで あと${PITY - (d?.dry||0)}回</div></div></div>
      <div class="inv" style="margin-top:6px">${['c','u','r'].map(k=>itemChip(m.id+'_'+k, inv(m.id+'_'+k))).join('')}</div></div>`;
  });
  const got = SOUVENIRS.filter(x => S.souv[x.id]).length;
  h += `<h2>🎁 おみやげ（${got}/${SOUVENIRS.length}）</h2><div class="souv">` + SOUVENIRS.map(x => S.souv[x.id]
    ? `<button class="sv" data-act="souv" data-id="${x.id}">${x.emoji}<small>${x.name}</small></button>`
    : `<div class="sv dim">❔<small>？？？</small></div>`).join('') + `</div>`;
  return h;
}
function viewSet() {
  const mealBtns = ['none','bento','nabe','feast'].map(k => `<button class="btn ${S.mealPref===k?'on':''}" data-act="meal" data-id="${k}">${MEALS[k].emoji||''} ${MEALS[k].name}</button>`).join('');
  let h = `<h2>出発時に使う料理（在庫があれば自動で消費）</h2><div class="seg">${mealBtns}</div>`;
  const C = Sound.cfg;
  h += `<h2>🎵 サウンド</h2><div class="seg"><button class="btn ${C.bgm?'on':''}" data-act="snd" data-k="bgm">BGM ${C.bgm?'ON':'OFF'}</button><button class="btn ${C.sfx?'on':''}" data-act="snd" data-k="sfx">効果音 ${C.sfx?'ON':'OFF'}</button></div>
  <div class="row" style="margin-top:6px"><span class="small">音量</span><input id="vol" class="grow" type="range" min="0" max="1" step="0.05" value="${C.vol}"></div>`;
  if (S.up.repeat) h += `<h2>自動再派遣</h2><div class="seg"><button class="btn ${S.repeatOn?'on':''}" data-act="repeat">${S.repeatOn?'ON':'OFF'}</button></div>`;
  h += `<h2>放置の上限</h2><div class="card small">アプリを閉じていても最大 ${capMs()/3600e3} 時間分まで進みます。</div>
  <h2>セーブデータ（この端末のブラウザ内に保存）</h2>
  <div class="seg"><button class="btn" data-act="export">書き出し（コピー）</button><button class="btn" data-act="import">読み込み</button><button class="btn" data-act="reset" style="color:var(--ng)">最初から</button></div>
  <textarea id="io" placeholder="書き出し／読み込み用"></textarea>
  <div class="sub" style="margin-top:8px">機種変更やバックアップは「書き出し」の文字列を保存し、新しい端末で貼り付けて「読み込み」。<br>iPhoneはホーム画面に追加して遊ぶと、データが消えにくくなります。</div>`;
  return h;
}
function renderHeader() {
  $('#zeny').textContent = '💰 ' + fmt(S.zeny);
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  const n = S.hunters.filter(h => h.done).length, b = $('#badge'); b.hidden = !n; b.textContent = n;
  const q = (S.board?.quests || []).filter(questReady).length, bv = $('#badgeV'); bv.hidden = !q; bv.textContent = q;
}
function render() {
  renderHeader();
  const f = {village:viewVillage, hunt:viewHunt, forge:viewForge, dex:viewDex, set:viewSet}[tab];
  const y = window.scrollY; $('#view').innerHTML = f(); window.scrollTo(0, y);
  Scenes.mount();
  updateBars();
}
// 時間経過による再描画。指が触れている間は遅らせ、設定タブでは入力欄を守るため本体を描き直さない
let pointerDown = false, pendingRender = false;
function requestRender() {
  if (pointerDown) { pendingRender = true; return; }
  if (tab === 'set') renderHeader(); else render();
}
document.addEventListener('pointerdown', () => { pointerDown = true; }, true);
const release = () => { pointerDown = false; if (pendingRender) { pendingRender = false; setTimeout(requestRender, 60); } };
document.addEventListener('pointerup', release, true);
document.addEventListener('pointercancel', release, true);

function updateBars() {
  const t = now();
  document.querySelectorAll('.bar i[data-s]').forEach(i => {
    const s = +i.dataset.s, e = +i.dataset.e; i.style.width = Math.min(100, Math.max(0, (t-s)/(e-s)*100)) + '%';
  });
  document.querySelectorAll('[data-left]').forEach(el => el.textContent = mmss(+el.dataset.left - t));
  document.querySelectorAll('[data-status]').forEach(el => { const h = S.hunters[+el.dataset.status]; if (h?.hunt) el.textContent = huntStatus(h); });
}

// ================= 演出 =================
function toast(msg, gold) { const d = document.createElement('div'); d.className = 'toast' + (gold?' gold':''); d.textContent = msg; $('#toasts').append(d); setTimeout(() => d.remove(), 3100); }
function openModal(html) { $('#sheet').innerHTML = html; $('#modal').hidden = false; countUp(); }
function closeModal() { $('#modal').hidden = true; }
const modalOpen = () => !$('#modal').hidden;
function countUp() {
  document.querySelectorAll('#sheet [data-count]').forEach(el => {
    const to = +el.dataset.count, t0 = performance.now(), dur = Math.min(1200, 300 + to / 20);
    const step = t => { const k = Math.min(1, (t - t0) / dur); el.textContent = fmt(Math.round(to * (1 - Math.pow(1-k, 3)))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}
// 素材はコモン→アンコモン→レアの順に、レアほど間をあけて出す
function lootHtml(items, start) {
  let d = start;
  return Object.entries(items).sort((a,b) => ITEMS[a[0]].rank - ITEMS[b[0]].rank).map(([k,n]) => {
    const it = ITEMS[k]; d += it.rare ? .6 : .15;
    return `<div class="loot ${it.rare?'rarebox':''}" style="animation-delay:${d.toFixed(2)}s">${it.emoji} ${it.name} ×${n}</div>`;
  }).join('');
}
const delayed = (html, s, cls='') => `<div class="loot ${cls}" style="animation-delay:${s.toFixed(2)}s">${html}</div>`;
function showResultModal(r) {
  const m = mon(r.mon);
  if ((r.rare || r.crown) && navigator.vibrate) navigator.vibrate([60,40,120]);
  const n = Object.keys(r.items).length, end = .4 + n * .2 + (r.rare ? .6 : 0);
  const sv = r.souv && SOUVENIRS.find(x => x.id === r.souv);
  Sound.sfx(r.ok ? 'ok' : 'fail'); if (r.rare || r.crown || r.unlock) setTimeout(() => Sound.sfx('rare'), 700);
  openModal(`<div class="reveal"><div class="big">${monIcon(m.id, 96, 'bob')}</div><h3>${r.hunter}の報告：${m.name}を${r.ok?'討伐！':'仕留め損ねた…'}</h3>
    <div class="sub">「${r.note}」</div>
    <div class="gold big2">+<span data-count="${r.zeny}">0</span> 💰</div>
    ${r.first?delayed('🎉 初討伐ボーナス ×3！', .3, 'gold'):''}
    ${lootHtml(r.items, .3)}
    ${r.crown?delayed('👑 金冠サイズ！', end, 'crown'):''}
    ${r.rare?delayed('✨ レア素材ゲット！ ✨', end + .2, 'rarebox'):''}
    ${sv?delayed(`🎁 おみやげ：${sv.emoji} ${sv.name}${r.souvNew?' <span class="new">NEW!</span>':''}<div class="sub">${sv.text}</div>`, end + .4):''}
    ${r.unlock?delayed(`🔓 新しい狩り場が解放：${monIcon(r.unlock, 32)} ${mon(r.unlock).name}`, end + .6, 'gold'):''}
    <button class="btn pri" style="margin-top:14px;width:100%" data-act="close">OK</button></div>`);
}
function showReportModal(rep, title) {
  if (rep.hunts) Sound.sfx(rep.rares || rep.crowns || rep.unlocks.length ? 'rare' : 'ok');
  const n = Object.keys(rep.items).length;
  let d = .5 + n * .15 + (rep.rares ? .6 : 0);
  const next = () => (d += .35);
  const souvs = [...new Set(rep.souv)].map(id => SOUVENIRS.find(x => x.id === id));
  openModal(`<div class="reveal"><h3>${title}</h3>
    ${rep.hunts?`<div>🗡️ 狩猟 ${rep.hunts}回（成功 ${rep.ok}）</div><div class="gold big2">+<span data-count="${rep.zeny}">0</span> 💰</div>`:''}
    ${Object.keys(rep.crops).length?delayed(`🌾 ${Object.entries(rep.crops).map(([k,n])=>CROPS[k].emoji+'×'+n).join(' ')}`, .3):''}
    ${Object.keys(rep.gathered).length?delayed(`⛏️ ${Object.entries(rep.gathered).map(([k,n])=>ITEMS[k].emoji+'×'+n).join(' ')}`, .3):''}
    ${lootHtml(rep.items, .3)}
    ${rep.lv.length?delayed(`⬆️ ${rep.lv.join('、')}`, next(), 'good'):''}
    ${rep.crowns?delayed(`👑 金冠 ×${rep.crowns}`, next(), 'crown'):''}
    ${rep.rares?delayed(`✨ レア素材 ×${rep.rares}！`, next(), 'rarebox'):''}
    ${rep.first.length?delayed(`🎉 初討伐：${rep.first.map(i=>mon(i).name).join('、')}`, next(), 'gold'):''}
    ${rep.unlocks.length?delayed(`🔓 解放：${rep.unlocks.map(i=>mon(i).emoji+' '+mon(i).name).join('、')}`, next(), 'gold'):''}
    ${souvs.length?delayed(`🎁 おみやげ：${souvs.map(s=>s.emoji+s.name).join('、')}`, next()):''}
    <button class="btn pri" style="margin-top:14px;width:100%" data-act="close">受け取る</button></div>`);
}
// 起動中に届いた結果: 普通の結果はトースト（最大3件）、特別な結果は1件だけ演出つきで見せる
function announceLive(rep) {
  if (!rep.live.length) { for (const l of rep.lv) toast('⬆️ レベルアップ！ ' + l, true); return; }
  const special = rep.live.filter(r => r.first || r.unlock || r.crown || r.rare || r.souvNew);
  const shown = special.length && !modalOpen() ? special[special.length-1] : null;
  if (shown) showResultModal(shown);
  const normal = rep.live.filter(r => r !== shown);
  normal.slice(0, 3).forEach(r => toast(`${mon(r.mon).emoji} ${r.hunter} ${r.ok?'討伐':'失敗'} +${r.zeny}💰${r.crown?' 👑':''}${r.rare?' 💎':''}`, r.rare || r.crown));
  if (normal.length > 3) toast(`ほか ${normal.length - 3} 件の帰還報告`);
  for (const l of rep.lv) toast('⬆️ レベルアップ！ ' + l, true);
  if (rep.lv.length) Sound.sfx('level');
}

// ================= 操作 =================
const membersOf = (r, i) => (r.party || [i]).map(j => S.hunters[j]).filter(Boolean);
function claim(i) {
  const h = S.hunters[i]; if (!h?.done) return;
  const r = h.done; h.done = null; applyRes(r, membersOf(r, i), newReport()); save(); render(); showResultModal(r);
}
function plantModal(i) {
  const p = S.plots[i];
  openModal(`<h3>${p.crop ? '植え替え（育成はやり直し）' : '何を植える？'}</h3>` + Object.entries(CROPS).map(([k,c]) =>
    `<div class="card row"><div class="grow">${c.emoji} ${c.name}${p.crop===k?' <span class="tag">いま植えている</span>':''}<div class="sub">${Math.round(growMs(k)/1000)}秒 → ×${c.yield}</div></div>
     <button class="btn pri" data-act="plantDo" data-i="${i}" data-id="${k}" ${p.crop===k?'disabled':''}>植える</button></div>`).join('') +
    `<button class="btn" style="width:100%" data-act="close">やめる</button>`);
}
function harvest(i) {
  const p = S.plots[i];
  if (!p.crop || S.up.auto || now() - p.at < growMs(p.crop)) return false;
  addInv(p.crop, CROPS[p.crop].yield); p.at = now(); p.ready = false; return true;
}
// 派遣の編成画面。draft.members: 連れていく狩人（先頭がリーダー）、draft.mon: 地図から選んだ地域
let draft = {members: [], mon: null};
const idleHunters = () => S.hunters.map((h,i) => ({h,i})).filter(o => !o.h.hunt && !o.h.done);
const pctClass = p => p >= 75 ? 'good' : p >= 50 ? 'gold' : 'bad';
function partyPicker() {
  const idle = idleHunters();
  return `<div class="sub">パーティ（最大${PARTY_MAX}人。組むと成功率↑、報酬は1回分を山分け）</div><div class="seg" style="margin:4px 0 8px">` +
    idle.map(o => `<button class="btn ${draft.members.includes(o.i)?'on':''}" data-act="pt" data-i="${o.i}">${draft.members.includes(o.i)?'✔ ':''}${o.h.name} <span class="small">火力${Math.round(power(o.h,'none'))}</span></button>`).join('') + `</div>`;
}
function dispatchModal() {
  draft.members = draft.members.filter(i => !S.hunters[i]?.hunt && !S.hunters[i]?.done);
  if (!draft.members.length) { const o = idleHunters()[0]; if (!o) { closeModal(); toast('待機中の狩人がいません'); return; } draft.members = [o.i]; }
  const hs = draft.members.map(i => S.hunters[i]), meal = S.mealPref !== 'none' && inv(S.mealPref) > 0 ? S.mealPref : 'none';
  const n = hs.length, names = hs.map(h => h.name).join('・');
  const row = m => { const p = Math.round(chanceP(hs, m, meal) * 100), noXp = hs.every(h => h.lv >= m.cap);
    return `<div class="card row">${monIcon(m.id, 40)}<div class="grow"><b>${m.name}</b> <span class="tag">必要${m.req}</span><div class="sub">所要 ${mmss(m.dur*1000)} ／ 成功率 <span class="${pctClass(p)}">${p}%</span> ／ 約${fmt(m.zeny*(1+.3*(n-1)))}💰${noXp?' ／ 経験値なし':''}</div></div><button class="btn pri" data-act="go" data-id="${m.id}">出発</button></div>`; };
  let h;
  if (draft.mon) {
    const m = mon(draft.mon), there = S.hunters.filter(x => x.hunt?.mon === m.id);
    h = `<div class="reveal">${monIcon(m.id, 80, 'bob')}<h3>${m.name}のすみか</h3>${there.length ? `<div class="small">いま ${there.map(x => x.name).join('、')} が向かっています</div>` : ''}</div>` + partyPicker() + row(m);
  } else {
    const locked = MONS.find(m => !unlocked(m));
    h = `<h3>${names}を派遣</h3>` + partyPicker() + MONS.filter(unlocked).map(row).join('') +
      (locked ? `<div class="card sub">❓ ？？？ … ${MONS[MONS.indexOf(locked)-1].name}をあと${UNLOCK_KILLS - (S.dex[MONS[MONS.indexOf(locked)-1].id]?.n||0)}回討伐で解放</div>` : '');
  }
  h += `<div class="sub">火力合計 ${Math.round(partyPower(hs, meal))}${n > 1 ? `（${n}人パーティ：合計×${(1-.1*(n-1)).toFixed(1)}）` : ''}${meal !== 'none' ? ` ／ ${MEALS[meal].emoji} ${MEALS[meal].name}を持たせます` : ''}</div>
    <button class="btn" style="width:100%;margin-top:8px" data-act="close">やめる</button>`;
  openModal(h);
}
function regionModal(id) { draft = {members: draft.members, mon: id}; dispatchModal(); }
// 風景・地図のタップ
function sceneTap(hit) {
  Sound.sfx('tap');
  if (hit.act === 'node') {
    const n = S.nodes[hit.i];
    if (S.up.gather) { toast('採集係が自動で集めています'); return; }
    const got = gatherNode(hit.i);
    if (!got) { toast(`${NODES[n.type].name}はまだ回復中（あと${mmss(nodeRegen(n) - (now() - n.at))}）`); return; }
    Sound.sfx(n.type === 'rock' ? 'forge' : 'pop'); if (got.gem) Sound.sfx('rare');
    Scenes.floaty(hit, Object.entries(got).map(([k,v]) => ITEMS[k].emoji + v).join(' '));
    save(); render(); return;
  }
  if (hit.act === 'plot') { const r = actions.plot({dataset:{i:hit.i}}); save(); if (r !== false) render(); return; }
  if (hit.act === 'claim') { claim(hit.i); return; }
  if (hit.act === 'dispatch') { actions.dispatch({dataset:{i:hit.i}}); return; }
  if (hit.act === 'region') { regionModal(hit.id); return; }
  if (hit.act === 'home') { const i = S.hunters.findIndex(h => h.done); if (i >= 0) claim(i); else toast('報告待ちの狩人はいません'); }
}
const actions = {
  close: closeModal,
  plot(el) {
    const i = +el.dataset.i;
    if (harvest(i)) { const c = CROPS[S.plots[i].crop]; toast(`${c.emoji} ×${c.yield}`); Sound.sfx('pop'); return; }
    plantModal(i);
  },
  plantDo(el) { const p = S.plots[+el.dataset.i]; p.crop = el.dataset.id; p.at = now(); p.ready = false; S.lastCrop = p.crop; closeModal(); },
  plantAll() { for (const p of S.plots) if (!p.crop) { p.crop = S.lastCrop; p.at = now(); p.ready = false; } },
  harvestAll() {
    const got = {};
    S.plots.forEach((p,i) => { const c = p.crop; if (harvest(i)) got[c] = (got[c]||0) + CROPS[c].yield; });
    if (Object.keys(got).length) { toast(Object.entries(got).map(([k,n]) => CROPS[k].emoji+'×'+n).join(' ')); Sound.sfx('pop'); }
  },
  cook(el) {
    const id = el.dataset.id, m = MEALS[id]; let made = 0;
    while (made < +el.dataset.n && mealCan(id)) { for (const [k,n] of Object.entries(m.cost)) addInv(k,-n); addInv(id, 1); made++; }
    if (made) toast(`${m.emoji} ${m.name}を${made}つ作った`);
  },
  sellSurplus() {
    let g = 0;
    for (const [k,n] of Object.entries({...S.inv})) { const it = ITEMS[k]; if (!it.val || it.rare) continue; const sell = n - 20; if (sell > 0) { addInv(k,-sell); g += sell * it.val; } }
    S.zeny += g; toast(g ? `+${g}💰 で売却` : '売る余りはありません'); if (g) Sound.sfx('coin');
  },
  dispatch(el) {
    const i = +el.dataset.i, h = S.hunters[i];
    if (!h || h.hunt || h.done) return;
    draft = {members: [i], mon: null}; dispatchModal(); return false;
  },
  pt(el) {   // パーティの出入り
    const i = +el.dataset.i, k = draft.members.indexOf(i);
    if (k >= 0) { if (draft.members.length > 1) draft.members.splice(k, 1); }
    else if (draft.members.length < PARTY_MAX) draft.members.push(i);
    else toast(`パーティは${PARTY_MAX}人までです`);
    dispatchModal(); return false;
  },
  go(el) {
    const m = mon(el.dataset.id), hs = draft.members.map(i => S.hunters[i]);
    if (!m || !unlocked(m) || !hs.length || hs.some(h => !h || h.hunt || h.done)) return;
    startHunt(hs[0], m.id, now(), [...draft.members]); closeModal();
    toast(`${hs.map(h => h.name).join('・')}が${m.name}のすみかへ出発！`);
    draft = {members: [], mon: null};
  },
  claim(el) { claim(+el.dataset.i); return false; },
  claimAll() {
    const rep = newReport(); S.hunters.forEach((h, i) => { if (h.done) { const r = h.done; h.done = null; applyRes(r, membersOf(r, i), rep); } });
    save(); render(); if (rep.hunts) showReportModal(rep, '帰還報告');
    return false;
  },
  quest(el) {
    const q = S.board?.quests[+el.dataset.i]; if (!q || !questReady(q)) return;
    if (q.type === 'deliver') addInv(q.item, -q.n);
    q.done = true; S.zeny += q.zeny;
    for (const [k,n] of Object.entries(q.reward)) addInv(k, n);
    toast(`📋 依頼達成！ ${rewardText(q)}`, true); Sound.sfx('quest');
    if (Object.keys(q.reward).some(k => ITEMS[k].rare) && navigator.vibrate) navigator.vibrate([60,40,120]);
  },
  forge(el) { const h = S.hunters[+el.dataset.i], c = forgeCost(h); if (!canPay(c)) return; pay(c); h.wp++; toast(`🔨 ${h.name}の武器が+${h.wp}に！`, true); Sound.sfx('forge'); if (navigator.vibrate) navigator.vibrate(40); },
  up(el) {
    const u = UPS.find(x => x.id === el.dataset.id), l = S.up[u.id]; if (!u || l >= u.max) return;
    const c = u.cost(l); if (!canPay(c)) return;
    pay(c); S.up[u.id]++;
    if (u.id === 'plots') S.plots.push({crop:null, at:0});
    if (u.id === 'hire') S.hunters.push(newHunter(S.hunters.length, Math.max(0, Math.max(...S.hunters.map(h => h.wp)) - 3)));
    if (u.id === 'gather') S.nodes.forEach(n => { if (nodeReady(n)) { for (const [k,v] of Object.entries(gatherRoll(n.type))) addInv(k, v); n.at = now(); } });
    if (u.id === 'auto') S.plots.forEach((p,i) => { if (p.crop && now() - p.at >= growMs(p.crop)) { addInv(p.crop, CROPS[p.crop].yield); p.at = now(); } });
    toast('✅ ' + u.n + ' を強化', true); Sound.sfx('coin');
  },
  souv(el) { const x = SOUVENIRS.find(s => s.id === el.dataset.id); openModal(`<div class="reveal"><div class="big">${x.emoji}</div><h3>${x.name}</h3><div class="sub">${x.text}</div><div class="sub">これまでに ${S.souv[x.id]} 個</div><button class="btn pri" style="margin-top:14px;width:100%" data-act="close">とじる</button></div>`); return false; },
  meal(el) { S.mealPref = el.dataset.id; },
  snd(el) { Sound.set(el.dataset.k, !Sound.cfg[el.dataset.k]); },
  repeat() { S.repeatOn = !S.repeatOn; },
  export() {
    const txt = btoa(unescape(encodeURIComponent(JSON.stringify(S))));
    $('#io').value = txt; $('#io').select();
    if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast('コピーしました'), () => toast('上の文字列をコピーしてください'));
    else toast('上の文字列をコピーしてください');
    return false;   // 再描画すると欄が消えるので描き直さない
  },
  import() {
    try {
      const o = normalize(JSON.parse(decodeURIComponent(escape(atob($('#io').value.trim())))));
      o.lastSeen = now(); S = o; save(); toast('読み込みました', true);
    } catch(e) { toast('読み込み失敗：文字列を確認してください'); return false; }
  },
  reset() { if (confirm('本当に最初からやり直しますか？')) { S = fresh(); ensureBoard(); save(); tab = 'village'; } },
};
document.addEventListener('click', e => {
  const t = e.target.closest('[data-tab],[data-act]'); if (!t || t.disabled) return;
  if (t.dataset.tab) { tab = t.dataset.tab; Sound.scene(tab); Sound.sfx('tap'); render(); window.scrollTo(0, 0); return; }
  const f = actions[t.dataset.act];
  if (f) { if (!['claim','forge','quest','up','sellSurplus'].includes(t.dataset.act)) Sound.sfx('tap'); const r = f(t); save(); if (r !== false) render(); }
});

document.addEventListener('input', e => { if (e.target.id === 'vol') Sound.set('vol', +e.target.value); });
window.Game = {get S() { return S; }, MONS, CROPS, NODES, growMs, unlocked, sceneTap};

// ================= 起動 =================
S = load();
catchUp();
if (bootMsg) toast(bootMsg);
setInterval(() => {
  const t = now();
  if (t - S.lastSeen > 10000) { catchUp(); return; }   // スリープ復帰などで止まっていた: 上限つきで処理
  const rep = newReport();
  const changed = tick(t, rep);
  S.lastSeen = t;
  if (S.board?.day !== today()) { ensureBoard(); requestRender(); }
  if (changed) { announceLive(rep); requestRender(); save(); } else updateBars();
}, 500);
setInterval(save, 5000);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); else catchUp(); });
window.addEventListener('pagehide', save);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
