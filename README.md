# 🏕️ まったり狩猟村

スマホのブラウザで遊べる、放置・農業・派遣狩猟ゲーム（PWA）。
ビルド不要、HTML/CSS/JS だけで動きます。セーブは各端末のブラウザ内（localStorage）。

## 遊び方
1. **村**: 小屋と畑の風景。畑をタップで収穫・植え替え。村はずれの岩・木・草むらをタップで採掘・採取
2. **狩猟**: 地図の地域をタップして狩人を派遣。最大3人のパーティを組むと成功率アップ（報酬は1回分を山分け）
3. 狩人が地図上を移動 → 戦闘 → 帰還する様子が見られる。帰ってきたら帰還報告を受け取る
4. **工房**: モンスター素材と鉱石で武器を鍛える（+5ごとにレア素材）。木材・石材で村の施設を建てる
5. 各モンスターを3回討伐すると次の狩り場が解放
6. 施設で **自動収穫**・**採集係**・**ギルド事務員** を解放すると放置で進行（閉じていても最大2〜12時間分）

ドーパミン要素: 初討伐ボーナス、👑金冠、💎レア素材（30回で確定の天井つき）、💠宝石、🎁おみやげ収集（16種）、
日替わり依頼、レベルアップ、順番に明かされる帰還報告と「おかえり」画面、BGMと効果音。

## ローカルで動かす
```bash
python3 -m http.server 8000
```
→ http://localhost:8000 （`index.html` を直接開いても動きますが、オフライン対応は http 経由のみ）

## GitHub Pages で公開
1. このフォルダを GitHub リポジトリに push
2. Settings → Pages → Branch: `main` / `(root)` → Save
3. 表示された URL をスマホで開き「ホーム画面に追加」するとアプリのように使えます

## バランス調整
`js/game.js` 冒頭の表を編集します。
- `MONS`: 必要火力 `req`、所要秒 `dur`、報酬 `zeny`、経験値 `xp`
- `NODES`: 採集ポイントの回復秒数、`gatherRoll()`: 採れる物と確率
- `PARTY_MAX`, `partyPower()`: パーティの人数と火力
- `CROPS`: 成長秒数・収量
- `MEALS`: 料理の火力ボーナス
- 成功率: `chance()`、火力: `power()`、武器強化コスト: `forgeCost()`、施設: `UPS`
- 解放条件・レア率・天井: `UNLOCK_KILLS`, `RARE_RATE`, `PITY`

## 素材とライセンス
- グラフィック（タイル・人物・UI枠）と BGM: [Ninja Adventure Asset Pack](https://pixel-boy.itch.io/ninja-adventure-asset-pack) by Pixel-boy & AAA — **CC0**
- フォント: [DotGothic16](https://github.com/google/fonts/tree/main/ofl/dotgothic16) by Fontworks — **SIL Open Font License**（`assets/font/OFL.txt`）。ゲーム内の文字だけを切り出して軽量化
- モンスター・作物・岩などのドット絵（`js/sprites.js`）と効果音: このリポジトリで自作
- 文言を追加したらフォントを作り直す: `python3 tools/subset-font.py DotGothic16-Regular.ttf`

## ファイル
| ファイル | 内容 |
|---|---|
| `index.html` | 画面の骨組み |
| `style.css` | 見た目（ドット風UI） |
| `js/game.js` | ゲーム本体（データ表・進行・画面） |
| `js/scenes.js` | 村の風景と狩猟マップの描画 |
| `js/sprites.js` | 自作ドット絵 |
| `js/sound.js` | BGMと効果音 |
| `assets/` | 画像・音楽・フォント |
| `sw.js`, `manifest.webmanifest`, `icon*.png`, `icon.svg` | PWA（オフライン起動・ホーム画面追加） |

モンスター名・素材名はすべてオリジナルです。
