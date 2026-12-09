'use strict';
(() => {
const SAVE_KEY = 'mattari-hunt-save-v1';
const CROPS = {
  herb:  {name:'薬草', emoji:'🌿', sec:45,  yield:2, val:3},
  honey: {name:'はちみつ', emoji:'🍯', sec:120, yield:1, val:12},
  berry: {name:'スパイスベリー', emoji:'🫐', sec:300, yield:1, val:30},
};
const MEALS = {
  none:  {name:'なし', bonus:0},
  bento: {name:'狩人弁当', emoji:'🍱', bonus:.25, cost:{herb:2, honey:1}},
  feast: {name:'ごちそう', emoji:'🍖', bonus:.6,  cost:{herb:2, honey:1, berry:1}},
};
// ★バランス調整はこの表で: req=必要火力 dur=秒 zeny=報酬
const MONS = [
  {id:'boar',  name:'モスボア',       emoji:'🐗', req:10,  dur:20,  zeny:30,   xp:6,  mats:['苔の毛皮','太い牙','翠の牙玉']},
  {id:'sand',  name:'サンドガル',     emoji:'🐊', req:20,  dur:45,  zeny:70,   xp:12, mats:['砂鱗','鋭い爪','黄金の鱗']},
  {id:'frost', name:'フロストファング',emoji:'🐺', req:40,  dur:90,  zeny:160,  xp:24, mats:['氷の毛皮','霜の牙','蒼氷の核']},
  {id:'ember', name:'エンバーラ',     emoji:'🦎', req:80,  dur:180, zeny:380,  xp:48, mats:['熱殻','火炎袋','紅蓮の宝珠']},
  {id:'volt',  name:'ライジング',     emoji:'🐉', req:160, dur:360, zeny:900,  xp:96, mats:['雷鱗','雷角','轟雷の逆鱗']},
  {id:'star',  name:'星喰らい',       emoji:'🌌', req:400, dur:900, zeny:2600, xp:240,mats:['星屑','星骨','天の欠片']},
];
const ITEMS = {};
for (const m of MONS) ['c','u','r'].forEach((k,i)=>{
  ITEMS[m.id+'_'+k] = {name:m.mats[i], emoji:['🟤','🔷','💎'][i], rare:i===2, val:Math.round(m.zeny*[.12,.5,3][i])};
});
for (const [id,c] of Object.entries(CROPS)) ITEMS[id] = {name:c.name, emoji:c.emoji, val:c.val};
ITEMS.bento = {name:'狩人弁当', emoji:'🍱', val:0}; ITEMS.feast = {name:'ごちそう', emoji:'🍖', val:0};
const NAMES = ['アオバ','ソラ','ミナト','カエデ','ヒスイ'];
const TABS = ['village','hunt','forge','dex','set'];

let S = null, tab = 'village';
const $ = s => document.querySelector(s);
const now = () => Date.now();

function fresh() {
  return {v:1, zeny:50, inv:{herb:4, honey:1, bento:1}, plots:[{crop:null,at:0},{crop:null,at:0},{crop:null,at:0}],
    hunters:[{name:NAMES[0], lv:1, xp:0, wp:0, hunt:null, done:null}],
    up:{plots:0,fert:0,hire:0,cap:0,auto:0,repeat:0}, dex:{}, mealPref:'none', repeatOn:true,
    lastCrop:'herb', lastSeen:now(), log:[]};
}
function load() {
  try { const t = localStorage.getItem(SAVE_KEY); if (t) return JSON.parse(t); } catch(e){}
  return fresh();
}
function save() { S.lastSeen = now(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch(e){} }

const inv = id => S.inv[id] || 0;
const addInv = (id,n) => { S.inv[id] = (S.inv[id]||0) + n; if (S.inv[id] <= 0) delete S.inv[id]; };
const fmt = n => n >= 1e6 ? (n/1e6).toFixed(1)+'M' : n >= 1e4 ? (n/1e3).toFixed(1)+'k' : String(Math.floor(n));
const mmss = ms => { const s = Math.max(0, Math.ceil(ms/1000)); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); };
const mon = id => MONS.find(m => m.id === id);
const capMs = () => [2,4,8,12][S.up.cap] * 3600e3;
const growMs = crop => CROPS[crop].sec * 1000 * Math.pow(.9, S.up.fert);
const needXp = lv => Math.round(15 * Math.pow(1.35, lv-1));
const power = (h, meal) => 10 * Math.pow(1.3, h.wp) * (1 + .06*(h.lv-1)) * (1 + (MEALS[meal]?.bonus || 0));
const chance = (h, m, meal) => Math.min(.97, Math.max(.1, .3 + .45 * power(h,meal) / m.req));
const unlocked = m => { const i = MONS.indexOf(m); return i === 0 || (S.dex[MONS[i-1].id]?.n > 0); };
const forgeCost = h => {
  const L = h.wp, t = Math.min(Math.floor(L/2), 5), mid = MONS[t].id;
  const need = {}; need[mid+'_c'] = 2 + L; if (L % 2 === 1) need[mid+'_u'] = 1;
  return {zeny: Math.round(40 * Math.pow(1.55, L)), need};
};
const canPay = c => S.zeny >= c.zeny && Object.entries(c.need||{}).every(([k,n]) => inv(k) >= n);
const pay = c => { S.zeny -= c.zeny; for (const [k,n] of Object.entries(c.need||{})) addInv(k,-n); };

// ---------- ゲーム進行 ----------
function newReport() { return {hunts:0, ok:0, zeny:0, items:{}, crowns:0, rares:[], crops:{}, lv:[], lvMap:{}, first:[], live:[]}; }

function startHunt(h, monId, startAt) {
  const m = mon(monId); let meal = null;
  const pref = S.mealPref;
  if (pref !== 'none' && inv(pref) > 0) { addInv(pref, -1); meal = pref; }
  h.hunt = {mon:monId, start:startAt, end:startAt + m.dur*1000, meal};
}
function roll(h) {
  const hu = h.hunt, m = mon(hu.mon);
  const firstEver = !Object.values(S.dex).some(d => d.n || d.fail);
  const ok = firstEver || Math.random() < chance(h, m, hu.meal);
  const r = {hunter:h.name, mon:m.id, ok, zeny:0, items:{}, crown:false, rare:false, first:false, xp:0};
  if (!ok) { r.zeny = Math.round(m.zeny*.2); r.xp = Math.ceil(m.xp/3); return r; }
  r.crown = Math.random() < .06;
  r.zeny = Math.round(m.zeny * (.85 + Math.random()*.3) * (r.crown ? 2 : 1));
  // 格下狩り: そのモンスターの適正Lvを超えると経験値はほぼ入らない
  const cap = [6,10,14,18,22,99][MONS.indexOf(m)];
  r.xp = h.lv >= cap ? 0 : Math.max(1, Math.round(m.xp * Math.min(1, 1.2 * m.req / power(h, 'none'))));
  const add = (k,n) => r.items[m.id+'_'+k] = (r.items[m.id+'_'+k]||0) + n;
  add('c', 1 + Math.floor(Math.random()*3));
  if (Math.random() < .35) add('u', 1);
  if (Math.random() < (r.crown ? .15 : .06)) { add('r', 1); r.rare = true; }
  if (r.crown) add('c', 2);
  if (!(S.dex[m.id]?.n > 0)) { r.first = true; r.zeny *= 3; }
  return r;
}
function applyRes(r, h, rep) {
  S.zeny += r.zeny; rep.zeny += r.zeny; rep.hunts++;
  for (const [k,n] of Object.entries(r.items)) { addInv(k,n); rep.items[k] = (rep.items[k]||0) + n; }
  const d = S.dex[r.mon] = S.dex[r.mon] || {n:0, crown:0, rare:0, fail:0};
  if (r.ok) { d.n++; rep.ok++; } else d.fail++;
  if (r.crown) { d.crown++; rep.crowns++; }
  if (r.rare) { d.rare++; rep.rares.push(Object.keys(r.items).find(k => ITEMS[k].rare)); }
  if (r.first) rep.first.push(r.mon);
  h.xp += r.xp;
  const lv0 = h.lv;
  while (h.xp >= needXp(h.lv)) { h.xp -= needXp(h.lv); h.lv++; }
  if (h.lv > lv0) { rep.lvMap[h.name] = [rep.lvMap[h.name]?.[0] ?? lv0, h.lv]; rep.lv = Object.entries(rep.lvMap).map(([n,[a,b]]) => `${n} Lv${a}→${b}`); }
  rep.live.push(r);
  S.log.unshift(`${h.name}：${mon(r.mon).emoji}${mon(r.mon).name} ${r.ok ? '討伐' : '失敗'} +${r.zeny}💰${r.crown?' 👑':''}${r.rare?' 💎':''}`);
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
  for (const h of S.hunters) {
    let guard = 0;
    while (h.hunt && h.hunt.end <= t && guard++ < 2000) {
      const r = roll(h), endAt = h.hunt.end, m = h.hunt.mon;
      changed = true;
      if (S.up.repeat && S.repeatOn) { applyRes(r, h, rep); startHunt(h, m, endAt); }
      else { h.done = r; h.hunt = null; }
    }
  }
  return changed;
}
function catchUp(showReport) {
  const t = now(), gap = t - S.lastSeen, cap = capMs();
  if (gap > cap) {                       // 放置上限: 超過分の時間はなかったことにする
    const ex = gap - cap;
    for (const p of S.plots) if (p.crop) p.at += ex;
    for (const h of S.hunters) if (h.hunt) { h.hunt.start += ex; h.hunt.end += ex; }
  }
  const rep = newReport();
  tick(t, rep);
  save();
  if (showReport && gap > 30000 && (rep.hunts || Object.keys(rep.crops).length)) showReportModal(rep, Math.min(gap, cap));
  render();
}

// ---------- 画面 ----------
function itemChip(id, n) { const it = ITEMS[id]; return `<span class="chip ${it.rare?'r':''}">${it.emoji} ${it.name} ×${n}</span>`; }
function bar(s, e) { return `<div class="bar"><i data-s="${s}" data-e="${e}"></i></div>`; }

function viewVillage() {
  const t = now();
  let h = `<h2>畑</h2><div class="grid">`;
  S.plots.forEach((p,i) => {
    if (!p.crop) { h += `<button class="plot" data-act="plant" data-i="${i}">＋</button>`; return; }
    const g = growMs(p.crop), ready = !S.up.auto && t - p.at >= g;
    h += `<button class="plot ${ready?'ready':''}" data-act="harvest" data-i="${i}">${CROPS[p.crop].emoji}${ready ? '' : bar(p.at, p.at + g)}</button>`;
  });
  h += `</div><div class="row" style="margin-top:8px"><button class="btn grow" data-act="plantAll">空きに全部植える</button>${S.up.auto?'':'<button class="btn grow" data-act="harvestAll">全部収穫</button>'}</div>`;
  if (S.up.auto) h += `<div class="sub" style="margin-top:6px">🤖 自動収穫が有効：実ったら自動で倉庫へ</div>`;
  h += `<h2>料理（出発時に自動で1つ使用。設定で選択）</h2>`;
  for (const id of ['bento','feast']) {
    const ml = MEALS[id], ok = Object.entries(ml.cost).every(([k,n]) => inv(k) >= n);
    h += `<div class="card row"><div class="grow">${ml.emoji} ${ml.name} <span class="tag">火力+${ml.bonus*100}%</span><div class="sub">${Object.entries(ml.cost).map(([k,n])=>ITEMS[k].emoji+'×'+n).join(' ')} → 所持 ${inv(id)}</div></div><button class="btn" data-act="cook" data-id="${id}" ${ok?'':'disabled'}>作る</button></div>`;
  }
  h += `<h2>倉庫</h2><div class="inv">` + (Object.keys(S.inv).length ? Object.entries(S.inv).map(([k,n]) => itemChip(k,n)).join('') : '<span class="sub">空っぽ</span>') + `</div>`;
  const sellable = Object.keys(S.inv).filter(k => ITEMS[k].val > 0);
  if (sellable.length) h += `<div style="margin-top:8px"><button class="btn" data-act="sellSurplus">余りを売る（素材は工房用に各20個、作物は20個を残す）</button></div>`;
  return h;
}
function viewHunt() {
  let h = `<h2>狩人たち</h2>`;
  S.hunters.forEach((hu,i) => {
    h += `<div class="card"><div class="row"><div class="grow"><b>${hu.name}</b> <span class="tag">Lv${hu.lv}</span><span class="tag">武器+${hu.wp}</span><span class="tag">火力${Math.round(power(hu,'none'))}</span>
      <div class="bar"><i style="width:${hu.xp/needXp(hu.lv)*100}%;background:var(--acc)"></i></div></div></div>`;
    if (hu.done) h += `<button class="btn pri" style="width:100%;margin-top:8px" data-act="claim" data-i="${i}">📜 帰還報告を見る</button>`;
    else if (hu.hunt) { const m = mon(hu.hunt.mon);
      h += `<div class="row" style="margin-top:8px"><div class="grow">${m.emoji} ${m.name}を狩猟中${hu.hunt.meal?' '+MEALS[hu.hunt.meal].emoji:''}</div><span class="small" data-left="${hu.hunt.end}"></span></div>${bar(hu.hunt.start, hu.hunt.end)}`; }
    else h += `<button class="btn pri" style="width:100%;margin-top:8px" data-act="dispatch" data-i="${i}">派遣する</button>`;
    h += `</div>`;
  });
  if (S.hunters.some(x => x.done)) h += `<button class="btn" data-act="claimAll">まとめて受け取る</button>`;
  h += `<h2>ログ</h2><div class="log card">${S.log.length ? S.log.map(l=>`<div>${l}</div>`).join('') : '<span class="sub">まだ狩りに出ていません</span>'}</div>`;
  return h;
}
function viewForge() {
  let h = `<h2>武器を鍛える（狩人ごと）</h2>`;
  S.hunters.forEach((hu,i) => {
    const c = forgeCost(hu);
    h += `<div class="card"><div class="row"><div class="grow"><b>${hu.name}</b> 武器+${hu.wp} → +${hu.wp+1}<div class="sub">火力 ${Math.round(power(hu,'none'))} → ${Math.round(power({...hu,wp:hu.wp+1},'none'))}</div>
      <div class="small">💰${fmt(c.zeny)} ${Object.entries(c.need).map(([k,n])=>`<span class="${inv(k)>=n?'good':'bad'}">${ITEMS[k].emoji}${ITEMS[k].name}${inv(k)}/${n}</span>`).join(' ')}</div></div>
      <button class="btn pri" data-act="forge" data-i="${i}" ${canPay(c)?'':'disabled'}>鍛える</button></div></div>`;
  });
  h += `<h2>村の施設</h2>`;
  const U = [
    {id:'plots', n:'🌱 畑を広げる', d:'畑 +1マス', max:5, cost:l=>({zeny:Math.round(80*Math.pow(2.2,l))})},
    {id:'fert',  n:'🪱 肥料', d:'成長時間 -10%', max:5, cost:l=>({zeny:Math.round(120*Math.pow(2.4,l))})},
    {id:'auto',  n:'🤖 自動収穫', d:'畑が実ったら自動で収穫', max:1, cost:()=>({zeny:400})},
    {id:'repeat',n:'📋 ギルド事務員', d:'帰還報告の受取と再派遣を自動化', max:1, cost:()=>({zeny:900})},
    {id:'hire',  n:'🧑‍🌾 仲間を雇う', d:'狩人 +1人（最大5人）', max:4, cost:l=>({zeny:Math.round(150*Math.pow(3,l))})},
    {id:'cap',   n:'⏳ 放置の上限', d:'オフライン進行 2h→4h→8h→12h', max:3, cost:l=>({zeny:[300,1500,6000][l]})},
  ];
  for (const u of U) {
    const l = S.up[u.id], done = l >= u.max, c = done ? null : u.cost(l);
    h += `<div class="card row"><div class="grow">${u.n} <span class="tag">${l}/${u.max}</span><div class="sub">${u.d}</div></div>
      <button class="btn" data-act="up" data-id="${u.id}" ${(!done && canPay(c))?'':'disabled'}>${done?'完了':'💰'+fmt(c.zeny)}</button></div>`;
  }
  window.__U = U;
  return h;
}
function viewDex() {
  let h = `<h2>モンスター図鑑</h2>`;
  for (const m of MONS) {
    const d = S.dex[m.id];
    if (!unlocked(m)) { h += `<div class="card sub">❓ ？？？（前のモンスターを討伐で解放）</div>`; continue; }
    h += `<div class="card"><div class="row"><div class="grow">${m.emoji} <b>${m.name}</b> <span class="tag">必要火力${m.req}</span><div class="sub">討伐 ${d?.n||0} ／ 失敗 ${d?.fail||0} ／ 👑 ${d?.crown||0} ／ 💎 ${d?.rare||0}</div></div></div>
      <div class="inv" style="margin-top:6px">${['c','u','r'].map(k=>itemChip(m.id+'_'+k, inv(m.id+'_'+k))).join('')}</div></div>`;
  }
  return h;
}
function viewSet() {
  const mealBtns = ['none','bento','feast'].map(k => `<button class="btn ${S.mealPref===k?'on':''}" data-act="meal" data-id="${k}">${MEALS[k].emoji||''} ${MEALS[k].name}</button>`).join('');
  let h = `<h2>出発時に使う料理（在庫があれば自動で消費）</h2><div class="seg">${mealBtns}</div>`;
  if (S.up.repeat) h += `<h2>自動再派遣</h2><div class="seg"><button class="btn ${S.repeatOn?'on':''}" data-act="repeat">${S.repeatOn?'ON':'OFF'}</button></div>`;
  h += `<h2>放置の上限</h2><div class="card small">アプリを閉じていても最大 ${capMs()/3600e3} 時間分まで進みます。</div>
  <h2>セーブデータ（この端末のブラウザ内に保存）</h2>
  <div class="seg"><button class="btn" data-act="export">書き出し</button><button class="btn" data-act="import">読み込み</button><button class="btn" data-act="reset" style="color:var(--ng)">最初から</button></div>
  <textarea id="io" placeholder="書き出し／読み込み用"></textarea>
  <div class="sub" style="margin-top:8px">機種変更は「書き出し」の文字列を新端末の「読み込み」に貼ってください。</div>`;
  return h;
}
function render() {
  $('#zeny').textContent = '💰 ' + fmt(S.zeny);
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  const n = S.hunters.filter(h => h.done).length, b = $('#badge'); b.hidden = !n; b.textContent = n;
  const f = {village:viewVillage, hunt:viewHunt, forge:viewForge, dex:viewDex, set:viewSet}[tab];
  const y = window.scrollY; $('#view').innerHTML = f(); window.scrollTo(0, y);
  updateBars();
}
function updateBars() {
  const t = now();
  document.querySelectorAll('.bar i[data-s]').forEach(i => {
    const s = +i.dataset.s, e = +i.dataset.e; i.style.width = Math.min(100, Math.max(0, (t-s)/(e-s)*100)) + '%';
  });
  document.querySelectorAll('[data-left]').forEach(el => el.textContent = mmss(+el.dataset.left - t));
}

// ---------- 演出 ----------
function toast(msg, gold) { const d = document.createElement('div'); d.className = 'toast' + (gold?' gold':''); d.textContent = msg; $('#toasts').append(d); setTimeout(() => d.remove(), 3100); }
function openModal(html) { $('#sheet').innerHTML = html; $('#modal').hidden = false; }
function closeModal() { $('#modal').hidden = true; }
function lootHtml(items) { return Object.entries(items).map(([k,n],i) => `<div class="loot ${ITEMS[k].rare?'rarebox':''}" style="animation-delay:${.25+i*.18}s">${ITEMS[k].emoji} ${ITEMS[k].name} ×${n}</div>`).join(''); }
function showResultModal(r) {
  const m = mon(r.mon);
  if (r.rare && navigator.vibrate) navigator.vibrate([60,40,120]);
  openModal(`<div class="reveal"><div class="big">${m.emoji}</div><h3>${r.hunter}の報告：${m.name}を${r.ok?'討伐！':'仕留め損ねた…'}</h3>
    ${r.first?'<div class="gold">🎉 初討伐ボーナス ×3！</div>':''}${r.crown?'<div class="crown">👑 金冠サイズ！</div>':''}
    <div class="gold">+${r.zeny} 💰</div>${lootHtml(r.items)}${r.rare?'<div class="rarebox" style="margin-top:6px">✨ レア素材ゲット！ ✨</div>':''}
    <button class="btn pri" style="margin-top:14px;width:100%" data-act="close">OK</button></div>`);
}
function showReportModal(rep, gap) {
  const h = Math.floor(gap/3600e3), m = Math.floor(gap%3600e3/60e3);
  openModal(`<div class="reveal"><h3>おかえりなさい（${h?h+'時間':''}${m}分）</h3>
    ${rep.hunts?`<div>🗡️ 狩猟 ${rep.hunts}回（成功 ${rep.ok}）　<span class="gold">+${fmt(rep.zeny)} 💰</span></div>`:''}
    ${rep.crowns?`<div class="crown">👑 金冠 ×${rep.crowns}</div>`:''}
    ${rep.first.length?`<div class="gold">🎉 初討伐：${rep.first.map(i=>mon(i).name).join('、')}</div>`:''}
    ${rep.lv.length?`<div class="good">⬆️ ${rep.lv.join('、')}</div>`:''}
    ${Object.keys(rep.crops).length?`<div>🌾 ${Object.entries(rep.crops).map(([k,n])=>CROPS[k].emoji+'×'+n).join(' ')}</div>`:''}
    ${lootHtml(rep.items)}${rep.rares.length?'<div class="rarebox">✨ レア素材を入手！</div>':''}
    <button class="btn pri" style="margin-top:14px;width:100%" data-act="close">受け取る</button></div>`);
}
function announceLive(rep) {
  for (const r of rep.live) {
    const m = mon(r.mon);
    if (r.rare || r.crown || r.first) toast(`${m.emoji} ${r.first?'初討伐！':''}${r.crown?'👑金冠！':''}${r.rare?'💎レア入手！':''}`, true);
    else toast(`${m.emoji} ${r.hunter} ${r.ok?'討伐':'失敗'} +${r.zeny}💰`);
  }
  if (rep.rares.length && navigator.vibrate) navigator.vibrate([60,40,120]);
  for (const l of rep.lv) toast('⬆️ レベルアップ！ ' + l, true);
}

// ---------- 操作 ----------
function claim(i) {
  const h = S.hunters[i]; if (!h.done) return;
  const r = h.done; h.done = null; applyRes(r, h, newReport()); save(); render(); showResultModal(r);
}
const actions = {
  close: closeModal,
  plant(el) {
    const i = +el.dataset.i;
    openModal(`<h3>何を植える？</h3>` + Object.entries(CROPS).map(([k,c]) => `<div class="card row"><div class="grow">${c.emoji} ${c.name}<div class="sub">${Math.round(growMs(k)/1000)}秒 → ×${c.yield}</div></div><button class="btn pri" data-act="plantDo" data-i="${i}" data-id="${k}">植える</button></div>`).join(''));
  },
  plantDo(el) { const p = S.plots[+el.dataset.i]; p.crop = el.dataset.id; p.at = now(); p.ready = false; S.lastCrop = p.crop; closeModal(); },
  plantAll() { for (const p of S.plots) if (!p.crop) { p.crop = S.lastCrop; p.at = now(); p.ready = false; } },
  harvest(el) {
    const p = S.plots[+el.dataset.i]; if (!p.crop) return;
    if (now() - p.at < growMs(p.crop)) return;
    const c = CROPS[p.crop]; addInv(p.crop, c.yield); toast(`${c.emoji} ×${c.yield}`); p.at = now(); p.ready = false;
  },
  harvestAll() { document.querySelectorAll('.plot.ready').forEach(e => actions.harvest(e)); },
  cook(el) { const m = MEALS[el.dataset.id]; for (const [k,n] of Object.entries(m.cost)) addInv(k,-n); addInv(el.dataset.id, 1); toast(m.emoji + ' ' + m.name + 'を作った'); },
  sellSurplus() {
    let g = 0; for (const [k,n] of Object.entries({...S.inv})) { const it = ITEMS[k]; if (!it.val) continue; const sell = n - 20; if (sell > 0) { addInv(k,-sell); g += sell * it.val; } }
    S.zeny += g; toast(g ? `+${g}💰 で売却` : '売る余りはありません');
  },
  dispatch(el) {
    const i = +el.dataset.i, h = S.hunters[i], meal = S.mealPref !== 'none' && inv(S.mealPref) > 0 ? S.mealPref : 'none';
    openModal(`<h3>${h.name}を派遣</h3>` + MONS.filter(unlocked).map(m => {
      const p = Math.round(chance(h, m, meal) * 100);
      return `<div class="card row"><div class="grow">${m.emoji} <b>${m.name}</b> <span class="tag">必要${m.req}</span><div class="sub">所要 ${mmss(m.dur*1000)} ／ 成功率 <span class="${p>=75?'good':p>=50?'gold':'bad'}">${p}%</span> ／ 約${m.zeny}💰</div></div><button class="btn pri" data-act="go" data-i="${i}" data-id="${m.id}">出発</button></div>`;
    }).join('') + (meal !== 'none' ? `<div class="sub">${MEALS[meal].emoji} ${MEALS[meal].name}を持たせて出発します</div>` : ''));
  },
  go(el) { startHunt(S.hunters[+el.dataset.i], el.dataset.id, now()); closeModal(); },
  claim(el) { claim(+el.dataset.i); },
  claimAll() {
    const rep = newReport(); S.hunters.forEach(h => { if (h.done) { applyRes(h.done, h, rep); h.done = null; } });
    save(); render(); if (rep.hunts) showReportModal(rep, 0), $('#sheet').querySelector('h3').textContent = '帰還報告';
  },
  forge(el) { const h = S.hunters[+el.dataset.i], c = forgeCost(h); if (!canPay(c)) return; pay(c); h.wp++; toast(`🔨 ${h.name}の武器が+${h.wp}に！`, true); if (navigator.vibrate) navigator.vibrate(40); },
  up(el) {
    const u = window.__U.find(x => x.id === el.dataset.id), l = S.up[u.id]; if (l >= u.max) return;
    const c = u.cost(l); if (!canPay(c)) return; pay(c); S.up[u.id]++;
    if (u.id === 'plots') S.plots.push({crop:null, at:0});
    if (u.id === 'hire') { const best = Math.max(...S.hunters.map(h => h.wp)); S.hunters.push({name:NAMES[S.hunters.length] || '新人', lv:1, xp:0, wp:Math.max(0,best-3), hunt:null, done:null}); }
    toast('✅ ' + u.n + ' を強化', true);
  },
  meal(el) { S.mealPref = el.dataset.id; },
  repeat() { S.repeatOn = !S.repeatOn; },
  export() { $('#io').value = btoa(unescape(encodeURIComponent(JSON.stringify(S)))); $('#io').select(); },
  import() {
    try { const o = JSON.parse(decodeURIComponent(escape(atob($('#io').value.trim())))); if (!o.hunters || !o.plots) throw 0; S = o; S.lastSeen = now(); save(); toast('読み込みました'); }
    catch(e) { toast('読み込み失敗：文字列を確認してください'); }
  },
  reset() { if (confirm('本当に最初からやり直しますか？')) { S = fresh(); save(); tab = 'village'; } },
};
document.addEventListener('click', e => {
  const t = e.target.closest('[data-tab],[data-act]'); if (!t) return;
  if (t.dataset.tab) { tab = t.dataset.tab; render(); return; }
  const f = actions[t.dataset.act]; if (f) { f(t); save(); render(); }
});

// ---------- 起動 ----------
S = load();
catchUp(true);
setInterval(() => {
  const rep = newReport();
  if (tick(now(), rep)) { announceLive(rep); render(); save(); } else updateBars();
}, 500);
setInterval(save, 5000);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); else catchUp(true); });
window.addEventListener('pagehide', save);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
