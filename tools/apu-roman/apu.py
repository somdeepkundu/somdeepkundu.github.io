"""Apu Roman: an original broad-nib display face drawn in the spirit of Satyajit Ray's lettering.
Each glyph is a pen skeleton; a slanted broad nib is swept along it to give thick-thin strokes.
"""
import math, sys
from shapely.geometry import Polygon, Point
from shapely.ops import unary_union
from shapely.geometry.polygon import orient
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

NIB_W, NIB_T, NIB_ANG = float(sys.argv[1]) if len(sys.argv) > 1 else 78, 12, 32
XH, CAP, ASC, DSC = 470, 690, 730, -215

def arc(cx, cy, rx, ry, a0, a1, n=None):
    n = n or max(8, int(abs(a1 - a0) / 5))
    return [(cx + rx * math.cos(math.radians(a0 + (a1 - a0) * i / n)),
             cy + ry * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]
def bez(p0, p1, p2, p3, n=26):
    out = []
    for i in range(n + 1):
        t = i / n; u = 1 - t
        out.append((u**3*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t**3*p3[0], u**3*p0[1]+3*u*u*t*p1[1]+3*u*t*t*p2[1]+t**3*p3[1]))
    return out
def ln(*pts, n=6):
    out = []
    for (a, b), (c, d) in zip(pts, pts[1:]):
        out += [(a + (c - a) * i / n, b + (d - b) * i / n) for i in range(n + (1 if (c, d) == pts[-1] else 0))]
    return out
def dot(x, y, r=40): return ('dot', x, y, r)

def sweep(path, w=None, ang=NIB_ANG):
    w = w or NIB_W
    hx, hy = w / 2 * math.cos(math.radians(ang)), w / 2 * math.sin(math.radians(ang))
    polys = []
    for (x1, y1), (x2, y2) in zip(path, path[1:]):
        q = Polygon([(x1 - hx, y1 - hy), (x1 + hx, y1 + hy), (x2 + hx, y2 + hy), (x2 - hx, y2 - hy)]).buffer(0)
        if not q.is_empty: polys.append(q)
    return unary_union(polys).buffer(NIB_T / 2, quad_segs=3)

# ---------- glyph skeletons ----------
o_ = lambda cx=230, rx=205, ry=None, cy=None: arc(cx, cy or XH/2, rx, ry or XH/2 + 6, 0, 360, 72)
G = {}
# lowercase
G['o'] = [o_()]
G['c'] = [arc(230, XH/2, 205, XH/2+6, 48, 318)]
G['e'] = [ln((30, 250), (430, 250)), arc(230, XH/2, 205, XH/2+6, 4, 320)]
G['a'] = [arc(215, XH/2, 190, XH/2+4, 60, 340, 60), bez((415, XH-40), (418, 300), (405, 60), (450, 0))]
G['d'] = [arc(215, XH/2, 190, XH/2+4, 15, 345, 60), bez((415, ASC), (418, 450), (405, 60), (450, 0))]
G['b'] = [ln((40, ASC), (40, 0)), arc(240, XH/2, 200, XH/2+4, -170, 170, 64)]
G['p'] = [ln((40, XH), (40, DSC)), arc(240, XH/2, 200, XH/2+4, -170, 170, 64)]
G['q'] = [arc(215, XH/2, 190, XH/2+4, 15, 345, 60), ln((415, XH), (415, DSC))]
G['g'] = [arc(215, XH/2+10, 190, XH/2-4, 15, 345, 60), bez((410, XH), (415, 200), (420, DSC+20), (230, DSC)), bez((230, DSC), (120, DSC), (70, DSC+40), (50, DSC+90))]
G['n'] = [ln((40, XH), (40, 0)), bez((40, 330), (80, XH+20), (370, XH+40), (390, 330)), bez((390, 330), (395, 200), (385, 60), (430, 0))]
G['h'] = [ln((40, ASC), (40, 0)), bez((40, 330), (80, XH+20), (370, XH+40), (390, 330)), bez((390, 330), (395, 200), (385, 60), (430, 0))]
G['m'] = [ln((40, XH), (40, 0)), bez((40, 340), (70, XH+20), (300, XH+30), (310, 330)), ln((310, 330), (310, 0)),
          bez((310, 340), (340, XH+20), (570, XH+30), (580, 330)), bez((580, 330), (585, 200), (575, 60), (620, 0))]
G['u'] = [bez((20, XH), (40, 300), (30, 100), (60, 40)), bez((60, 40), (120, -30), (360, -10), (400, 140)), ln((400, XH), (400, 50), (430, 0))]
G['r'] = [ln((40, XH), (40, 0)), bez((40, 320), (80, XH+10), (220, XH+30), (300, XH-20))]
G['i'] = [ln((40, XH), (40, 0)), dot(40, XH+150)]
G['j'] = [bez((60, XH), (60, 200), (70, 0), (50, -90)), bez((50, -90), (30, DSC+10), (-60, DSC), (-110, DSC+40)), dot(60, XH+150)]
G['l'] = [bez((40, ASC), (40, 400), (35, 80), (90, 0))]
G['t'] = [bez((90, 640), (90, 300), (80, 60), (130, 20)), bez((130, 20), (170, -10), (230, 0), (260, 40)), ln((30, XH-10), (220, XH-10))]
G['f'] = [bez((300, ASC-30), (240, ASC+30), (110, ASC), (110, 520)), ln((110, 520), (110, 0)), ln((40, XH-10), (240, XH-10))]
G['k'] = [ln((40, ASC), (40, 0)), ln((370, XH), (60, 180)), bez((150, 250), (240, 140), (310, 30), (390, 0))]
G['s'] = [bez((330, 410), (260, XH+30), (40, XH+20), (60, 350)), bez((60, 350), (80, 250), (340, 250), (350, 130)),
          bez((350, 130), (360, 0), (90, -30), (20, 70))]
G['v'] = [ln((0, XH), (190, 0), (380, XH))]
G['w'] = [ln((0, XH), (150, 0), (300, XH - 60), (450, 0), (600, XH))]
G['x'] = [ln((10, XH), (380, 0)), ln((370, XH), (20, 0))]
G['y'] = [ln((0, XH), (200, 20)), bez((390, XH), (300, 200), (200, -100), (140, DSC+30)), bez((140, DSC+30), (110, DSC), (40, DSC), (10, DSC+20))]
G['z'] = [ln((30, XH), (360, XH), (20, 0), (380, 0))]
# capitals
G['A'] = [ln((0, 0), (270, CAP), (540, 0)), ln((110, 230), (430, 230))]
G['B'] = [ln((40, 0), (40, CAP)), bez((40, CAP), (360, CAP+10), (380, 380), (60, 370)), bez((60, 370), (440, 380), (440, -10), (40, 0))]
G['C'] = [arc(330, CAP/2, 300, CAP/2+8, 42, 318, 80)]
G['D'] = [ln((40, 0), (40, CAP)), bez((40, CAP), (620, CAP+20), (620, -20), (40, 0))]
G['E'] = [ln((400, CAP), (40, CAP), (40, 0), (420, 0)), ln((40, 360), (330, 360))]
G['F'] = [ln((400, CAP), (40, CAP), (40, 0)), ln((40, 360), (330, 360))]
G['G'] = [arc(330, CAP/2, 300, CAP/2+8, 42, 350, 80), ln((630, 280), (630, 60)), ln((430, 280), (640, 280))]
G['H'] = [ln((40, 0), (40, CAP)), ln((520, 0), (520, CAP)), ln((40, 370), (520, 370))]
G['I'] = [ln((40, 0), (40, CAP))]
G['J'] = [bez((280, CAP), (280, 300), (300, 40), (170, 0)), bez((170, 0), (60, -30), (0, 40), (-10, 100))]
G['K'] = [ln((40, 0), (40, CAP)), ln((470, CAP), (60, 270)), bez((190, 400), (300, 260), (400, 90), (500, 0))]
G['L'] = [ln((40, CAP), (40, 0), (400, 0))]
G['M'] = [ln((20, 0), (70, CAP), (340, 60), (610, CAP), (660, 0))]
G['N'] = [ln((40, 0), (40, CAP), (520, 0), (520, CAP))]
G['O'] = [arc(340, CAP/2, 310, CAP/2+8, 0, 360, 96)]
G['P'] = [ln((40, 0), (40, CAP)), bez((40, CAP), (440, CAP+20), (440, 300), (50, 320))]
G['Q'] = [arc(340, CAP/2, 310, CAP/2+8, 0, 360, 96), bez((330, 140), (420, 60), (560, -40), (680, -80))]
G['R'] = [ln((40, 0), (40, CAP)), bez((40, CAP), (440, CAP+20), (440, 300), (50, 330)), bez((230, 330), (330, 260), (390, 60), (480, 0))]
G['S'] = [bez((440, 600), (360, CAP+40), (60, CAP+20), (70, 530)), bez((70, 530), (80, 380), (440, 370), (450, 190)),
          bez((450, 190), (460, -10), (110, -50), (20, 100))]
G['T'] = [ln((0, CAP), (500, CAP)), ln((250, CAP), (250, 0))]
G['U'] = [bez((40, CAP), (40, 300), (20, -20), (280, -10)), bez((280, -10), (520, 0), (520, 300), (520, CAP))]
G['V'] = [ln((0, CAP), (270, 0), (540, CAP))]
G['W'] = [ln((0, CAP), (200, 0), (400, CAP - 80), (600, 0), (800, CAP))]
G['X'] = [ln((10, CAP), (520, 0)), ln((510, CAP), (20, 0))]
G['Y'] = [ln((0, CAP), (250, 330), (500, CAP)), ln((250, 330), (250, 0))]
G['Z'] = [ln((40, CAP), (480, CAP), (30, 0), (500, 0))]
# digits (old-style feel kept lining for headings)
G['0'] = [arc(230, CAP/2, 200, CAP/2+6, 0, 360, 80)]
G['1'] = [ln((80, CAP-120), (220, CAP), (220, 0))]
G['2'] = [bez((40, 540), (60, CAP+30), (420, CAP+30), (400, 500)), bez((400, 500), (380, 330), (60, 160), (20, 0)), ln((20, 0), (420, 0))]
G['3'] = [bez((40, 590), (120, CAP+30), (420, CAP+20), (380, 520)), bez((380, 520), (350, 400), (250, 390), (180, 390)),
          bez((180, 390), (440, 390), (460, 60), (240, 0)), bez((240, 0), (130, -20), (50, 30), (20, 110))]
G['4'] = [ln((340, 0), (340, CAP), (10, 220), (450, 220))]
G['5'] = [ln((400, CAP), (90, CAP), (60, 400)), bez((60, 400), (200, 460), (450, 440), (430, 200)), bez((430, 200), (410, -30), (120, -40), (20, 90))]
G['6'] = [bez((380, CAP), (130, 620), (30, 400), (40, 230)), arc(240, 210, 200, 220, 180, 540, 80)]
G['7'] = [ln((20, CAP), (430, CAP), (150, 0))]
G['8'] = [arc(230, 530, 160, 165, 0, 360, 60), arc(230, 190, 200, 200, 0, 360, 70)]
G['9'] = [arc(220, 480, 200, 215, 0, 360, 80), bez((420, 470), (420, 250), (330, 40), (70, 0))]
# punctuation
G['period'] = [dot(60, 40)]
G['comma'] = [dot(60, 40), bez((95, 40), (95, -40), (60, -100), (20, -130))]
G['colon'] = [dot(60, 40), dot(60, XH - 40)]
G['semicolon'] = [dot(60, XH - 40), dot(60, 40), bez((95, 40), (95, -40), (60, -100), (20, -130))]
G['hyphen'] = [ln((20, 260), (280, 260))]
G['endash'] = [ln((10, 260), (490, 260))]
G['emdash'] = [ln((10, 260), (990, 260))]
G['quotesingle'] = [ln((60, CAP), (50, CAP - 200))]
G['quoteright'] = [dot(70, CAP - 30, 36), bez((100, CAP - 30), (100, CAP - 110), (70, CAP - 160), (30, CAP - 190))]
G['quoteleft'] = [dot(70, CAP - 160, 36), bez((40, CAP - 160), (40, CAP - 80), (70, CAP - 30), (110, CAP))]
G['quotedblright'] = G['quoteright'] + [dot(190, CAP - 30, 36), bez((220, CAP - 30), (220, CAP - 110), (190, CAP - 160), (150, CAP - 190))]
G['quotedblleft'] = G['quoteleft'] + [dot(190, CAP - 160, 36), bez((160, CAP - 160), (160, CAP - 80), (190, CAP - 30), (230, CAP))]
G['quotedbl'] = [ln((60, CAP), (50, CAP - 200)), ln((170, CAP), (160, CAP - 200))]
G['exclam'] = [bez((70, CAP), (80, 500), (70, 300), (60, 170)), dot(60, 40)]
G['question'] = [bez((40, 560), (60, CAP + 30), (400, CAP + 30), (380, 520)), bez((380, 520), (360, 380), (190, 360), (190, 170)), dot(190, 40)]
G['parenleft'] = [arc(330, 240, 270, 470, 120, 240, 40)]
G['parenright'] = [arc(-110, 240, 270, 470, -60, 60, 40)]
G['slash'] = [ln((0, -120), (320, ASC))]
G['ampersand'] = [bez((560, 0), (330, 230), (60, 420), (140, 590)), bez((140, 590), (210, CAP + 40), (400, 680), (380, 570)),
                  bez((380, 570), (360, 450), (30, 380), (40, 170)), bez((40, 170), (50, -40), (380, -40), (520, 260))]
G['plus'] = [ln((40, 270), (440, 270)), ln((240, 70), (240, 470))]
G['at'] = [arc(330, 290, 300, 320, -30, 330, 80), arc(330, 280, 110, 130, 0, 360, 40), ln((440, 400), (450, 160), (560, 150))]
G['bar'] = [ln((60, ASC), (60, DSC))]
G['percent'] = [arc(120, 560, 90, 120, 0, 360, 40), arc(460, 130, 90, 120, 0, 360, 40), ln((80, 0), (500, CAP))]

UNI = {chr(c): chr(c) for c in range(ord('a'), ord('z') + 1)} | {chr(c): chr(c) for c in range(ord('A'), ord('Z') + 1)}
UNI |= {'period': '.', 'comma': ',', 'colon': ':', 'semicolon': ';', 'hyphen': '-', 'endash': '–', 'emdash': '—', 'quotesingle': "'",
        'quoteright': '’', 'quoteleft': '‘', 'quotedblright': '”', 'quotedblleft': '“', 'quotedbl': '"', 'exclam': '!', 'question': '?',
        'parenleft': '(', 'parenright': ')', 'slash': '/', 'ampersand': '&', 'plus': '+', 'at': '@', 'bar': '|', 'percent': '%'}
UNI |= {d: d for d in '0123456789'}
NAMES = {'0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine'}

def glyph_shape(parts):
    shapes = []
    for p in parts:
        if isinstance(p, tuple) and p[0] == 'dot':
            _, x, y, r = p
            shapes.append(Point(x, y).buffer(r * .9, quad_segs=6).union(sweep([(x - 4, y + r * .3), (x + 4, y - r * .3)], w=r * 1.6)))
        else:
            shapes.append(sweep(p))
    return unary_union(shapes).simplify(1.2)

def build(out_ttf):
    order = ['.notdef', 'space'] + [NAMES.get(k, k) for k in G]
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(order)
    cmap = {32: 'space'} | {ord(UNI[k]): NAMES.get(k, k) for k in G}
    fb.setupCharacterMap(cmap)
    glyphs, metrics = {}, {}
    pen = TTGlyphPen(None); glyphs['.notdef'] = pen.glyph(); metrics['.notdef'] = (500, 0)
    pen = TTGlyphPen(None); glyphs['space'] = pen.glyph(); metrics['space'] = (240, 0)
    for k, parts in G.items():
        geo = glyph_shape(parts)
        minx, miny, maxx, maxy = geo.bounds
        side = {'f': 10, 't': 14, 'r': 26, 'j': 20, 'y': 24, 'T': 20, 'V': 24, 'W': 24, 'Y': 24, 'A': 26}.get(k, 36 if k[0].isalpha() and len(k) == 1 else 30)
        dx = side - minx
        pen = TTGlyphPen(None)
        geoms = getattr(geo, 'geoms', [geo])
        for g in geoms:
            g = orient(g, sign=-1.0)
            for ring in [g.exterior] + list(g.interiors):
                pts = [(round(x + dx), round(y)) for x, y in list(ring.coords)[:-1]]
                clean = [p for i, p in enumerate(pts) if p != pts[i - 1]]
                if len(clean) < 3: continue
                pen.moveTo(clean[0])
                for p in clean[1:]: pen.lineTo(p)
                pen.closePath()
        name = NAMES.get(k, k)
        glyphs[name] = pen.glyph(); metrics[name] = (round(maxx - minx + 2 * side), side)
    fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=900, descent=-260)
    fb.setupNameTable({'familyName': 'Apu Roman', 'styleName': 'Regular',
                       'copyright': 'Copyright 2026 Somdeep Kundu. An original typeface inspired by the lettering of Satyajit Ray.',
                       'licenseDescription': 'SIL Open Font License 1.1'})
    fb.setupOS2(sTypoAscender=900, sTypoDescender=-260, usWinAscent=900, usWinDescent=260, sxHeight=XH, sCapHeight=CAP)
    fb.setupPost(); fb.setupMaxp()
    fb.save(out_ttf)

if __name__ == '__main__':
    build('/home/claude/apu/ApuRoman.ttf'); print('ok')
