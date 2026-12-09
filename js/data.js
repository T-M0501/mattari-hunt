'use strict';
// ゲームのデータ表（★バランス調整はここ）
window.DATA = (() => {
// ---------- ユニットの能力 ----------
const STATS = {mine:'採掘', bio:'採取', scan:'探査', combat:'戦闘', speed:'機動', cargo:'積載'};
// base: Lv1・改修0 の能力。tier: 製造に必要な惑星（その星に着けば作れる）
const MODELS = {
  miner:     {name:'ドリラー', role:'採掘機', tier:0, base:{mine:8, bio:1, scan:2, combat:3, speed:2, cargo:5}, d:'大型ドリルで鉱床を掘る。重いが頑丈。'},
  harvester: {name:'ハーベスター', role:'採取機', tier:0, base:{mine:1, bio:8, scan:3, combat:1, speed:4, cargo:4}, d:'細い作業腕で植物や微生物を採る。'},
  scout:     {name:'スカウト', role:'探査機', tier:0, base:{mine:1, bio:2, scan:8, combat:2, speed:8, cargo:1}, d:'ホバーで飛び回り、地形を解析する。'},
  assault:   {name:'アサルト', role:'近接兵', cls:'assault', tier:0, base:{mine:1, bio:1, scan:2, combat:8, speed:6, cargo:2}, d:'エネルギーブレードで群れを斬り払う。'},
  cargo:     {name:'キャリアー', role:'輸送機', tier:1, base:{mine:5, bio:5, scan:1, combat:2, speed:3, cargo:10}, d:'大きな荷台で、どんな採集でも多く持ち帰る。'},
  sniper:    {name:'スナイパー', role:'狙撃兵', cls:'sniper', tier:1, base:{mine:0, bio:1, scan:5, combat:8, speed:4, cargo:1}, d:'長射程のレールガンで飛ぶ敵を落とす。'},
  heavy:     {name:'ヘビー', role:'重火器兵', cls:'heavy', tier:2, base:{mine:3, bio:0, scan:1, combat:10, speed:1, cargo:4}, d:'二連砲と大盾。装甲の敵を砕く。'},
  engineer:  {name:'エンジニア', role:'工兵', cls:'engineer', tier:2, base:{mine:4, bio:4, scan:4, combat:5, speed:3, cargo:3}, d:'支援ドローンで部隊全体の戦闘力を上げる。何でもこなす。'},
};
// 兵科の相性（倍率）。書いていない組み合わせは1倍
const ENEMY_TYPES = {armor:'装甲', swarm:'群体', flyer:'飛行', boss:'古代'};
const MATCH = {assault:{swarm:1.5, armor:.6}, sniper:{flyer:1.5, swarm:.6}, heavy:{armor:1.5, flyer:.6}};
const ENGINEER_BONUS = .15;   // エンジニア1体ごとに部隊の戦闘力+15%
const SQUAD_MAX = 3;

// ---------- 惑星と資源 ----------
const PLANETS = [
  {name:'アステラ', d:'緑と海の母星。基地がある。', res:['iron','biomass','shell','verdite']},
  {name:'サブル', d:'砂に覆われた小さな衛星。', res:['silicon','spore','sandshell','amber']},
  {name:'グラシエ', d:'ひび割れた氷に覆われた惑星。', res:['cryo','algae','frostgland','permafrost']},
  {name:'イグナ', d:'溶岩の川が流れる火山惑星。', res:['titanium','thermo','magmacore','crimson']},
  {name:'ゾルダ', d:'環をもつガス惑星。浮遊基地から採取する。', res:['he3','plankton','stormwing','stormgem']},
  {name:'オルディア', d:'古代文明の遺跡が光る星。', res:['alloy','lumen','relicpart','ancientcore']},
];
// 資源: kind=ore/bio/core/gem（アイコンの形）、c=色
const ITEMS = {
  iron:{name:'鉄鉱石', kind:'ore', c:'#9aa4b4'}, biomass:{name:'バイオマス', kind:'bio', c:'#6cc46a'}, shell:{name:'甲殻片', kind:'core', c:'#a08060'}, verdite:{name:'翠晶石', kind:'gem', c:'#4ee08a'},
  silicon:{name:'珪砂結晶', kind:'ore', c:'#e0c890'}, spore:{name:'耐乾胞子', kind:'bio', c:'#d0a050'}, sandshell:{name:'砂殻片', kind:'core', c:'#c89850'}, amber:{name:'砂漠琥珀', kind:'gem', c:'#ffb040'},
  cryo:{name:'氷晶核', kind:'ore', c:'#a8e0ff'}, algae:{name:'氷藻', kind:'bio', c:'#60c8c0'}, frostgland:{name:'冷却腺', kind:'core', c:'#80a8e0'}, permafrost:{name:'永久氷晶', kind:'gem', c:'#e0f4ff'},
  titanium:{name:'チタン鉱', kind:'ore', c:'#c0b0c8'}, thermo:{name:'熱水菌', kind:'bio', c:'#ff9050'}, magmacore:{name:'溶岩核', kind:'core', c:'#ff6030'}, crimson:{name:'紅蓮石', kind:'gem', c:'#ff3050'},
  he3:{name:'ヘリウム3', kind:'ore', c:'#ffd890'}, plankton:{name:'浮遊プランクトン', kind:'bio', c:'#e0b080'}, stormwing:{name:'嵐翼膜', kind:'core', c:'#c0a0ff'}, stormgem:{name:'雷雲晶', kind:'gem', c:'#ffe040'},
  alloy:{name:'古代合金', kind:'ore', c:'#b090e0'}, lumen:{name:'発光樹液', kind:'bio', c:'#a0ffe0'}, relicpart:{name:'守護機の部品', kind:'core', c:'#9070c0'}, ancientcore:{name:'古代コア', kind:'gem', c:'#e060ff'},
  data:{name:'解析データ', kind:'data', c:'#5ee0ff'},
};
PLANETS.forEach((p, i) => p.res.forEach((k, j) => {
  ITEMS[k].planet = i; ITEMS[k].rare = j === 3;
  ITEMS[k].val = Math.round([3, 3, 8, 80][j] * Math.pow(3, i));   // 売値（クレジット）。遠い星ほど高く売れる
}));
ITEMS.data.val = 0;

// ---------- 敵 ----------
// img: 画像、f: 色替え（CSSフィルター）
const ENEMIES = {
  e0:{name:'岩甲虫', img:'beetle', type:'armor', d:'岩のような殻をもつ大型の甲虫。'},
  b0:{name:'針羽の群れ', img:'swarm', type:'swarm', d:'アステラの森に巣くう毒針の羽虫。群れで襲ってくる。'},
  e1:{name:'砂翼獣', img:'flyer', type:'flyer', f:'sepia(.6) saturate(1.4)', d:'砂嵐に乗って飛ぶ翼竜。'},
  b1:{name:'砂殻の大甲虫', img:'beetle', type:'armor', f:'sepia(.8) saturate(1.6) brightness(1.15)', d:'砂の中に潜む巨大な甲虫。殻は岩より硬い。'},
  e2:{name:'氷晶ゴーレム', img:'golem', type:'armor', d:'氷の結晶が集まって動き出したもの。'},
  b2:{name:'氷翼竜', img:'flyer', type:'flyer', f:'hue-rotate(180deg) saturate(1.3) brightness(1.2)', d:'吹雪の上空を旋回する翼竜。'},
  e3:{name:'溶岩大蛇', img:'serpent', type:'swarm', d:'切っても分かれて動く、溶けた岩の蛇。'},
  b3:{name:'灼熱ゴーレム', img:'golem', type:'armor', f:'hue-rotate(170deg) saturate(2.2) brightness(.9)', d:'溶岩をまとった巨人。'},
  e4:{name:'嵐の翼竜', img:'flyer', type:'flyer', f:'hue-rotate(220deg) saturate(1.6)', d:'雷雲の中を泳ぐ翼竜。'},
  b4:{name:'雷蜂の女王群', img:'swarm', type:'swarm', f:'hue-rotate(200deg) saturate(1.8) brightness(1.1)', d:'雷をまとった蜂の大群と、その女王。'},
  e5:{name:'遺跡の甲虫', img:'beetle', type:'armor', f:'hue-rotate(230deg) saturate(1.5)', d:'遺跡を守るように群れる甲虫。'},
  b5:{name:'古代守護機', img:'guardian', type:'boss', d:'星の遺跡を守り続ける古代の機械。最後の守護者。'},
};

// ---------- 任務の場所（惑星ごとに5か所） ----------
// type: mine=採掘 bio=採取 scan=探査 fight=討伐 boss=守護個体
const SITE_NAMES = {
  mine: ['鉄鉱床','珪砂の砂丘','氷晶の断層','チタン鉱脈','ヘリウム雲層','合金の地層'],
  bio:  ['原生林','オアシス跡','氷藻の湖','熱水の泉','漂う胞子雲','光る樹海'],
  scan: ['未踏の高原','砂に埋もれた遺構','氷の大峡谷','火口の縁','嵐の目','中央遺跡'],
};
const SITES = {};
const DUR = [30, 90, 240, 600, 1200, 2400];   // 惑星ごとの基本所要秒
PLANETS.forEach((p, i) => {
  const f = Math.pow(1.9, i), [ore, bio, core, gem] = p.res, d = DUR[i];
  const add = (id, o) => SITES[id] = {id, planet:i, xp:Math.round(4 * Math.pow(2.4, i)), ...o};
  add(`p${i}mine`, {type:'mine', stat:'mine', name:SITE_NAMES.mine[i], req:Math.round(6*f), dur:d, out:{[ore]:3}, rare:gem});
  add(`p${i}bio`,  {type:'bio', stat:'bio', name:SITE_NAMES.bio[i], req:Math.round(6*f), dur:Math.round(d*1.1), out:{[bio]:3}, rare:gem});
  add(`p${i}scan`, {type:'scan', stat:'scan', name:SITE_NAMES.scan[i], req:Math.round(6*f), dur:Math.round(d*1.3), out:{data:2*(i+1)}, rare:gem, prog:100 / (10 + 6*i)});
  add(`p${i}fight`,{type:'fight', stat:'combat', enemy:'e'+i, name:ENEMIES['e'+i].name+'の討伐', req:Math.round((i ? 8 : 6)*f), dur:Math.round(d*1.5), out:{[core]:2}, cr:Math.round(30*Math.pow(3, i)), rare:gem});
  add(`p${i}boss`, {type:'boss', stat:'combat', enemy:'b'+i, name:ENEMIES['b'+i].name+'（守護個体）', req:Math.round(18*f), dur:Math.round(d*2), out:{[core]:5, [gem]:1}, cr:Math.round(120*Math.pow(3, i)), rare:gem});
});
const TYPE_NAMES = {mine:'採掘', bio:'採取', scan:'探査', fight:'討伐', boss:'守護個体'};
const RARE_RATE = {mine:.04, bio:.04, scan:.06, fight:.08, boss:0}, PITY = 25, GREAT_RATE = .08;

// ---------- 施設・研究 ----------
// 管制塔: 同時に任務へ出せるユニット数 = 2 + Lv
const TOWER_MAX = 8;
const towerCost = l => {
  const p = Math.min(5, Math.floor(l * .75)), [ore, bio] = PLANETS[p].res;
  return {cr: Math.round(250 * Math.pow(2.2, l)), need: {[ore]: 15 + 15 * l, [bio]: 8 + 8 * l}};
};
// 研究（解析データ＋クレジット）。lv ごとの費用
const RESEARCH = [
  {id:'loop', n:'自動反復', max:1, cost:[{data:6, cr:200}], d:['帰還したユニットが、報告を自動で済ませて同じ任務に再出発する（任務ごとに切替可）']},
  {id:'speed', n:'推進系の改良', max:3, cost:[{data:15, cr:400}, {data:180, cr:3000}, {data:750, cr:20000}], d:['所要時間 -10%','所要時間 -19%','所要時間 -27%']},
  {id:'cargo', n:'積載系の改良', max:3, cost:[{data:15, cr:400}, {data:180, cr:3000}, {data:750, cr:20000}], d:['収穫量 +15%','収穫量 +30%','収穫量 +45%']},
  {id:'sensor', n:'解析アルゴリズム', max:2, cost:[{data:25, cr:800}, {data:360, cr:8000}], d:['探査の進み +50%','探査の進み +100%']},
  {id:'offline', n:'長期稼働プログラム', max:3, cost:[{data:20, cr:500}, {data:270, cr:5000}, {data:1000, cr:30000}], d:['放置の上限 4時間','放置の上限 8時間','放置の上限 12時間']},
  {id:'ai', n:'AI管制', max:1, cost:[{data:60, cr:2500}], d:['手の空いたユニットに、能力が一番合う任務を自動で割り当てる（守護個体は除く。任務中のユニットを「呼び戻す」とAIの対象外になる）']},
  {id:'trade', n:'自動交易', max:2, cost:[{data:40, cr:1500}, {data:600, cr:15000}], d:['10分ごとに余った資源を自動で売る','売値 ×1.3']},
  {id:'tactics', n:'戦術データリンク', max:2, cost:[{data:80, cr:3000}, {data:900, cr:25000}], d:['部隊の戦闘力 +15%','部隊の戦闘力 +30%']},
];
// ユニット製造: tier の惑星の鉱石・生物資源。持っている数が多いほど高くなる
const buildCost = (model, owned) => {
  const t = MODELS[model].tier, [ore, bio] = PLANETS[t].res, k = Math.pow(1.45, owned);
  return {cr: Math.round(150 * Math.pow(2.5, t) * k), need: {[ore]: Math.round(10 * k), [bio]: Math.round(8 * k)}};
};
// 改修（ランク）: 能力 +40%/ランク。素材はランクに応じた惑星のもの
const RANK_MAX = 10;
const rankCost = r => {
  const p = Math.min(5, Math.floor(r * .6)), [ore, bio, core, gem] = PLANETS[p].res, need = {[ore]: 6 + 3 * r, [core]: 2 + r};
  if (r % 2 === 1) need[bio] = 4 + 2 * r;
  if (r >= 2 && r % 2 === 0 || r === 9) need[gem] = r === 9 ? 3 : 1;
  return {cr: Math.round(150 * Math.pow(2.1, r)), need};
};
const LV_MAX = 40;
const needXp = lv => Math.round(10 * Math.pow(1.28, lv - 1));

return {STATS, MODELS, ENEMY_TYPES, MATCH, ENGINEER_BONUS, SQUAD_MAX, PLANETS, ITEMS, ENEMIES, SITES, TYPE_NAMES, RARE_RATE, PITY, GREAT_RATE,
  TOWER_MAX, towerCost, RESEARCH, buildCost, RANK_MAX, rankCost, LV_MAX, needXp};
})();
