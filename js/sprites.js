'use strict';
// 自作ドット絵（16x16）。1文字=1ピクセル。'.'は透明、文字ごとの色は pal で指定。
// Ninja Adventure（CC0）の画風に合わせ、暗い輪郭線＋少ない色数で描いている。
(() => {
const K = '#1b1424';
const SPR = {
  boar: {pal:{k:K, b:'#8a5532', d:'#5e3620', G:'#9cc944', g:'#5f8f2a', w:'#f6efd8', e:'#f6efd8', p:'#d98a7a'}, px:[
    '................',
    '................',
    '......kkkkk.....',
    '....kkGGgGGkk...',
    '...kGGGGGGgGGk..',
    '..kbGgGGGGGGGbk.',
    '.kbbbbbbbbbbbbbk',
    'kkbebbbbbbbbbbdk',
    'kpkbbbbbbbbbbbdk',
    'kpbbbbbbbbbbbddk',
    'kwkkbbbbbbbbbdk.',
    '.kw.kbdkkkkbdk..',
    '....kbk...kbk...',
    '....kkk...kkk...',
    '................',
    '................']},
  sand: {pal:{k:K, y:'#e0aa48', Y:'#a8702c', t:'#f6dc96', w:'#ffffff', e:'#ffffff'}, px:[
    '................',
    '................',
    '................',
    '........kkkk....',
    '.....kkkyYyYkk..',
    '.kkkkyyyyyyyyyk.',
    'kyyyyyeyyYyYyyyk',
    'kwkwkyyyyyyyyyyk',
    'kyyyyyyttttttyyk',
    '.kkkkktttttttyYk',
    '....kyykkkkyykYk',
    '....kyk...kyk.kk',
    '....kk....kk....',
    '................',
    '................',
    '................']},
  frost:{pal:{k:K, w:'#eef4fb', b:'#a9c6e4', B:'#6f8fbf', e:'#3aa7e8', n:'#2a2238'}, px:[
    '................',
    '..k...k.........',
    '.kbk.kbk........',
    '.kwbkbwk........',
    'kwwwwwwk........',
    'kwewwwwbk...kk..',
    'nkwwwwwwbkkkbbk.',
    '.kkwwwwwwwwwwbk.',
    '...kwwwwwwwwwbk.',
    '...kwwwwwwwwbBk.',
    '...kbwwwwwwbBk..',
    '...kbkbkkkbkBk..',
    '...kbkbk.kbkbk..',
    '...kk.kk.kk.kk..',
    '................',
    '................']},
  ember:{pal:{k:K, r:'#d8452e', R:'#9a2a24', o:'#f39a3a', y:'#ffd65a', e:'#ffd65a'}, px:[
    '................',
    '...........ky...',
    '..........kyok..',
    '.........koyrk..',
    '..kkkk...korRk..',
    '.krrrrk...krRk..',
    'krerrrrkk.krk...',
    'kkrrrrrrrkkrk...',
    '.kkkrrrrrrrRk...',
    '...kooorrrRk....',
    '..kRooooorRk....',
    '..kRkkkkkkRk....',
    '..kk.....kk.....',
    '................',
    '................',
    '................']},
  volt:{pal:{k:K, v:'#7b5cc8', V:'#4e3a8e', y:'#ffe14a', Y:'#e8a32a', w:'#ffffff', e:'#ffe14a'}, px:[
    '.....k..........',
    '....kyk.....kk..',
    '...kvvk....kvVk.',
    '..kvevvk..kvvVk.',
    '.kvvvvvk.kvvVVk.',
    '.kwkvvvkkvvVVk..',
    '..kkvvvvvvvVk...',
    '...kvyvvvvvVk...',
    '...kvyvvvvvVkk..',
    '...kvvyvvvVVkyk.',
    '....kvvyvvVk.kyk',
    '....kVkkkVk...ky',
    '....kk...kk...kk',
    '................',
    '................',
    '................']},
  star:{pal:{k:K, n:'#2c2a6e', N:'#1a1846', p:'#8d5ad6', s:'#ffffff', y:'#ffe56a', e:'#ff5a7a', m:'#ff8fb0'}, px:[
    '.....kkkkkk.....',
    '...kknnnnnnkk...',
    '..knnsnnnynnnk..',
    '.knnnnnnnnnsnnk.',
    '.knpnneennnnnnk.',
    'knnnnnnnnnnnnnnk',
    'knnkkkkkkkknnynk',
    'knkmwmwmwmwknnnk',
    'knkmmmmmmmmknnnk',
    'knnkkkkkkkknnnnk',
    '.knnnnnsnnnnnpk.',
    '.kNnnnnnnnnnnNk.',
    '..kNNkNNNNkNNk..',
    '...kk.kkkk.kk...',
    '................',
    '................']},
  // 作物の成長段階
  seed:{pal:{k:K, d:'#6b4226', D:'#4a2c18', c:'#e8c27a'}, px:[
    '................','................','................','................','................','................','................','................','................',
    '......kkkk......','....kkddddkk....','...kdddcdddDk...','...kDdddddDDk...','....kkkkkkkk....','................','................']},
  sprout:{pal:{k:K, g:'#7ccf4a', G:'#3f8f2e', d:'#6b4226'}, px:[
    '................','................','................','................','................','................',
    '.....kk..kk.....','....kggkkggk....','....kgGggGgk....','.....kkGGkk.....','.......kGk......','.......kGk......','.....kkkdkkk....','....kddddddk....','.....kkkkkk.....','................']},
  herb:{pal:{k:K, g:'#7ccf4a', G:'#3f8f2e', l:'#b8f07a', d:'#6b4226'}, px:[
    '................','................','.......kk.......','..kk..kglk..kk..','.kglk.kggk.kglk.','.kgggkkgGkkgggk.','..kgGgkgGkgGgk..',
    '.kkkgGggGggGkkk.','kglggkgGGkggglk.','kgggGkkGGkkGggk.','.kkGGgkGGkgGGk..','...kkGGGGGGkk...','.....kkGGkk.....','....kddddddk....','.....kkkkkk.....','................']},
  flower:{pal:{k:K, g:'#7ccf4a', G:'#3f8f2e', y:'#ffd65a', o:'#f39a3a', w:'#ffffff', p:'#ff8fb0', d:'#6b4226'}, px:[
    '................','...kkk.....kkk..','..kpwpk...kywyk.','..kwowk...kwowk.','..kpwpk...kywyk.','...kGk.kkk.kGk..',
    '...kGkkpwpkkGk..','..kgGkkwowkkGgk.','..kgGgkpwpkgGgk.','...kGgkkGkkgGk..','...kkGgkGkgGkk..','....kkGGGGGkk...','.....kkGGGkk....','....kddddddk....','.....kkkkkk.....','................']},
  bush:{pal:{k:K, g:'#5fb04a', G:'#2f7a3a', b:'#4a6ee0', B:'#2c3f9a', w:'#cfe0ff', d:'#6b4226'}, px:[
    '................','................','.....kkkkkk.....','...kkgggggGkk...','..kggbwgggggGk..','.kggbBbggbwgGGk.','.kgggbggbBbgGGk.',
    'kgbwgggggbggGGGk','kbBbggbwgggbwGGk','kgbggbBbggbBbGGk','.kggggbggggbGGk.','.kGGgggggggGGGk.','..kkGGGGGGGGkk..','....kddddddk....','.....kkkkkk.....','................']},
  bang:{pal:{k:K, w:'#ffffff', r:'#e0402a'}, px:[
    '..kkkkk.........','.kwwwwwk........','.kwwrwwk........','.kwwrwwk........','.kwwrwwk........','.kwwwwwk........','.kwwrwwk........','.kwwwwwk........',
    '..kkwkk.........','....k...........','................','................','................','................','................','................']},
  spark:{pal:{y:'#fff3a0', w:'#ffffff'}, px:[
    '.......w........','.......y........','................','...w...........w','..........y.....','.y..............','.......w........','...........y....',
    '................','..w.......w.....','................','......y.........','................','.y.........w....','................','................']},
};
const cache = {};
// 指定スプライトの canvas を返す（scale 倍）
function sprite(name, scale=1) {
  const key = name + '@' + scale;
  if (cache[key]) return cache[key];
  const s = SPR[name], c = document.createElement('canvas');
  c.width = 16*scale; c.height = 16*scale;
  const x = c.getContext('2d');
  s.px.forEach((row, j) => [...row].slice(0,16).forEach((ch, i) => {
    if (ch === '.' || !s.pal[ch]) return;
    x.fillStyle = s.pal[ch]; x.fillRect(i*scale, j*scale, scale, scale);
  }));
  return cache[key] = c;
}
function spriteURL(name, scale=4) { return sprite(name, scale).toDataURL(); }
window.Sprites = {SPR, sprite, spriteURL};
})();
