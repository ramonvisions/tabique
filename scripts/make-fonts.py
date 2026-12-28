"""Prepara la tipografía: subconjunto TTF para incrustar en el PDF y tabla de anchos.

Uso: python3 scripts/make-fonts.py   (necesita: pip install fonttools brotli)
"""
import json, os
from fontTools import subset
from fontTools.ttLib import TTFont

SRC = 'node_modules/@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-%d-normal.woff2'
OUT = 'src/assets'

# Caracteres de WinAnsi (cp1252), la codificación que usa el PDF.
codes = {}
for b in range(32, 256):
    try:
        codes[b] = ord(bytes([b]).decode('cp1252'))
    except UnicodeDecodeError:
        pass

widths = {}
for weight in (500, 600):
    font = TTFont(SRC % weight)
    opts = subset.Options(hinting=False, layout_features=[], name_IDs=[1, 2, 6], notdef_outline=True)
    s = subset.Subsetter(opts)
    s.populate(unicodes=list(codes.values()))
    s.subset(font)
    font.flavor = None
    path = f'{OUT}/barlow-{weight}.ttf'
    font.save(path)
    cmap, hmtx, upem = font.getBestCmap(), font['hmtx'], font['head'].unitsPerEm
    row = []
    for b in range(32, 256):
        g = cmap.get(codes.get(b, -1))
        row.append(round(hmtx[g][0] * 1000 / upem) if g else 0)
    hhea, os2, head = font['hhea'], font['OS/2'], font['head']
    k = 1000 / upem
    widths[weight] = {
        'widths': row,
        'ascent': round(hhea.ascent * k),
        'descent': round(hhea.descent * k),
        'cap': round(getattr(os2, 'sCapHeight', 700) * k),
        'bbox': [round(v * k) for v in (head.xMin, head.yMin, head.xMax, head.yMax)],
    }
    print(path, os.path.getsize(path), 'bytes')

json.dump(widths, open(f'{OUT}/font-metrics.json', 'w'), separators=(',', ':'))
