#!/usr/bin/env python3
"""ゲーム内で使う文字だけを DotGothic16 から切り出して軽量化する。
文言を追加・変更したら再実行する:  python3 tools/subset-font.py path/to/DotGothic16-Regular.ttf
（元フォント: https://github.com/google/fonts/tree/main/ofl/dotgothic16 ・ SIL Open Font License）
必要: pip install fonttools brotli
"""
import sys, glob, os
from fontTools import subset
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
text = ''.join(open(f, encoding='utf-8').read() for f in glob.glob(root + '/*.html') + glob.glob(root + '/js/*.js'))
chars = set(text)
chars |= {chr(c) for c in range(0x20, 0x7f)}        # ASCII
chars |= {chr(c) for c in range(0x3000, 0x3100)}    # 記号・ひらがな・カタカナ
chars |= {chr(c) for c in range(0xff01, 0xff5f)}    # 全角英数
out = root + '/assets/font/dotgothic16-sub.woff2'
opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = ['*']
font = subset.load_font(sys.argv[1], opts)
s = subset.Subsetter(opts); s.populate(text=''.join(chars)); s.subset(font)
subset.save_font(font, out, opts)
print(out, os.path.getsize(out), 'bytes,', len(chars), 'chars')
