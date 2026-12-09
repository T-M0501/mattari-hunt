'use strict';
(() => {
const SAVE_KEY = 'mattari-hunt-save-v1';
const VERSION = 3;
const ic = (name, size, cls) => Sprites.ic(name, size, cls);

// ================= データ表（★バランス調整はここ） =================
const CROPS = {
  herb:  {name:'薬草', icon:'i_herb', sec:45,  yield:2, val:3},
  honey: {name:'ハチミツ', icon:'honey', sec:120, yield:1, val:12},
  berry: {name:'力の実', icon:'berry', sec:300, yield:1, val:30},
};
const MEALS = {
  none:  {name:'なし', bonus:0},
  bento: {name:'携帯食料', icon:'bento', bonus:.25, cost:{herb:2, honey:1}},
  nabe:  {name:'キノコ鍋', icon:'nabe', bonus:.4,  cost:{mushroom:2, herb:1}},
  feast: {name:'狩人めし', icon:'feast', bonus:.6,  cost:{herb:2, honey:1, berry:1}},
};
// 採集ポイント（村はずれ）。regen=回復秒、job=自動化する村人
const NODES = {
  rock:   {name:'採掘ポイント', regen:180, n:3, job:'mine'},
  tree:   {name:'伐採ポイント', regen:240, n:3, job:'wood'},
  forage: {name:'採取ポイント', regen:300, n:2, job:'forage'},
};
const ORES = ['copper','iron','silver','stariron'];
const MINE_NAMES = ['浅い坑道','鉄の層','銀の層','星鉄の層'];
// req=必要火力 dur=所要秒 zeny=報酬 xp=経験値 cap=これ以上のLvでは経験値が入らない
const MONS = [
  {id:'boar',  name:'ボアモルグ',  cls:'苔牙獣', area:'苔むす森',   wpre:'苔牙', hr:1, req:10,  dur:20,  zeny:30,   xp:6,   cap:6,  mats:['苔獣の毛皮','苔獣の大牙','苔獣の宝玉']},
  {id:'sand',  name:'ザルガロン',  cls:'砂鰐竜', area:'灼熱の砂原', wpre:'砂竜', hr:1, req:20,  dur:60,  zeny:80,   xp:14,  cap:10, mats:['砂竜の鱗','砂竜の甲殻','砂竜の紅玉']},
  {id:'frost', name:'フロスガルム', cls:'氷牙獣', area:'凍てつく雪山', wpre:'氷牙', hr:2, req:40,  dur:240, zeny:220,  xp:32,  cap:14, mats:['氷牙獣の毛','氷牙獣の鋭牙','氷牙獣の蒼玉']},
  {id:'ember', name:'エンブラギア', cls:'炎蜥竜', area:'火の山',     wpre:'炎竜', hr:4, req:80,  dur:600, zeny:600,  xp:72,  cap:18, mats:['炎竜の鱗','炎竜の火炎袋','炎竜の逆鱗']},
  {id:'volt',  name:'ラガルヴォルト', cls:'雷翼竜', area:'雷鳴の高地', wpre:'雷翼', hr:6, req:160, dur:1500, zeny:1700, xp:160, cap:22, mats:['雷翼竜の甲殻','雷翼竜の帯電殻','雷翼竜の宝玉']},
  {id:'star',  name:'アステリオン', cls:'古龍・星喰らい', area:'星見の霊峰', wpre:'星喰', hr:8, req:400, dur:3600, zeny:6000, xp:450, cap:99, mats:['星喰らいの外殻','星喰らいの角','星喰らいの天玉']},
];
// 武器種: pw=火力倍率 dur=狩猟時間倍率 crown=金冠率 rare=レア率 carve=剥ぎ取り+ guard=失敗時の持ち帰り support=パーティ火力 stun=成功率+
const WEAPONS = {
  sns:   {name:'片手剣', icon:'w_sns', pw:1.0,  d:'剥ぎ取り上手：素材がいつも1つ多い', carve:1},
  gs:    {name:'大剣', icon:'w_gs', pw:1.25, dur:1.15, d:'一撃が重い：火力×1.25（狩猟時間+15%）'},
  ls:    {name:'太刀', icon:'w_ls', pw:1.15, crown:1.5, d:'切れ味鋭く：火力×1.15、金冠が出やすい'},
  db:    {name:'双剣', icon:'w_db', pw:.95, dur:.8, d:'手数で攻める：狩猟時間-20%（火力×0.95）'},
  hm:    {name:'ハンマー', icon:'w_hm', pw:1.1, stun:.05, d:'頭を狙って気絶：火力×1.1、成功率+5%'},
  lance: {name:'ランス', icon:'w_lance', pw:1.0, guard:.4, d:'鉄壁の守り：失敗しても報酬の40%と素材を持ち帰る'},
  bow:   {name:'弓', icon:'w_bow', pw:1.0, rare:1.5, d:'弱点を射抜く：レア素材が出やすい（×1.5）'},
  bg:    {name:'ボウガン', icon:'w_bg', pw:.95, support:.1, d:'援護射撃：パーティを組むと全員の火力+10%'},
};
// 防具（モンスターごとのシリーズ。1人1つ装備、Lv1〜3）。fx(Lv) が効果
const ARMORS = {
  boar:  {skill:'剥ぎ取り上手', fx:l=>({carve:l}), d:l=>`剥ぎ取り+${l}`},
  sand:  {skill:'韋駄天', fx:l=>({dur:[1,.9,.82,.75][l]}), d:l=>`狩猟時間-${[0,10,18,25][l]}%`},
  frost: {skill:'狙い澄まし', fx:l=>({stun:[0,.03,.06,.1][l]}), d:l=>`成功率+${[0,3,6,10][l]}%`},
  ember: {skill:'剛力', fx:l=>({pw:[1,1.08,1.16,1.25][l]}), d:l=>`火力×${[1,1.08,1.16,1.25][l]}`},
  volt:  {skill:'強運', fx:l=>({rare:[1,1.3,1.6,2][l]}), d:l=>`レア素材×${[1,1.3,1.6,2][l]}`},
  star:  {skill:'星の加護', fx:l=>({crown:[1,1.5,2,2.5][l], pw:[1,1.05,1.1,1.15][l]}), d:l=>`金冠×${[1,1.5,2,2.5][l]}・火力×${[1,1.05,1.1,1.15][l]}`},
};
const armorCost = (id, l) => {   // l: 今のLv（0なら新しく作る）
  const m = mon(id), need = {[id+'_c']: [6,10,15][l], [id+'_u']: [2,4,6][l]};
  if (l >= 1) need[id+'_r'] = l;
  if (l >= 2) need.mark = 3;
  return {zeny: m.zeny * [3,8,20][l], need};
};
// 歴戦個体: 2時間ごとに、解放済みの狩り場のどこかに現れる（HR3から）
const TEMPER_MS = 2 * 3600e3, TEMPER_HR = 3, TEMPER_REQ = 1.6;
// ハンターランク: 狩猟・依頼で HRP がたまる。次の狩り場には HR も必要
const HRP_MON = {boar:1, sand:2, frost:4, ember:8, volt:16, star:40};
const hrNeed = hr => Math.round(20 * Math.pow(1.5, hr - 1));
const HIRE_WEAPONS = ['sns','gs','bow','hm','ls'];
const UNLOCK_KILLS = 3;   // 次のモンスター解放に必要な討伐数
const RARE_RATE = .06, CROWN_RATE = .06, PITY = 30;   // PITY回レアが出なければ確定
const SOUV_RATE = .07;
const SOUVENIRS = [
  ['flower','🌸','押し花','道ばたで見つけたらしい。いい匂い。'], ['stone','🪨','へんな石','顔に見える…気がする。'],
  ['feather','🪶','虹色の羽','光にかざすと色が変わる。'], ['shell','🐚','砂原の貝','なぜ砂原に貝が？'],
  ['photo','📷','記念写真','ハンターがピースしている。'], ['acorn','🌰','大きなどんぐり','リスと取り合ったらしい。'],
  ['icicle','🧊','溶けない氷柱','ずっと冷たい。夏に便利。'], ['map','🗺️','古い地図','×印の場所は…湖の中。'],
  ['bell','🔔','小さな鈴','モンスターの首輪だった？'], ['mush','🍄','光るキノコ','夜になるとぼんやり光る。'],
  ['coin','🪙','異国の硬貨','どこの国のものだろう。'], ['letter','✉️','誰かの手紙','「また会おうね」とだけ書いてある。'],
  ['ember','🔥','消えない火種','焚き火にちょうどいい。'], ['star','⭐','流れ星のかけら','願いごとは秘密らしい。'],
  ['doll','🧸','手作りのお守り','村の子どもにもらった。'], ['tea','🍵','珍しい茶葉','みんなで飲んだ。'],
].map(([id,emoji,name,text]) => ({id, emoji, name, text}));
const DIARY = {
  boar: ['泥だらけになったけど楽しかった。','苔のいい匂いがした。突進は痛い。'],
  sand: ['砂の中から飛び出してきてびっくり！','靴の中が砂だらけ…。'],
  frost:['吐く息が真っ白だった。ホットドリンク忘れた。','遠吠えが雪山に響いていた。'],
  ember:['火の山の熱で携帯食料が温まった。','尻尾を切った！ 剥ぎ取りもばっちり。'],
  volt: ['髪の毛が逆立ったまま戻らない。','雷鳴と一緒に飛んでいった。'],
  star: ['夜空がまるごと動いているようだった。','討伐の瞬間、星がひとつ流れた。'],
  fail: ['今日は逃げられた。次こそ！','足跡は見つけたんだけど…。','携帯食料だけ食べて帰ってきた。','力尽きて、ネコ車…じゃなくて荷車で運ばれた。'],
};
const NAMES = ['アオバ','ソラ','ミナト','カエデ','ヒスイ'];
// 村の施設
const UPS = [
  {id:'plots', n:'畑を広げる', icon:'hoe', d:'畑 +1マス', max:5, cost:l=>({zeny:Math.round(80*Math.pow(2.2,l)), need:{wood:4+l*4}})},
  {id:'fert',  n:'肥料', icon:'i_herb', d:'成長時間 -10%', max:5, cost:l=>({zeny:Math.round(120*Math.pow(2.4,l))})},
  {id:'mine',  n:'鉱山を掘り進める', icon:'pick', d:'深い鉱石が出る（銅→鉄→銀→星鉄）', max:3, cost:l=>({zeny:[600,4000,20000][l], need:{stone:[15,50,120][l], wood:[10,30,60][l]}})},
  {id:'hire',  n:'ハンターを招く（家を建てる）', icon:'helm', d:'ハンター +1人（最大5人）', max:4, cost:l=>({zeny:Math.round(300*Math.pow(4,l)), need:{wood:10+l*15, stone:5+l*15}})},
  {id:'cap',   n:'放置の上限', icon:'clock', d:'オフライン進行 2h→4h→8h→12h', max:3, cost:l=>({zeny:[500,4000,30000][l], need:{stone:[10,40,100][l]}})},
];
// 村人の仕事（自動化）。d[i] = Lv i+1 で増える効果
const gatherJob = (id, n, icon, what) => ({id, n, icon, max:3, d:[`${what}を自動で集める`, '回復時間 -30%', '回復時間 -50%'],
  cost:l=>[{zeny:500, need:{wood:10, stone:10}}, {zeny:5000, need:{wood:40, stone:40}}, {zeny:25000, need:{wood:100, stone:100}}][l]});
const JOBS = [
  {id:'farm', n:'農夫', icon:'hoe', max:2, d:['実った作物を自動で収穫して植え直す','豊作：収穫量×1.5'],
    cost:l=>[{zeny:400, need:{wood:15}}, {zeny:6000, need:{wood:60, stone:30}}][l]},
  gatherJob('mine', '採掘師', 'pick', '採掘ポイントの石と鉱石'),
  gatherJob('wood', '木こり', 'axe', '伐採ポイントの木材'),
  gatherJob('forage', '採取名人', 'basket', '採取ポイントのキノコや薬草'),
  {id:'cook', n:'料理番', icon:'nabe', max:3, d:['出発用の料理を5個まで自動で作り置き','作り置き10個まで','作り置き20個まで'],
    cost:l=>[{zeny:1200, need:{wood:20}}, {zeny:6000, need:{wood:40, stone:20}}, {zeny:20000, need:{wood:80, stone:60}}][l]},
  {id:'trade', n:'行商人', icon:'bag', max:3, d:['10分ごとに余った素材を自動で売る','売値×1.2','売値×1.5'],
    cost:l=>[{zeny:2000, need:{wood:20, stone:20}}, {zeny:10000, need:{wood:50, stone:50}}, {zeny:40000, need:{wood:100, stone:100}}][l]},
  {id:'guild', n:'受付嬢', icon:'bell', max:2, d:['帰還報告の受取・同じクエストへの再出発・依頼の達成報告を自動化','おまかせ派遣：手の空いたハンターを勝てる中で一番手強い狩り場へ自動で送り出す'],
    cost:l=>[{zeny:2500, need:{wood:30, stone:30}}, {zeny:15000, need:{wood:80, stone:80}}][l]},
  {id:'smith', n:'加工屋の弟子', icon:'anvil', max:1, d:['素材とお金がそろったら、いちばん弱いハンターの武器を自動で強化'],
    cost:()=>({zeny:8000, need:{stone:60, copper:15}})},
];
const TRADE_EVERY = 10 * 60e3;
const tradeMult = () => [1, 1, 1.2, 1.5][S.jobs.trade];

const ITEMS = {};
for (const m of MONS) ['c','u','r'].forEach((k,i) => {
  ITEMS[m.id+'_'+k] = {name:m.mats[i], icon:`m_${m.id}_${k}`, rank:i, rare:i===2, val:Math.round(m.zeny*[.12,.5,3][i])};
});
for (const [id,c] of Object.entries(CROPS)) ITEMS[id] = {name:c.name, icon:c.icon, rank:0, val:c.val};
for (const id of ['bento','nabe','feast']) ITEMS[id] = {name:MEALS[id].name, icon:MEALS[id].icon, rank:0, val:0};
Object.assign(ITEMS, {
  stone:{name:'石材', icon:'stone', rank:0, val:2}, wood:{name:'木材', icon:'wood', rank:0, val:2}, mushroom:{name:'特産キノコ', icon:'mushroom', rank:0, val:6},
  copper:{name:'銅鉱石', icon:'copper', rank:1, val:8}, iron:{name:'鉄鉱石', icon:'iron', rank:1, val:20}, silver:{name:'銀鉱石', icon:'silver', rank:1, val:60},
  stariron:{name:'星鉄', icon:'stariron', rank:1, val:200}, mark:{name:'歴戦の証', icon:'mark', rank:2, rare:true, val:0}, gem:{name:'大地の結晶', icon:'gem', rank:2, rare:true, val:300},
});
const iic = (k, size) => ic(ITEMS[k].icon, size);

// ================= 状態・セーブ =================
let S = null, tab = 'village', bootMsg = '';
const $ = s => document.querySelector(s);
const now = () => Date.now();
const newHunter = (i, wp=0) => ({name:NAMES[i] || '新人', lv:1, xp:0, wp, wt:HIRE_WEAPONS[i % HIRE_WEAPONS.length], arm:{}, ar:null, hunt:null, done:null});

const freshNodes = () => Object.entries(NODES).flatMap(([type, d]) => Array.from({length: d.n}, () => ({type, at: 0})));
const freshJobs = () => Object.fromEntries(JOBS.map(j => [j.id, 0]));
function fresh() {
  return {v:VERSION, zeny:50, inv:{herb:4, honey:1, bento:1}, plots:[0,1,2].map(() => ({crop:null, at:0})),
    hunters:[newHunter(0)], hr:1, hrp:0, seenUnlock:['boar'], up:{plots:0,fert:0,hire:0,cap:0,mine:0}, jobs:freshJobs(), dex:{}, souv:{}, board:null, nodes:freshNodes(),
    mealPref:'none', guild:'repeat', autoForge:true, keep:20, tradeAt:0, lastCrop:'herb', lastSeen:now(), log:[]};
}
const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(+v || 0)));
// 古いセーブや不正な文字列を、今の形に補完・検証する（失敗したら例外）
function normalize(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.hunters) || !o.hunters.length) throw new Error('bad save');
  const s = fresh();
  for (const k of Object.keys(s.up)) s.up[k] = clampInt(o.up?.[k], 0, UPS.find(u => u.id === k).max);
  for (const j of JOBS) s.jobs[j.id] = clampInt(o.jobs?.[j.id], 0, j.max);
  // v2以前: 施設だった自動化を村人の仕事へ引き継ぐ
  if (o.up?.auto) s.jobs.farm = Math.max(1, s.jobs.farm);
  if (o.up?.gather) for (const k of ['mine','wood','forage']) s.jobs[k] = Math.max(1, s.jobs[k]);
  if (o.up?.repeat) { s.jobs.guild = Math.max(1, s.jobs.guild); if (o.repeatOn === false) s.guild = 'off'; }
  if (['off','repeat','auto'].includes(o.guild)) s.guild = o.guild;
  if (s.guild === 'auto' && s.jobs.guild < 2) s.guild = 'repeat';
  s.zeny = Math.max(0, +o.zeny || 0);
  if (o.hr === undefined) {   // v3以前: これまでの討伐数からハンターランクを計算
    let p = 0; for (const [k, d] of Object.entries(o.dex || {})) p += (d.n|0) * (HRP_MON[k] || 0);
    while (p >= hrNeed(s.hr)) { p -= hrNeed(s.hr); s.hr++; } s.hrp = p;
  } else { s.hr = Math.max(1, o.hr|0); s.hrp = Math.max(0, +o.hrp || 0); }
  s.inv = {};
  for (const [k,n] of Object.entries(o.inv || {})) if (ITEMS[k] && n > 0) s.inv[k] = Math.floor(n);
  for (const [k,d] of Object.entries(o.dex || {})) if (MONS.some(m => m.id === k))
    s.dex[k] = {n:d.n|0, fail:d.fail|0, crown:d.crown|0, rare:d.rare|0, dry:d.dry|0};
  for (const [k,n] of Object.entries(o.souv || {})) if (SOUVENIRS.some(x => x.id === k)) s.souv[k] = n|0;
  s.hunters = o.hunters.slice(0, 1 + s.up.hire).map((h,i) => {
    const x = Object.assign(newHunter(i), h);
    x.lv = Math.max(1, x.lv|0); x.xp = Math.max(0, +x.xp || 0); x.wp = Math.max(0, x.wp|0);
    if (!WEAPONS[x.wt]) x.wt = newHunter(i).wt;
    const arm = {}; for (const [k, v] of Object.entries(x.arm || {})) if (ARMORS[k]) arm[k] = clampInt(v, 0, 3);
    x.arm = arm; if (!arm[x.ar]) x.ar = null;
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
  if ([10,20,50,100].includes(o.keep)) s.keep = o.keep;
  s.autoForge = o.autoForge !== false;
  s.tradeAt = +o.tradeAt || 0;
  s.lastSeen = +o.lastSeen || now();
  s.seenUnlock = Array.isArray(o.seenUnlock) ? o.seenUnlock.filter(id => mon(id)) : undefined;   // 未設定は起動時に補う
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
const zny = n => `${ic('coin')}${fmt(n)}z`;
const mmss = ms => { const s = Math.max(0, Math.ceil(ms/1000)); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); };
const mon = id => MONS.find(m => m.id === id);
const pick = a => a[Math.floor(Math.random() * a.length)];
const capMs = () => [2,4,8,12][S.up.cap] * 3600e3;
const growMs = crop => CROPS[crop].sec * 1000 * Math.pow(.9, S.up.fert);
const needXp = lv => Math.round(15 * Math.pow(1.35, lv-1));
const W = h => WEAPONS[h.wt] || WEAPONS.sns;
// 武器種と防具スキルを合わせた特性
function traits(h) {
  const w = W(h), a = h.ar && h.arm?.[h.ar] ? ARMORS[h.ar].fx(h.arm[h.ar]) : {};
  return {pw:(w.pw||1)*(a.pw||1), dur:(w.dur||1)*(a.dur||1), crown:(w.crown||1)*(a.crown||1), rare:(w.rare||1)*(a.rare||1),
    carve:(w.carve||0)+(a.carve||0), stun:(w.stun||0)+(a.stun||0), guard:w.guard||0, support:w.support||0};
}
const tmax = (hs, k) => Math.max(...hs.map(h => traits(h)[k]));
const tsum = (hs, k) => hs.reduce((a, h) => a + traits(h)[k], 0);
const power = (h, meal) => 10 * Math.pow(1.3, h.wp) * (1 + .06*(h.lv-1)) * traits(h).pw * (1 + (MEALS[meal]?.bonus || 0));
const armorName = h => h.ar ? `${mon(h.ar).wpre}シリーズ Lv${h.arm[h.ar]}` : '防具なし';
const wname = h => (h.wp === 0 ? '骨の' : MONS[Math.min(Math.floor((h.wp-1)/2), 5)].wpre + 'の') + W(h).name;
// パーティ: 火力は合計×(1-0.1×(人数-1))。報酬は1回分を(1+0.3×(人数-1))倍
const PARTY_MAX = 3;
const partyPower = (hs, meal) => {
  const n = hs.length, sup = n > 1 ? 1 + tsum(hs, 'support') : 1;
  return hs.reduce((a, h) => a + power(h, 'none'), 0) * (1 - .1 * (n - 1)) * sup * (1 + (MEALS[meal]?.bonus || 0));
};
// 火力が必要火力と同じで85%、半分で30%、1.11倍以上で97%（ハンマーは気絶で+5%）
// tmp=歴戦個体（必要火力×1.6）
const reqOf = (m, tmp) => m.req * (tmp ? TEMPER_REQ : 1);
const chanceP = (hs, m, meal, tmp) => Math.min(.97, Math.max(.05, 1.1 * partyPower(hs, meal) / reqOf(m, tmp) - .25 + tmax(hs, 'stun')));
const durOf = (hs, m) => m.dur * 1000 * tsum(hs, 'dur') / hs.length;
const partyOf = h => (h.hunt?.party || [S.hunters.indexOf(h)]).map(i => S.hunters[i]).filter(Boolean);
const killsOk = m => { const i = MONS.indexOf(m); return i === 0 || (S.dex[MONS[i-1].id]?.n || 0) >= UNLOCK_KILLS; };
const unlocked = m => killsOk(m) && S.hr >= m.hr;
const lockText = m => { const prev = MONS[MONS.indexOf(m)-1];
  if (!killsOk(m)) return unlocked(prev) ? `${prev.name}をあと${UNLOCK_KILLS - (S.dex[prev.id]?.n || 0)}回討伐で解放` : 'まだ見ぬ大物';
  return `HR${m.hr}で解放（いまHR${S.hr}）`; };
// その時刻に歴戦個体がいる狩り場（いなければ null）
function temperedAt(t) {
  if (S.hr < TEMPER_HR) return null;
  const un = MONS.filter(unlocked); if (un.length < 2) return null;
  const slot = Math.floor(t / TEMPER_MS), R = seeded('tmp' + slot);
  return {mon: un[Math.floor(R() * un.length)].id, end: (slot + 1) * TEMPER_MS};
}
const isTempered = (id, t) => temperedAt(t)?.mon === id;
// HRP を得る。ランクアップと、それで開いた狩り場を rep に記録
function gainHrp(n, rep) {
  S.hrp += n;
  while (S.hrp >= hrNeed(S.hr)) { S.hrp -= hrNeed(S.hr); S.hr++; const z = 300 * S.hr; S.zeny += z; rep.hrUp.push({hr:S.hr, z}); }
  checkUnlocks(rep);
}
// まだ知らせていない新しい狩り場を rep.unlocks に積む
function checkUnlocks(rep) {
  const seen = S.seenUnlock || [];
  for (const m of MONS) if (unlocked(m) && !seen.includes(m.id) && !rep.unlocks.includes(m.id)) rep.unlocks.push(m.id);
  S.seenUnlock = MONS.filter(unlocked).map(m => m.id);
}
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
const needHtml = c => Object.entries(c.need || {}).map(([k,n]) => `<span class="${inv(k)>=n?'good':'bad'}">${iic(k)}${inv(k)}/${n}</span>`).join(' ');

// ================= クエストボード（日替わり） =================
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
function questDo(q, rep) {
  if (q.type === 'deliver') addInv(q.item, -q.n);
  q.done = true; S.zeny += q.zeny;
  for (const [k,n] of Object.entries(q.reward)) addInv(k, n);
  const top = MONS.filter(unlocked).pop();
  gainHrp(5 + HRP_MON[top.id] * 2, rep);   // 依頼の達成は HRP が多め
}
const questTitle = q => q.type === 'hunt' ? `【狩猟】${mon(q.mon).name}を${q.n}頭` : `【納品】${ITEMS[q.item].name}を${q.n}個`;

// ================= 採集 =================
const autoNode = type => S.jobs[NODES[type].job] > 0;
const nodeRegen = n => NODES[n.type].regen * 1000 * [1, 1, .7, .5][S.jobs[NODES[n.type].job]];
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
// 余りを売る（keep 個は残す。レア素材と料理は売らない）
function sellSurplus() {
  let g = 0;
  for (const [k,n] of Object.entries({...S.inv})) {
    const it = ITEMS[k]; if (!it.val || it.rare) continue;
    const sell = n - S.keep; if (sell > 0) { addInv(k,-sell); g += Math.round(sell * it.val * tradeMult()); }
  }
  S.zeny += g; return g;
}
function cookOne(id) { for (const [k,n] of Object.entries(MEALS[id].cost)) addInv(k,-n); addInv(id, 1); }

// ================= 狩猟の進行 =================
function newReport() { return {hunts:0, ok:0, zeny:0, items:{}, crowns:0, rares:0, crops:{}, gathered:{}, cooked:{}, sold:0, forged:[], quests:0, sent:0, hrUp:[], tmp:0, lv:[], lvMap:{}, first:[], unlocks:[], souv:[], live:[]}; }

// party: 参加するハンターの番号（先頭がリーダー）。メンバーには leader を記録し、結果はリーダーがまとめて受け取る
function startHunt(h, monId, startAt, party) {
  const m = mon(monId); let meal = null;
  const li = S.hunters.indexOf(h); party = party && party.length ? party : [li];
  if (S.mealPref !== 'none' && inv(S.mealPref) > 0) { addInv(S.mealPref, -1); meal = S.mealPref; }
  const end = startAt + durOf(party.map(i => S.hunters[i]), m);
  const tmp = isTempered(monId, startAt) || undefined;
  h.hunt = {mon:monId, start:startAt, end, meal, party, tmp};
  for (const j of party) if (j !== li) S.hunters[j].hunt = {mon:monId, start:startAt, end, meal:null, leader:li, tmp};
}
function roll(h) {
  const hu = h.hunt, m = mon(hu.mon), hs = partyOf(h), n = hs.length;
  const firstEver = !Object.values(S.dex).some(d => d.n || d.fail);   // 人生最初の狩りは必ず成功
  const ok = firstEver || Math.random() < chanceP(hs, m, hu.meal, hu.tmp);
  const r = {hunter:hs.map(x => x.name).join('・'), party:hu.party || [S.hunters.indexOf(h)], mon:m.id, ok, tmp:!!hu.tmp, zeny:0, items:{}, crown:false, rare:false, first:false, xp:0, note:'', souv:null};
  const add = (k,n) => r.items[m.id+'_'+k] = (r.items[m.id+'_'+k]||0) + n;
  if (!ok) {
    const guard = tmax(hs, 'guard');   // ランスがいれば失敗でも持ち帰る
    r.zeny = Math.round(m.zeny * Math.max(.1, guard)); r.xp = Math.ceil(m.xp/4/Math.sqrt(n)); r.note = pick(DIARY.fail);
    if (guard) { add('c', 1); r.guarded = true; }
    return r;
  }
  const mult = 1 + .3 * (n - 1);
  const tk = hu.tmp ? 2 : 1;   // 歴戦個体は報酬2倍
  r.crown = Math.random() < CROWN_RATE * tmax(hs, 'crown');
  r.zeny = Math.round(m.zeny * mult * (.85 + Math.random()*.3) * (r.crown ? 2 : 1) * tk);
  // 経験値: 強すぎる相手では減る。パーティは1人あたり 1/√人数 に分配
  r.xp = Math.max(1, Math.round(m.xp * Math.min(1, 1.2 * reqOf(m, hu.tmp) / partyPower(hs, 'none')) / Math.sqrt(n) * (hu.tmp ? 1.5 : 1)));
  add('c', 1 + Math.floor(Math.random()*3) + (r.crown ? 2 : 0) + (n - 1) + tsum(hs, 'carve') + (hu.tmp ? 2 : 0));
  if (hu.tmp) r.items.mark = 1 + (r.crown ? 1 : 0);
  if (Math.random() < .35 * mult) add('u', 1);
  const dry = S.dex[m.id]?.dry || 0;
  if (dry + 1 >= PITY || Math.random() < RARE_RATE * mult * (r.crown ? 2.5 : 1) * tmax(hs, 'rare') * tk) { add('r', 1); r.rare = true; }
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
    for (const q of S.board?.quests || []) if (q.type === 'hunt' && q.mon === r.mon && !q.done) q.prog = Math.min(q.n, q.prog + 1);
  } else d.fail++;
  if (r.souv) { r.souvNew = !S.souv[r.souv]; S.souv[r.souv] = (S.souv[r.souv]||0) + 1; rep.souv.push(r.souv); }
  S.zeny += r.zeny; rep.zeny += r.zeny; rep.hunts++; if (r.tmp && r.ok) rep.tmp++;
  const u0 = rep.unlocks.length, h0 = rep.hrUp.length;
  if (r.ok) gainHrp(HRP_MON[r.mon] * (r.tmp ? 3 : 1), rep);
  if (rep.unlocks.length > u0) r.unlock = rep.unlocks[rep.unlocks.length - 1];
  if (rep.hrUp.length > h0) r.hrUp = rep.hrUp[rep.hrUp.length - 1].hr;
  for (const [k,n] of Object.entries(r.items)) { addInv(k,n); rep.items[k] = (rep.items[k]||0) + n; }
  for (const h of hs) {
    if (h.lv >= m.cap) continue;   // 適正Lvを超えたハンターには経験値が入らない
    h.xp += r.xp;
    const lv0 = h.lv;
    while (h.xp >= needXp(h.lv)) { h.xp -= needXp(h.lv); h.lv++; }
    if (h.lv > lv0) { rep.lvMap[h.name] = [rep.lvMap[h.name]?.[0] ?? lv0, h.lv]; rep.lv = Object.entries(rep.lvMap).map(([n,[a,b]]) => `${n} Lv${a}→${b}`); }
  }
  rep.live.push(r);
  S.log.unshift(`${r.hunter}：${r.tmp?'歴戦の':''}${m.name} ${r.ok ? 'クエストクリア' : '失敗'} +${fmt(r.zeny)}z${r.crown?' 金冠':''}${r.rare?' レア素材':''}${r.souv?' おみやげ':''}`);
  S.log.length = Math.min(S.log.length, 30);
}
// おまかせ派遣の行き先: 未達成の狩猟依頼の相手（成功率70%以上なら）→ 成功率70%以上で最も手強い相手 → それも無ければ一番勝てそうな相手
function bestTarget(h, at) {
  const meal = S.mealPref !== 'none' && inv(S.mealPref) > 0 ? S.mealPref : 'none';
  const un = MONS.filter(unlocked), c = m => chanceP([h], m, meal, isTempered(m.id, at));
  const quest = (S.board?.quests || []).filter(q => q.type === 'hunt' && !q.done && q.prog < q.n).map(q => mon(q.mon)).find(m => unlocked(m) && c(m) >= .7);
  if (quest) return quest;
  const ok = un.filter(m => c(m) >= .7);
  return ok.length ? ok[ok.length - 1] : un.reduce((a, m) => c(m) > c(a) ? m : a, un[0]);
}
const guildOn = () => S.jobs.guild > 0 && S.guild !== 'off';
function tick(t, rep) {
  let changed = false;
  // 畑（農夫がいれば自動収穫）
  for (const p of S.plots) {
    if (!p.crop) continue;
    const g = growMs(p.crop), c = CROPS[p.crop];
    if (S.jobs.farm) {
      const n = Math.floor((t - p.at) / g);
      if (n > 0) { const got = S.jobs.farm >= 2 ? Math.floor(n * c.yield * 1.5 + Math.random()) : n * c.yield;
        addInv(p.crop, got); rep.crops[p.crop] = (rep.crops[p.crop]||0) + got; p.at += n*g; changed = true; }
    } else if (!p.ready && t - p.at >= g) { p.ready = true; changed = true; }
  }
  // 採集（採掘師・木こり・採取名人）
  for (const n of S.nodes) {
    if (!autoNode(n.type)) continue;
    const g = nodeRegen(n), k = Math.min(2000, Math.floor((t - n.at) / g));
    if (k <= 0) continue;
    for (let j = 0; j < k; j++) for (const [id, v] of Object.entries(gatherRoll(n.type))) { addInv(id, v); rep.gathered[id] = (rep.gathered[id]||0) + v; }
    n.at += k * g; changed = true;
  }
  // 料理番: 作り置き
  const keepMeals = [0, 5, 10, 20][S.jobs.cook];
  if (keepMeals && S.mealPref !== 'none') {
    let guard = 0;
    while (inv(S.mealPref) < keepMeals && mealCan(S.mealPref) && guard++ < 100) { cookOne(S.mealPref); rep.cooked[S.mealPref] = (rep.cooked[S.mealPref]||0) + 1; changed = true; }
  }
  // 狩猟（パーティのメンバーはリーダーがまとめて処理）。おまかせで出たハンターの分も処理するため数回まわす
  for (let pass = 0; pass < 6; pass++) {
    let any = false;
    for (const h of S.hunters) {
      if (h.hunt && h.hunt.leader !== undefined) continue;
      let guard = 0;
      while (h.hunt && h.hunt.end <= t && guard++ < 10000) {
        const r = roll(h), endAt = h.hunt.end, m = h.hunt.mon, party = h.hunt.party, hs = partyOf(h);
        for (const x of hs) x.hunt = null;
        changed = any = true;
        if (guildOn()) {
          applyRes(r, hs, rep);
          if (S.guild === 'repeat') startHunt(h, m, endAt, party);
          else autoDispatch(endAt, rep);
        } else h.done = r;
      }
    }
    if (S.guild === 'auto' && S.jobs.guild >= 2 && autoDispatch(t, rep)) { changed = any = true; }
    if (!any) break;
  }
  // 受付嬢: 達成した依頼を報告
  if (S.jobs.guild) for (const q of S.board?.quests || []) if (questReady(q)) { questDo(q, rep); rep.quests++; changed = true; }
  // 行商人: 10分ごとに売る
  if (S.jobs.trade && t - S.tradeAt >= TRADE_EVERY) { S.tradeAt = t; const g = sellSurplus(); if (g) { rep.sold += g; changed = true; } }
  // 加工屋の弟子: いちばん弱いハンターの武器を強化（1回の処理で最大5回）
  if (S.jobs.smith && S.autoForge) for (let k = 0; k < 5; k++) {
    const h = [...S.hunters].sort((a, b) => a.wp - b.wp)[0], c = forgeCost(h);
    if (!canPay(c)) break;
    pay(c); h.wp++; rep.forged.push(`${h.name} +${h.wp}`); changed = true;
  }
  return changed;
}
// 手の空いたハンターをおまかせで送り出す（at: 出発時刻）
function autoDispatch(at, rep) {
  if (S.guild !== 'auto' || S.jobs.guild < 2) return false;
  let sent = false;
  for (const h of S.hunters) {
    if (h.hunt || h.done) continue;
    const m = bestTarget(h, at); if (!m) continue;
    startHunt(h, m.id, at); rep.sent++; sent = true;
  }
  return sent;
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
  ensureBoard();
  autoDispatch(t - Math.min(gap, cap), rep);   // 待機していたハンターは、留守にした時点から出発していた扱い
  tick(t, rep);
  save();
  render();
  const busy = rep.hunts || Object.keys(rep.crops).length || Object.keys(rep.gathered).length || rep.sold || rep.forged.length;
  if (gap > 30000 && busy) showReportModal(rep, `おかえりなさい（${fmtGap(Math.min(gap, cap))}）`);
  else announceLive(rep);
}
const fmtGap = ms => { const h = Math.floor(ms/3600e3), m = Math.floor(ms%3600e3/60e3); return (h ? h+'時間' : '') + m + '分'; };

