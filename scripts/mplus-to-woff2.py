"""M+ BITMAP FONTS 12ドット（X11 の PCF 形式）を、ドットの形のまま WOFF2 に変換する。
必要な物：pip install fonttools brotli freetype-py と、Ubuntu/Debian の xfonts-mplus
使い方：python3 scripts/mplus-to-woff2.py <pcfのフォルダ> <フォント名> <漢字のpcf> <英数字のpcf> 12 10 <出力名>
例：… MPlus12 mplus_j12r.pcf.gz mplus_f12r.pcf.gz 12 10 assets/fonts/mplus-12
字の上下の基準（ascent・descent）は、前のフォント DotGothic16 と同じ割合にして、画面の並びを変えない。
"""
import os,sys
import freetype as ft
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
M=sys.argv.pop(1).rstrip('/')+'/'
def load(f):
    F=ft.Face(M+f); F.select_size(0); 
    F.set_charmap(F.charmaps[0]); out={}; c,g=F.get_first_char()
    while g:
        F.load_glyph(g)
        s=F.glyph; b=s.bitmap; rows=[]
        for y in range(b.rows):
            r=b.buffer[y*abs(b.pitch):(y+1)*abs(b.pitch)]; rows.append([(r[x>>3]>>(7-(x&7)))&1 for x in range(b.width)])
        out[c]=(rows,s.bitmap_left,s.bitmap_top,s.advance.x>>6); c,g=F.get_next_char(c,g)
    return out,F
# M+ に入っていない記号（本作で描いたもの）。12×12、下から2段目が文字の下の線
EXTRA={
0x25b6:'''
............
..#.........
..###.......
..#####.....
..#######...
..#########.
..#######...
..#####.....
..###.......
..#.........
............
............''',
0x2713:'''
............
............
..........#.
.........##.
........##..
.#.....##...
.##...##....
..##.##.....
...###......
....#.......
............
............''',
0x2610:'''
............
.##########.
.#........#.
.#........#.
.#........#.
.#........#.
.#........#.
.#........#.
.#........#.
.##########.
............
............''',
0x2611:'''
...........#
.#########.#
.#.......##.
.#.......##.
.#......##..
.#.#....###.
.#.##..##.#.
.#..####..#.
.#...##...#.
.##########.
............
............''',
0xa9:'''
............
...######...
..#......#..
.#..####..#.
.#.#....#.#.
.#.#......#.
.#.#......#.
.#.#....#.#.
.#..####..#.
..#......#..
...######...
............''',
}
def make(name,kanji,asc,px,ascent,out):
    K,_=load(kanji); A,_=load(asc); G={}
    for c,v in K.items():
        hi,lo=(c>>8)|0x80,(c&255)|0x80
        try: u=bytes([hi,lo]).decode('euc_jp')
        except UnicodeDecodeError: continue
        G[ord(u)]=v
    for a,b in ((0x301c,0xff5e),(0x2015,0x2014),(0x2212,0xff0d),(0x2016,0x2225)):
        if a in G: G.setdefault(b,G[a])
        if b in G: G.setdefault(a,G[b])
    for c,v in A.items():
        if 32<=c<127: G[c]=v
    for c,art in EXTRA.items(): G.setdefault(c,([[int(x=='#') for x in r] for r in art.strip().split('\n')],0,ascent,px))
    U=64; names=['.notdef']+[f'u{c:04X}' for c in sorted(G)]; gl={}; mt={}
    e=TTGlyphPen(None); gl['.notdef']=e.glyph(); mt['.notdef']=(px*U,0)
    for c,(rows,l,t,adv) in G.items():
        p=TTGlyphPen(None); open_={}
        def rect(x0,x1,y0,y1):
            a,b,tt,o=(l+x0)*U,(l+x1)*U,(t-y0)*U,(t-y1)*U; p.moveTo((a,o)); p.lineTo((a,tt)); p.lineTo((b,tt)); p.lineTo((b,o)); p.closePath()
        for y in range(len(rows)+1):
            runs=set()
            if y<len(rows):
                x=0; r=rows[y]
                while x<len(r):
                    if r[x]:
                        s=x
                        while x<len(r) and r[x]: x+=1
                        runs.add((s,x))
                    else: x+=1
            for k in list(open_):
                if k not in runs: rect(k[0],k[1],open_.pop(k),y)
            for k in runs: open_.setdefault(k,y)
        n=f'u{c:04X}'; gl[n]=p.glyph(); xs=[x for x,_ in gl[n].coordinates] if gl[n].numberOfContours else [0]; mt[n]=(adv*U,min(xs))
    fb=FontBuilder(px*U,isTTF=True); fb.setupGlyphOrder(names); fb.setupCharacterMap({c:f'u{c:04X}' for c in G}); fb.setupGlyf(gl); fb.setupHorizontalMetrics(mt); up,d=round(1.16*px*U),round(0.288*px*U)
    fb.setupHorizontalHeader(ascent=up,descent=-d); fb.setupNameTable({'familyName':name,'styleName':'Regular'}); fb.setupOS2(sTypoAscender=up,sTypoDescender=-d,usWinAscent=up,usWinDescent=d); fb.setupPost(); fb.font.flavor='woff2'; fb.font.save(out+'.woff2')
    print(name,len(G),os.path.getsize(out+'.woff2'))
make(*[a if i not in (3,4) else int(a) for i,a in enumerate(sys.argv[1:])])
