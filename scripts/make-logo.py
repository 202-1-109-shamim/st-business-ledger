# Generates public/logo.svg and public/shoe.svg (ST letters converted to vector paths; no font needed at runtime).
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
f = TTFont('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'); gs = f.getGlyphSet(); cmap = f.getBestCmap()
upm = f['head'].unitsPerEm; cap = 1493  # DejaVu cap height (units, upm 2048)
def letters(text, x, base, height, track=-2):
    s = height / cap; out = []; cx = x
    for ch in text:
        g = cmap[ord(ch)]; pen = SVGPathPen(gs); gs[g].draw(TransformPen(pen, (s, 0, 0, -s, cx, base))); out.append(pen.getCommands()); cx += gs[g].width * s + track
    return ' '.join(out), cx
d, end = letters('ST', 0, 0, 40); width = end
x0 = (100 - width) / 2 - 3
d, _ = letters('ST', x0, 50, 40)
logo = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-label="ST BUSINESS LEDGER">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#23975a"/><stop offset="1" stop-color="#0b5d3b"/></linearGradient></defs>
<rect width="100" height="100" rx="22" fill="url(#g)"/>
<path d="{d}" fill="#fff"/>
<g fill="#fff"><path d="M36 82 Q36 75.5 44 75.5 L88 75.5 Q95 75.5 95 80.5 Q95 85.5 88 85.5 L43 85.5 Q36 85.5 36 82Z"/>
<path d="M43 74.5 L50 57 Q52 53 56.5 54.5 L63 57.5 Q67 59.5 71 63.5 L85 67 Q93 69 93 74.5Z"/></g>
<g stroke="#1b7f4b" stroke-width="2" stroke-linecap="round" fill="none"><path d="M57 60 L62 64"/><path d="M62.5 58 L67.5 63"/><path d="M48 73 L88 73" stroke-width="1.4"/></g></svg>'''
open('public/logo.svg', 'w').write(logo)
shoe = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 140" role="img" aria-label="জুতা">
<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c47432"/><stop offset=".6" stop-color="#8f4a1a"/><stop offset="1" stop-color="#6d3612"/></linearGradient></defs>
<ellipse cx="124" cy="130" rx="108" ry="7" fill="#0b5d3b" opacity=".13"/>
<path d="M14 112 L14 56 Q14 42 30 40 L54 38 Q64 37 70 46 Q82 62 104 64 L152 68 Q176 72 194 82 Q220 92 230 102 Q236 110 228 112 Z" fill="url(#b)"/>
<path d="M14 108 L230 108 L230 116 Q230 121 224 121 L20 121 Q14 121 14 115Z" fill="#2b1608"/><path d="M14 115 L74 115 L74 127 L20 127 Q14 127 14 121Z" fill="#1d0f05"/>
<path d="M176 76 Q188 90 186 108" stroke="#5a2b0c" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M60 50 Q66 58 78 58" stroke="#5a2b0c" stroke-width="2" fill="none" opacity=".6"/>
<g stroke="#f1d3ab" stroke-width="3.2" stroke-linecap="round" fill="none"><path d="M88 56 L110 48"/><path d="M98 63 L122 54"/><path d="M110 67 L134 58"/><path d="M122 70 L146 62"/></g>
<path d="M40 44 Q90 40 150 66 Q100 54 40 62Z" fill="#fff" opacity=".13"/></svg>'''
open('public/shoe.svg', 'w').write(shoe)