// ================= 画面 =================
const monIcon = (id, size=32, cls='') => `<img class="px ${cls}" width="${size}" height="${size}" src="${Sprites.spriteURL(id, 1)}" alt="">`;
function itemChip(id, n) { const it = ITEMS[id]; return `<span class="chip ${it.rare?'r':''}">${ic(it.icon)} ${it.name} ×${n}</span>`; }
const itemsLine = o => Object.entries(o).map(([k,n]) => `${iic(k)}×${n}`).join(' ');
function bar(s, e) { return `<div class="bar"><i data-s="${s}" data-e="${e}"></i></div>`; }
function rewardText(q) { return zny(q.zeny) + Object.entries(q.reward).map(([k,n]) => ` ${iic(k)}${ITEMS[k].name}×${n}`).join(''); }
const h2 = (icon, text) => `<h2>${ic(icon)} ${text}</h2>`;

function viewBoard() {
  ensureBoard();
  let h = h2('scroll', `クエストボード（毎日0時に更新）${S.jobs.guild ? '<span class="sub">　受付嬢が自動で報告</span>' : ''}`);
  for (const [i,q] of S.board.quests.entries()) {
    const icon = q.type === 'hunt' ? monIcon(q.mon, 24) : iic(q.item, 24);
    const prog = q.type === 'hunt' ? q.prog : Math.min(inv(q.item), q.n);
    const btn = q.done ? `<span class="good">達成✓</span>` :
      `<button class="btn ${questReady(q)?'pri':''}" data-act="quest" data-i="${i}" ${questReady(q)?'':'disabled'}>${q.type==='hunt'?'報告':'納品'}</button>`;
    h += `<div class="card row ${q.done?'dim':''}">${icon}<div class="grow">${questTitle(q)}<div class="sub">${q.done?'':prog+'/'+q.n+'　'}報酬 ${rewardText(q)}</div></div>${btn}</div>`;
  }
  return h;
}
function viewVillage() {
  const t = now();
  const nReady = S.jobs.farm ? 0 : S.plots.filter(p => p.crop && t - p.at >= growMs(p.crop)).length;
  let h = `<div class="scene"><canvas id="village"></canvas></div>
    <div class="sub center">畑で収穫・植え替え、採集ポイントで採集、ハンターで派遣・報告${nReady?`　<span class="gold">実り ${nReady}</span>`:''}</div>
    <div class="row" style="margin-top:6px"><button class="btn grow" data-act="plantAll">空きに全部植える</button>${S.jobs.farm?'':'<button class="btn grow" data-act="harvestAll">全部収穫</button>'}</div>`;
  h += viewBoard();
  h += h2('nabe', `料理（出発時に1つ使用。設定で選択）${S.jobs.cook && S.mealPref !== 'none' ? `<span class="sub">　料理番が${[0,5,10,20][S.jobs.cook]}個まで作り置き</span>` : ''}`);
  for (const id of ['bento','nabe','feast']) {
    const ml = MEALS[id], ok = mealCan(id);
    h += `<div class="card row">${ic(ml.icon, 24)}<div class="grow">${ml.name} <span class="tag">火力+${ml.bonus*100}%</span>${S.mealPref===id?'<span class="tag gold">使用中</span>':''}<div class="sub">${itemsLine(ml.cost)} → 所持 ${inv(id)}</div></div>
      <button class="btn" data-act="cook" data-id="${id}" data-n="1" ${ok?'':'disabled'}>作る</button><button class="btn" data-act="cook" data-id="${id}" data-n="5" ${ok?'':'disabled'}>×5</button></div>`;
  }
  h += h2('chest', 'アイテムボックス') + `<div class="inv">` + (Object.keys(S.inv).length ? Object.entries(S.inv).map(([k,n]) => itemChip(k,n)).join('') : '<span class="sub">空っぽ</span>') + `</div>`;
  if (Object.keys(S.inv).some(k => ITEMS[k].val > 0 && !ITEMS[k].rare)) h += `<div style="margin-top:8px"><button class="btn" data-act="sellSurplus">余りを売る（各${S.keep}個は残す。レア素材は売らない）</button></div>`;
  return h;
}
function huntStatus(hu) {
  const m = mon(hu.hunt.mon), ph = Scenes.phase(hu, now());
  const who = hu.hunt.leader !== undefined ? `（${S.hunters[hu.hunt.leader].name}のパーティ）` : hu.hunt.party?.length > 1 ? `（${hu.hunt.party.length}人パーティ）` : '';
  return {go:`${m.area}へ移動中`, hunt:`${hu.hunt.tmp ? '歴戦の' : ''}${m.name}と交戦中！`, back:`村へ帰還中`}[ph.name] + who;
}
const hunterTags = hu => `<span class="tag">Lv${hu.lv}</span><span class="tag">${ic(W(hu).icon, 12)}${wname(hu)}+${hu.wp}</span>${hu.ar ? `<span class="tag">${ic('armor', 12)}${ARMORS[hu.ar].skill}</span>` : ''}<span class="tag">火力${Math.round(power(hu,'none'))}</span>`;
function viewHunt() {
  let h = `<div class="scene"><canvas id="worldmap"></canvas></div><div class="sub center">狩り場をタップでクエスト受注。拠点の小屋をタップで報告を受け取る</div>`;
  const tp = temperedAt(now()), nextLock = MONS.find(m => !unlocked(m));
  h += `<div class="card"><div class="row">${ic('hr', 24)}<div class="grow">ハンターランク <b class="gold">HR${S.hr}</b> <span class="small">あと ${hrNeed(S.hr) - Math.floor(S.hrp)} HRP</span>
    <div class="bar"><i style="width:${S.hrp/hrNeed(S.hr)*100}%;background:var(--acc)"></i></div>
    <div class="sub">${nextLock ? '次の狩り場：' + lockText(nextLock) : 'すべての狩り場を解放済み'}</div></div></div>
    ${tp ? `<div class="row tmpbox">${ic('mark', 24)}<div class="grow"><b>歴戦個体が出現中：</b>${mon(tp.mon).area}の${mon(tp.mon).name}<div class="sub">必要火力×${TEMPER_REQ}・報酬2倍・レア2倍・歴戦の証　あと<span data-left="${tp.end}"></span></div></div></div>`
      : `<div class="sub" style="margin-top:4px">${ic('mark')} ${S.hr < TEMPER_HR ? `HR${TEMPER_HR}になると、強くて報酬の多い「歴戦個体」が現れます` : '歴戦個体は次の狩り場がそろうと現れます'}</div>`}</div>`;
  if (S.jobs.guild) {
    const opt = [['off','手動'], ['repeat','同じクエストを繰り返す'], ...(S.jobs.guild >= 2 ? [['auto','おまかせ派遣']] : [])];
    h += h2('bell', '受付嬢への指示') + `<div class="seg">${opt.map(([k,n]) => `<button class="btn ${S.guild===k?'on':''}" data-act="guild" data-id="${k}">${n}</button>`).join('')}</div>
      <div class="sub" style="margin-top:4px">${{off:'帰還報告は自分で受け取ります。', repeat:'報告を自動で受け取り、同じ顔ぶれで同じクエストへ再出発します。', auto:'報告を自動で受け取り、手の空いたハンターを成功率70%以上で一番手強い狩り場へ送ります（未達成の狩猟依頼があれば優先）。'}[S.guild]}</div>`;
  }
  h += h2('helm', 'ハンターたち');
  S.hunters.forEach((hu,i) => {
    h += `<div class="card"><div class="row">${ic(W(hu).icon, 24)}<div class="grow"><b>${hu.name}</b> ${hunterTags(hu)}
      <div class="bar"><i style="width:${hu.xp/needXp(hu.lv)*100}%;background:var(--acc)"></i></div></div></div>`;
    if (hu.done) h += `<button class="btn pri" style="width:100%;margin-top:8px" data-act="claim" data-i="${i}">帰還報告を見る</button>`;
    else if (hu.hunt) { const m = mon(hu.hunt.mon);
      h += `<div class="row" style="margin-top:8px">${monIcon(m.id, 32)}<div class="grow"><span data-status="${i}">${huntStatus(hu)}</span>${hu.hunt.meal?' '+ic(MEALS[hu.hunt.meal].icon):''}</div><span class="small" data-left="${hu.hunt.end}"></span></div>${bar(hu.hunt.start, hu.hunt.end)}`; }
    else h += `<button class="btn pri" style="width:100%;margin-top:8px" data-act="dispatch" data-i="${i}">クエストに出発</button>`;
    h += `</div>`;
  });
  if (S.hunters.filter(x => x.done).length > 1) h += `<button class="btn" data-act="claimAll">まとめて受け取る</button>`;
  h += h2('book', '狩猟記録') + `<div class="log card">${S.log.length ? S.log.map(l=>`<div>${l}</div>`).join('') : '<span class="sub">まだクエストに出ていません</span>'}</div>`;
  return h;
}
function viewForge() {
  let h = h2('anvil', '加工屋：武器の強化と防具づくり') + `<div class="sub">武器は+5ごとにレア素材。防具はモンスターごとのシリーズで、1人1つ装備するとスキルが付きます（Lv3には歴戦の証）。</div>`;
  if (S.jobs.smith) h += `<div class="seg" style="margin-bottom:6px"><button class="btn ${S.autoForge?'on':''}" data-act="autoForge">${ic('anvil')} 弟子の自動強化 ${S.autoForge?'ON':'OFF'}</button></div>`;
  S.hunters.forEach((hu,i) => {
    const c = forgeCost(hu), next = {...hu, wp:hu.wp+1};
    h += `<div class="card"><div class="row">${ic(W(hu).icon, 32)}<div class="grow"><b>${hu.name}</b>　${wname(hu)} +${hu.wp} → ${wname(next)} +${hu.wp+1}<div class="sub">火力 ${Math.round(power(hu,'none'))} → ${Math.round(power(next,'none'))}</div>
      <div class="small"><span class="${S.zeny>=c.zeny?'good':'bad'}">${zny(c.zeny)}</span> ${Object.entries(c.need).map(([k,n])=>`<span class="${inv(k)>=n?'good':'bad'}">${iic(k)}${ITEMS[k].name}${inv(k)}/${n}</span>`).join(' ')}</div></div>
      <button class="btn pri" data-act="forge" data-i="${i}" ${canPay(c)?'':'disabled'}>強化</button></div>
      <div class="row" style="margin-top:6px"><button class="btn grow" data-act="wtModal" data-i="${i}">${ic(W(hu).icon)} 武器種：${W(hu).name}</button>
      <button class="btn grow" data-act="armorModal" data-i="${i}">${ic('armor')} ${hu.ar ? `${ARMORS[hu.ar].skill} Lv${hu.arm[hu.ar]}` : '防具を作る'}</button></div></div>`;
  });
  return h;
}
// 1時間あたりの見込み（村人の仕事ぶり）
function production() {
  const out = {}, add = (k, n) => out[k] = (out[k] || 0) + n;
  if (S.jobs.farm) for (const p of S.plots) if (p.crop) add(p.crop, 3600e3 / growMs(p.crop) * CROPS[p.crop].yield * (S.jobs.farm >= 2 ? 1.5 : 1));
  const per = {rock:{stone:1.5}, tree:{wood:2.5, honey:.08}, forage:{mushroom:1.5, herb:.5, berry:.1}};
  for (const n of S.nodes) if (autoNode(n.type)) {
    const k = 3600e3 / nodeRegen(n);
    for (const [id, v] of Object.entries(per[n.type])) add(id, v * k);
    if (n.type === 'rock') { let left = 1; for (let tier = S.up.mine; tier >= 0; tier--) { const p = [.7,.45,.3,.15][tier]; add(ORES[tier], k * left * p); left *= 1 - p; } }
  }
  let zeny = 0;
  if (guildOn()) for (const h of S.hunters) if (h.hunt && h.hunt.leader === undefined) {
    const hs = partyOf(h), m = mon(h.hunt.mon), c = chanceP(hs, m, h.hunt.meal, h.hunt.tmp);
    zeny += (c * m.zeny * (h.hunt.tmp ? 2 : 1) * (1 + .3 * (hs.length - 1)) + (1 - c) * m.zeny * .1) * 3600e3 / (h.hunt.end - h.hunt.start);
  }
  return {out, zeny};
}
function viewFacility() {
  const P = production();
  const list = Object.entries(P.out).filter(([,n]) => n >= .05).map(([k,n]) => `<span class="chip">${iic(k)} ${n >= 10 ? Math.round(n) : n.toFixed(1)}</span>`).join('');
  let h = h2('clock', '村の生産（1時間あたりの見込み）') + `<div class="card">${list || P.zeny ? `<div class="inv">${P.zeny ? `<span class="chip gold">${zny(P.zeny)}（狩猟）</span>` : ''}${list}</div>` : '<span class="sub">まだ自動で働く村人がいません。下で雇いましょう。</span>'}
    ${S.jobs.trade ? `<div class="sub" style="margin-top:4px">${ic('bag')} 行商人：次の売却まで ${mmss(TRADE_EVERY - (now() - S.tradeAt))}（各${S.keep}個は残す・売値×${tradeMult()}）</div>` : ''}</div>`;
  h += h2('bell', '村人を雇う（自動化）');
  for (const j of JOBS) {
    const l = S.jobs[j.id], done = l >= j.max, c = done ? null : j.cost(l);
    const eff = j.d.slice(0, l).map(x => `<div class="sub good">✓ ${x}</div>`).join('');
    h += `<div class="card"><div class="row">${ic(j.icon, 32)}<div class="grow">${j.n} <span class="tag">Lv${l}/${j.max}</span>${eff}${done ? '' : `<div class="sub">${l ? '次：' : ''}${j.d[l]}</div><div class="small">${needHtml(c)}</div>`}</div>
      <button class="btn ${done?'':'pri'}" data-act="job" data-id="${j.id}" ${(!done && canPay(c))?'':'disabled'}>${done?'最大':(l?'昇格 ':'雇う ')+zny(c.zeny)}</button></div></div>`;
  }
  h += h2('house', '村の施設');
  for (const u of UPS) {
    const l = S.up[u.id], done = l >= u.max, c = done ? null : u.cost(l);
    h += `<div class="card row">${ic(u.icon, 24)}<div class="grow">${u.n} <span class="tag">${l}/${u.max}</span><div class="sub">${u.id==='mine'?`いま：${MINE_NAMES[l]}　`:''}${u.d}</div>${c?`<div class="small">${needHtml(c)}</div>`:''}</div>
      <button class="btn" data-act="up" data-id="${u.id}" ${(!done && canPay(c))?'':'disabled'}>${done?'完了':zny(c.zeny)}</button></div>`;
  }
  return h;
}
function viewDex() {
  let h = h2('book', 'モンスター図鑑');
  MONS.forEach((m, i) => {
    const d = S.dex[m.id];
    if (!unlocked(m)) {
      h += `<div class="card sub row">${ic('lock', 24)}<div>？？？（${lockText(m)}）</div></div>`; return;
    }
    h += `<div class="card"><div class="row">${monIcon(m.id, 48)}<div class="grow"><b>${m.name}</b> <span class="sub">${m.cls}／${m.area}</span><div><span class="tag">必要火力${m.req}</span><span class="tag">経験値はLv${m.cap}まで</span><span class="tag">${ic('armor',12)}${m.wpre}シリーズ：${ARMORS[m.id].skill}</span></div>
      <div class="sub">討伐 ${d?.n||0} ／ 失敗 ${d?.fail||0} ／ ${ic('crown')}${d?.crown||0} ／ ${ic('rare')}${d?.rare||0}　レア確定まで あと${PITY - (d?.dry||0)}回</div></div></div>
      <div class="inv" style="margin-top:6px">${['c','u','r'].map(k=>itemChip(m.id+'_'+k, inv(m.id+'_'+k))).join('')}</div></div>`;
  });
  const got = SOUVENIRS.filter(x => S.souv[x.id]).length;
  h += `<h2>🎁 おみやげ（${got}/${SOUVENIRS.length}）</h2><div class="souv">` + SOUVENIRS.map(x => S.souv[x.id]
    ? `<button class="sv" data-act="souv" data-id="${x.id}">${x.emoji}<small>${x.name}</small></button>`
    : `<div class="sv dim">❔<small>？？？</small></div>`).join('') + `</div>`;
  return h;
}
function viewSet() {
  const mealBtns = ['none','bento','nabe','feast'].map(k => `<button class="btn ${S.mealPref===k?'on':''}" data-act="meal" data-id="${k}">${MEALS[k].icon?ic(MEALS[k].icon):''} ${MEALS[k].name}</button>`).join('');
  let h = `<h2>出発時に使う料理（在庫があれば自動で消費）</h2><div class="seg">${mealBtns}</div>`;
  h += `<h2>売るときに残す数（各アイテム）</h2><div class="seg">${[10,20,50,100].map(n => `<button class="btn ${S.keep===n?'on':''}" data-act="keep" data-n="${n}">${n}個</button>`).join('')}</div>`;
  const C = Sound.cfg;
  h += `<h2>サウンド</h2><div class="seg"><button class="btn ${C.bgm?'on':''}" data-act="snd" data-k="bgm">BGM ${C.bgm?'ON':'OFF'}</button><button class="btn ${C.sfx?'on':''}" data-act="snd" data-k="sfx">効果音 ${C.sfx?'ON':'OFF'}</button></div>
  <div class="row" style="margin-top:6px"><span class="small">音量</span><input id="vol" class="grow" type="range" min="0" max="1" step="0.05" value="${C.vol}"></div>`;
  h += `<h2>放置の上限</h2><div class="card small">アプリを閉じていても最大 ${capMs()/3600e3} 時間分まで進みます。</div>
  <h2>セーブデータ（この端末のブラウザ内に保存）</h2>
  <div class="seg"><button class="btn" data-act="export">書き出し（コピー）</button><button class="btn" data-act="import">読み込み</button><button class="btn" data-act="reset" style="color:var(--ng)">最初から</button></div>
  <textarea id="io" placeholder="書き出し／読み込み用"></textarea>
  <div class="sub" style="margin-top:8px">機種変更やバックアップは「書き出し」の文字列を保存し、新しい端末で貼り付けて「読み込み」。<br>iPhoneはホーム画面に追加して遊ぶと、データが消えにくくなります。</div>`;
  return h;
}
function renderHeader() {
  $('#zeny').innerHTML = `<span class="hrb">${ic('hr')}HR${S.hr}</span> ${zny(S.zeny)}`;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  const n = S.hunters.filter(h => h.done).length, b = $('#badge'); b.hidden = !n; b.textContent = n;
  const q = (S.board?.quests || []).filter(questReady).length, bv = $('#badgeV'); bv.hidden = !q; bv.textContent = q;
}
const VIEWS = {village:viewVillage, hunt:viewHunt, forge:viewForge, fac:viewFacility, dex:viewDex, set:viewSet};
function render() {
  renderHeader();
  const y = window.scrollY; $('#view').innerHTML = VIEWS[tab](); window.scrollTo(0, y);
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
function toast(html, gold) { const d = document.createElement('div'); d.className = 'toast' + (gold?' gold':''); d.innerHTML = html; $('#toasts').append(d); setTimeout(() => d.remove(), 3100); }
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
    return `<div class="loot ${it.rare?'rarebox':''}" style="animation-delay:${d.toFixed(2)}s">${ic(it.icon, 20)} ${it.name} ×${n}</div>`;
  }).join('');
}
const delayed = (html, s, cls='') => `<div class="loot ${cls}" style="animation-delay:${s.toFixed(2)}s">${html}</div>`;
function showResultModal(r) {
  const m = mon(r.mon);
  if ((r.rare || r.crown) && navigator.vibrate) navigator.vibrate([60,40,120]);
  const n = Object.keys(r.items).length, end = .4 + n * .2 + (r.rare ? .6 : 0);
  const sv = r.souv && SOUVENIRS.find(x => x.id === r.souv);
  Sound.sfx(r.ok ? 'ok' : 'fail'); if (r.rare || r.crown || r.unlock) setTimeout(() => Sound.sfx('rare'), 700);
  openModal(`<div class="reveal"><div class="qc ${r.ok?'':'ng'}">${r.ok?'クエストクリア！':'クエスト失敗…'}</div>${r.tmp?`<div class="tmptag big">${ic('mark',16)} 歴戦個体</div>`:''}<div class="big">${monIcon(m.id, 96, 'bob')}</div><h3>${r.hunter}の報告：${m.name}${r.ok?'を狩猟':'を仕留め損ねた'}</h3>
    <div class="sub">「${r.note}」</div>
    <div class="gold big2">${ic('coin', 24)} +<span data-count="${r.zeny}">0</span>z</div>
    ${r.first?delayed('初討伐ボーナス ×3！', .3, 'gold'):''}
    ${r.guarded?delayed(`${ic('w_lance')} ランスで耐えて、報酬の一部を持ち帰った`, .3):''}
    ${n?delayed('― 剥ぎ取り ―', .25, 'sub'):''}
    ${lootHtml(r.items, .3)}
    ${r.crown?delayed(`${ic('crown', 24)} 金冠サイズ！`, end, 'crown'):''}
    ${r.rare?delayed(`${ic('rare', 24)} レア素材ゲット！`, end + .2, 'rarebox'):''}
    ${sv?delayed(`おみやげ：${sv.emoji} ${sv.name}${r.souvNew?' <span class="new">NEW!</span>':''}<div class="sub">${sv.text}</div>`, end + .4):''}
    ${r.hrUp?delayed(`${ic('hr', 24)} ハンターランクが HR${r.hrUp} に上がった！`, end + .5, 'crown'):''}
    ${r.unlock?delayed(`${ic('map', 20)} 新しい狩り場が解放：${monIcon(r.unlock, 32)} ${mon(r.unlock).area}の${mon(r.unlock).name}`, end + .6, 'gold'):''}
    <button class="btn pri" style="margin-top:14px;width:100%" data-act="close">OK</button></div>`);
}
function showReportModal(rep, title) {
  if (rep.hunts) Sound.sfx(rep.rares || rep.crowns || rep.unlocks.length ? 'rare' : 'ok');
  const n = Object.keys(rep.items).length;
  let d = .5 + n * .15 + (rep.rares ? .6 : 0);
  const next = () => (d += .35);
  const souvs = [...new Set(rep.souv)].map(id => SOUVENIRS.find(x => x.id === id));
  openModal(`<div class="reveal"><h3>${title}</h3>
    ${rep.hunts?`<div>${ic('helm')} クエスト ${rep.hunts}回（クリア ${rep.ok}）</div>`:''}
    ${rep.hunts||rep.sold?`<div class="gold big2">${ic('coin', 24)} +<span data-count="${rep.zeny + rep.sold}">0</span>z</div>`:''}
    ${rep.sold?delayed(`${ic('bag')} 行商人の売り上げ ${fmt(rep.sold)}z`, .3):''}
    ${Object.keys(rep.crops).length?delayed(`${ic('hoe')} ${itemsLine(rep.crops)}`, .3):''}
    ${Object.keys(rep.gathered).length?delayed(`${ic('pick')} ${itemsLine(rep.gathered)}`, .3):''}
    ${Object.keys(rep.cooked).length?delayed(`${ic('nabe')} 作り置き ${itemsLine(rep.cooked)}`, .3):''}
    ${lootHtml(rep.items, .3)}
    ${rep.quests?delayed(`${ic('scroll')} 依頼達成 ×${rep.quests}`, next(), 'gold'):''}
    ${rep.tmp?delayed(`${ic('mark')} 歴戦個体を狩猟 ×${rep.tmp}`, next(), 'gold'):''}
    ${rep.hrUp.length?delayed(`${ic('hr')} ハンターランク HR${rep.hrUp[rep.hrUp.length-1].hr} に！（ランク報酬 +${fmt(rep.hrUp.reduce((a,x)=>a+x.z,0))}z）`, next(), 'crown'):''}
    ${rep.forged.length?delayed(`${ic('anvil')} 武器強化：${rep.forged.slice(-3).join('、')}${rep.forged.length>3?' ほか':''}`, next(), 'good'):''}
    ${rep.lv.length?delayed(`レベルアップ：${rep.lv.join('、')}`, next(), 'good'):''}
    ${rep.crowns?delayed(`${ic('crown')} 金冠 ×${rep.crowns}`, next(), 'crown'):''}
    ${rep.rares?delayed(`${ic('rare')} レア素材 ×${rep.rares}！`, next(), 'rarebox'):''}
    ${rep.first.length?delayed(`初討伐：${rep.first.map(i=>mon(i).name).join('、')}`, next(), 'gold'):''}
    ${rep.unlocks.length?delayed(`${ic('map')} 解放：${rep.unlocks.map(i=>mon(i).area+'の'+mon(i).name).join('、')}`, next(), 'gold'):''}
    ${souvs.length?delayed(`おみやげ：${souvs.map(s=>s.emoji+s.name).join('、')}`, next()):''}
    <button class="btn pri" style="margin-top:14px;width:100%" data-act="close">受け取る</button></div>`);
}
// 起動中に届いた結果: 普通の結果はトースト（最大3件）、特別な結果は1件だけ演出つきで見せる
function announceLive(rep) {
  if (rep.sold) { toast(`${ic('bag')} 行商人が余りを売った +${fmt(rep.sold)}z`); Sound.sfx('coin'); }
  if (rep.quests) { toast(`${ic('bell')} 受付嬢が依頼の達成を報告しました`, true); Sound.sfx('quest'); }
  for (const f of rep.forged) toast(`${ic('anvil')} 弟子が武器を強化：${f}`, true);
  const special = rep.live.filter(r => r.first || r.unlock || r.crown || r.rare || r.souvNew || r.hrUp || r.tmp);
  const shown = special.length && !modalOpen() ? special[special.length-1] : null;
  if (shown) showResultModal(shown);
  for (const x of rep.hrUp) if (shown?.hrUp !== x.hr) { toast(`${ic('hr')} HR${x.hr} に上がった！ ランク報酬 +${fmt(x.z)}z`, true); Sound.sfx('level'); }
  for (const id of rep.unlocks) if (shown?.unlock !== id) toast(`${ic('map')} 新しい狩り場：${mon(id).area}の${mon(id).name}`, true);
  const normal = rep.live.filter(r => r !== shown);
  normal.slice(0, 3).forEach(r => toast(`${monIcon(r.mon, 16)} ${r.tmp?'歴戦 ':''}${r.hunter} ${r.ok?'クリア':'失敗'} +${fmt(r.zeny)}z${r.crown?' '+ic('crown'):''}${r.rare?' '+ic('rare'):''}`, r.rare || r.crown));
  if (normal.length > 3) toast(`ほか ${normal.length - 3} 件の帰還報告`);
  for (const l of rep.lv) toast('レベルアップ！ ' + l, true);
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
    `<div class="card row">${ic(c.icon, 24)}<div class="grow">${c.name}${p.crop===k?' <span class="tag">いま植えている</span>':''}<div class="sub">${Math.round(growMs(k)/1000)}秒 → ×${c.yield}</div></div>
     <button class="btn pri" data-act="plantDo" data-i="${i}" data-id="${k}" ${p.crop===k?'disabled':''}>植える</button></div>`).join('') +
    `<button class="btn" style="width:100%" data-act="close">やめる</button>`);
}
function harvest(i) {
  const p = S.plots[i];
  if (!p.crop || S.jobs.farm || now() - p.at < growMs(p.crop)) return false;
  addInv(p.crop, CROPS[p.crop].yield); p.at = now(); p.ready = false; return true;
}
// 派遣の編成画面。draft.members: 連れていくハンター（先頭がリーダー）、draft.mon: 地図から選んだ狩り場
let draft = {members: [], mon: null};
const idleHunters = () => S.hunters.map((h,i) => ({h,i})).filter(o => !o.h.hunt && !o.h.done);
const pctClass = p => p >= 75 ? 'good' : p >= 50 ? 'gold' : 'bad';
function partyPicker() {
  const idle = idleHunters();
  return `<div class="sub">パーティ（最大${PARTY_MAX}人。組むと成功率↑、報酬は1回分を山分け）</div><div class="seg" style="margin:4px 0 8px">` +
    idle.map(o => `<button class="btn ${draft.members.includes(o.i)?'on':''}" data-act="pt" data-i="${o.i}">${draft.members.includes(o.i)?'✔ ':''}${ic(W(o.h).icon)}${o.h.name} <span class="small">火力${Math.round(power(o.h,'none'))}</span></button>`).join('') + `</div>`;
}
function dispatchModal() {
  draft.members = draft.members.filter(i => !S.hunters[i]?.hunt && !S.hunters[i]?.done);
  if (!draft.members.length) { const o = idleHunters()[0]; if (!o) { closeModal(); toast('待機中のハンターがいません'); return; } draft.members = [o.i]; }
  const hs = draft.members.map(i => S.hunters[i]), meal = S.mealPref !== 'none' && inv(S.mealPref) > 0 ? S.mealPref : 'none';
  const n = hs.length, names = hs.map(h => h.name).join('・');
  const row = m => { const tmp = isTempered(m.id, now()), p = Math.round(chanceP(hs, m, meal, tmp) * 100), noXp = hs.every(h => h.lv >= m.cap);
    return `<div class="card row ${tmp?'tmpcard':''}">${monIcon(m.id, 40)}<div class="grow">${tmp?`<span class="tmptag">${ic('mark',12)}歴戦</span> `:''}<b>${m.name}</b> <span class="tag">必要${Math.round(reqOf(m, tmp))}</span><div class="sub">${m.area}／所要 ${mmss(durOf(hs, m))} ／ 成功率 <span class="${pctClass(p)}">${p}%</span> ／ 約${fmt(m.zeny*(1+.3*(n-1))*(tmp?2:1))}z${noXp?' ／ 経験値なし':''}</div></div><button class="btn pri" data-act="go" data-id="${m.id}">受注</button></div>`; };
  let h;
  if (draft.mon) {
    const m = mon(draft.mon), there = S.hunters.filter(x => x.hunt?.mon === m.id);
    h = `<div class="reveal">${monIcon(m.id, 80, 'bob')}<h3>${m.area}：${m.name}の狩猟</h3><div class="sub">${m.cls}</div>${there.length ? `<div class="small">いま ${there.map(x => x.name).join('、')} が向かっています</div>` : ''}</div>` + partyPicker() + row(m);
  } else {
    const locked = MONS.find(m => !unlocked(m));
    h = `<h3>${names}のクエスト受注</h3>` + partyPicker() + MONS.filter(unlocked).map(row).join('') +
      (locked ? `<div class="card sub">${ic('lock')} ？？？ … ${lockText(locked)}</div>` : '');
  }
  const sup = n > 1 ? tsum(hs, 'support') : 0, stun = tmax(hs, 'stun');
  const bonus = [sup ? `援護射撃+${Math.round(sup*100)}%` : '', stun ? `成功率+${Math.round(stun*100)}%` : ''].filter(Boolean).join('・');
  h += `<div class="sub">火力合計 ${Math.round(partyPower(hs, meal))}${n > 1 ? `（${n}人パーティ：合計×${(1-.1*(n-1)).toFixed(1)}）` : ''}${bonus ? ` ／ ${bonus}` : ''}${meal !== 'none' ? ` ／ ${ic(MEALS[meal].icon)}${MEALS[meal].name}を持たせます` : ''}</div>
    <button class="btn" style="width:100%;margin-top:8px" data-act="close">やめる</button>`;
  openModal(h);
}
function regionModal(id) { draft = {members: draft.members, mon: id}; dispatchModal(); }
function wtModal(i) {
  const h = S.hunters[i];
  openModal(`<h3>${h.name}の武器種</h3><div class="sub">持ち替えは無料。強化段階（+${h.wp}）はそのまま引き継ぎます。</div>` + Object.entries(WEAPONS).map(([k, w]) =>
    `<div class="card row">${ic(w.icon, 32)}<div class="grow">${w.name}${h.wt===k?' <span class="tag gold">装備中</span>':''}<div class="sub">${w.d}</div></div>
     <button class="btn pri" data-act="wt" data-i="${i}" data-id="${k}" ${h.wt===k?'disabled':''}>持つ</button></div>`).join('') +
    `<button class="btn" style="width:100%" data-act="close">やめる</button>`);
}
function armorModal(i) {
  const h = S.hunters[i];
  const rows = MONS.filter(m => unlocked(m) || h.arm[m.id]).map(m => {
    const A = ARMORS[m.id], l = h.arm[m.id] || 0, c = l < 3 ? armorCost(m.id, l) : null, eq = h.ar === m.id;
    return `<div class="card"><div class="row">${monIcon(m.id, 32)}<div class="grow">${m.wpre}シリーズ ${l ? `<span class="tag">Lv${l}</span>` : ''}${eq ? '<span class="tag gold">装備中</span>' : ''}
      <div class="sub">スキル「${A.skill}」 ${l ? A.d(l) : ''}${l < 3 ? `${l ? ' → ' : ''}<span class="good">${A.d(l+1)}</span>` : ''}</div>
      ${c ? `<div class="small"><span class="${S.zeny>=c.zeny?'good':'bad'}">${zny(c.zeny)}</span> ${needHtml(c)}</div>` : ''}</div></div>
      <div class="row" style="margin-top:4px">${c ? `<button class="btn pri grow" data-act="armor" data-i="${i}" data-id="${m.id}" ${canPay(c)?'':'disabled'}>${l ? '強化' : '作る'}</button>` : ''}
      ${l ? `<button class="btn grow" data-act="armEq" data-i="${i}" data-id="${eq ? '' : m.id}">${eq ? '外す' : '装備する'}</button>` : ''}</div></div>`;
  }).join('');
  openModal(`<h3>${h.name}の防具</h3><div class="sub">いま：${armorName(h)}${h.ar ? `（${ARMORS[h.ar].skill}：${ARMORS[h.ar].d(h.arm[h.ar])}）` : ''}</div>${rows}<button class="btn" style="width:100%" data-act="close">とじる</button>`);
}
// 風景・地図のタップ
function sceneTap(hit) {
  Sound.sfx('tap');
  if (hit.act === 'node') {
    const n = S.nodes[hit.i], job = JOBS.find(j => j.id === NODES[n.type].job);
    if (autoNode(n.type)) { toast(`${ic(job.icon)} ${job.n}が自動で集めています`); return; }
    const got = gatherNode(hit.i);
    if (!got) { toast(`${NODES[n.type].name}はまだ回復中（あと${mmss(nodeRegen(n) - (now() - n.at))}）`); return; }
    Sound.sfx(n.type === 'rock' ? 'forge' : 'pop'); if (got.gem) Sound.sfx('rare');
    Scenes.floaty(hit, itemsLine(got));
    save(); render(); return;
  }
  if (hit.act === 'villager') { const j = JOBS.find(x => x.id === hit.id); toast(`${ic(j.icon)} ${j.n} Lv${S.jobs[j.id]}：${j.d.slice(0, S.jobs[j.id]).join('／')}`); return; }
  if (hit.act === 'plot') { const r = actions.plot({dataset:{i:hit.i}}); save(); if (r !== false) render(); return; }
  if (hit.act === 'claim') { claim(hit.i); return; }
  if (hit.act === 'dispatch') { actions.dispatch({dataset:{i:hit.i}}); return; }
  if (hit.act === 'region') { regionModal(hit.id); return; }
  if (hit.act === 'home') { const i = S.hunters.findIndex(h => h.done); if (i >= 0) claim(i); else toast('報告待ちのハンターはいません'); }
}
const actions = {
  close: closeModal,
  plot(el) {
    const i = +el.dataset.i;
    if (harvest(i)) { const c = CROPS[S.plots[i].crop]; toast(`${ic(c.icon)} ×${c.yield}`); Sound.sfx('pop'); return; }
    if (S.jobs.farm && S.plots[i].crop && now() - S.plots[i].at >= growMs(S.plots[i].crop)) return;
    plantModal(i);
  },
  plantDo(el) { const p = S.plots[+el.dataset.i]; p.crop = el.dataset.id; p.at = now(); p.ready = false; S.lastCrop = p.crop; closeModal(); },
  plantAll() { for (const p of S.plots) if (!p.crop) { p.crop = S.lastCrop; p.at = now(); p.ready = false; } },
  harvestAll() {
    const got = {};
    S.plots.forEach((p,i) => { const c = p.crop; if (harvest(i)) got[c] = (got[c]||0) + CROPS[c].yield; });
    if (Object.keys(got).length) { toast(itemsLine(got)); Sound.sfx('pop'); }
  },
  cook(el) {
    const id = el.dataset.id, m = MEALS[id]; let made = 0;
    while (made < +el.dataset.n && mealCan(id)) { cookOne(id); made++; }
    if (made) toast(`${ic(m.icon)} ${m.name}を${made}つ作った`);
  },
  sellSurplus() { const g = sellSurplus(); toast(g ? `${ic('coin')} +${fmt(g)}z で売却` : '売る余りはありません'); if (g) Sound.sfx('coin'); },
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
    toast(`${hs.map(h => h.name).join('・')}が${m.area}へ出発！`);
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
    const rep = newReport(); questDo(q, rep);
    toast(`${ic('scroll')} クエスト達成！ ${rewardText(q)}`, true); Sound.sfx('quest');
    announceLive(rep);
    if (Object.keys(q.reward).some(k => ITEMS[k].rare) && navigator.vibrate) navigator.vibrate([60,40,120]);
  },
  forge(el) { const h = S.hunters[+el.dataset.i], c = forgeCost(h); if (!canPay(c)) return; pay(c); h.wp++; toast(`${ic('anvil')} ${h.name}の${wname(h)}が+${h.wp}に！`, true); Sound.sfx('forge'); if (navigator.vibrate) navigator.vibrate(40); },
  wtModal(el) { wtModal(+el.dataset.i); return false; },
  armorModal(el) { armorModal(+el.dataset.i); return false; },
  armor(el) {
    const i = +el.dataset.i, h = S.hunters[i], id = el.dataset.id, l = h?.arm[id] || 0;
    if (!h || !ARMORS[id] || l >= 3) return false;
    const c = armorCost(id, l); if (!canPay(c)) return false;
    pay(c); h.arm[id] = l + 1; if (!h.ar || l === 0) h.ar = id;
    toast(`${ic('armor')} ${h.name}の${mon(id).wpre}シリーズが${l ? 'Lv' + (l+1) + 'に！' : '完成！'}「${ARMORS[id].skill}」`, true); Sound.sfx('forge');
    save(); render(); armorModal(i); return false;
  },
  armEq(el) { const i = +el.dataset.i, h = S.hunters[i]; h.ar = el.dataset.id && h.arm[el.dataset.id] ? el.dataset.id : null; save(); render(); armorModal(i); return false; },
  wt(el) { const h = S.hunters[+el.dataset.i]; if (!h || !WEAPONS[el.dataset.id]) return; h.wt = el.dataset.id; closeModal(); toast(`${ic(W(h).icon)} ${h.name}は${W(h).name}に持ち替えた`); },
  up(el) {
    const u = UPS.find(x => x.id === el.dataset.id), l = S.up[u.id]; if (!u || l >= u.max) return;
    const c = u.cost(l); if (!canPay(c)) return;
    pay(c); S.up[u.id]++;
    if (u.id === 'plots') S.plots.push({crop:null, at:0});
    if (u.id === 'hire') S.hunters.push(newHunter(S.hunters.length, Math.max(0, Math.max(...S.hunters.map(h => h.wp)) - 3)));
    toast(`${ic(u.icon)} ${u.n} を強化`, true); Sound.sfx('coin');
  },
  job(el) {
    const j = JOBS.find(x => x.id === el.dataset.id); if (!j) return;
    const l = S.jobs[j.id]; if (l >= j.max) return;
    const c = j.cost(l); if (!canPay(c)) return;
    pay(c); S.jobs[j.id]++;
    // 雇った瞬間から働くよう、今の時点で溜まっている分を整える
    if (j.id === 'farm' && l === 0) S.plots.forEach(p => { if (p.crop && now() - p.at >= growMs(p.crop)) { addInv(p.crop, CROPS[p.crop].yield); p.at = now(); p.ready = false; } });
    if (NODES[Object.keys(NODES).find(k => NODES[k].job === j.id)] && l === 0) S.nodes.forEach(n => { if (NODES[n.type].job === j.id && nodeReady(n)) { for (const [k,v] of Object.entries(gatherRoll(n.type))) addInv(k, v); n.at = now(); } });
    if (j.id === 'trade' && l === 0) S.tradeAt = now();
    if (j.id === 'guild' && l === 0) S.guild = 'repeat';
    if (j.id === 'guild' && l === 1) S.guild = 'auto';
    toast(`${ic(j.icon)} ${j.n}が${l ? 'Lv' + (l + 1) + 'に！' : '村にやってきた！'}`, true); Sound.sfx('level');
  },
  guild(el) { if (el.dataset.id === 'auto' && S.jobs.guild < 2) return; S.guild = el.dataset.id; },
  autoForge() { S.autoForge = !S.autoForge; },
  keep(el) { S.keep = +el.dataset.n; },
  souv(el) { const x = SOUVENIRS.find(s => s.id === el.dataset.id); openModal(`<div class="reveal"><div class="big">${x.emoji}</div><h3>${x.name}</h3><div class="sub">${x.text}</div><div class="sub">これまでに ${S.souv[x.id]} 個</div><button class="btn pri" style="margin-top:14px;width:100%" data-act="close">とじる</button></div>`); return false; },
  meal(el) { S.mealPref = el.dataset.id; },
  snd(el) { Sound.set(el.dataset.k, !Sound.cfg[el.dataset.k]); },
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
      o.lastSeen = now(); S = o; if (!S.seenUnlock) S.seenUnlock = MONS.filter(unlocked).map(m => m.id); save(); toast('読み込みました', true);
    } catch(e) { toast('読み込み失敗：文字列を確認してください'); return false; }
  },
  reset() { if (confirm('本当に最初からやり直しますか？')) { S = fresh(); ensureBoard(); save(); tab = 'village'; } },
};
const QUIET = ['claim','forge','quest','up','job','sellSurplus'];
document.addEventListener('click', e => {
  const t = e.target.closest('[data-tab],[data-act]'); if (!t || t.disabled) return;
  if (t.dataset.tab) { tab = t.dataset.tab; Sound.scene(tab); Sound.sfx('tap'); render(); window.scrollTo(0, 0); return; }
  const f = actions[t.dataset.act];
  if (f) { if (!QUIET.includes(t.dataset.act)) Sound.sfx('tap'); const r = f(t); save(); if (r !== false) render(); }
});

document.addEventListener('input', e => { if (e.target.id === 'vol') Sound.set('vol', +e.target.value); });
window.Game = {get S() { return S; }, temperedAt, MONS, CROPS, NODES, JOBS, growMs, unlocked, sceneTap, nodeRegen, autoNode};

// ================= 起動 =================
document.querySelectorAll('[data-ic]').forEach(el => el.outerHTML = ic(el.dataset.ic, +el.dataset.size || 20));
S = load();
// 旧セーブ: 既に開いている狩り場は「お知らせ済み」にする
if (!S.seenUnlock) S.seenUnlock = MONS.filter(unlocked).map(m => m.id);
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
