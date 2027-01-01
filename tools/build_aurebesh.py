import re,json,base64,io
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.cu2quPen import Cu2QuPen
s=open('src/au.svg').read(); b=s[s.rfind('</defs>'):]
P=[m[1] for m in re.finditer(r'<path [^>]*fill="rgb\(89\.019775%[^>]*? d="([^"]*)"',b)]
keys=list("ABCDEFGHIJKLMNOPQRSTUVWXYZ")+["AE","CH","EO","KH","NG","OO","SH","TH"]+list("0123456789")+[".",",","?","!",":","-","'",'"']
assert len(P)==len(keys)==52
def parse(d):
    out=[];
    for c,a in re.findall(r'([MLCZ])([^MLCZ]*)',d):
        n=list(map(float,a.split())); out.append((c,[(n[i],n[i+1]) for i in range(0,len(n),2)]))
    return out
G=[parse(p) for p in P]
def bb(g):
    xs=[x for c,p in g for x,y in p]; ys=[y for c,p in g for x,y in p]; return min(xs),min(ys),max(xs),max(ys)
grp=[range(0,13),range(13,26),range(26,34),range(34,52)]
print([[tuple(round(v,1) for v in bb(G[i])) for i in r] for r in grp])
json.dump({'keys':keys,'g':G},open('src/au.json','w'))
glyphs={}; cmap={}; hm={}
def name(i): return 'g%d'%i
order=['.notdef','space']
for r in grp:
    ref=[i for i in r if i<44]
    top=sorted(bb(G[i])[1] for i in ref)[len(ref)//2]; bot=sorted(bb(G[i])[3] for i in ref)[len(ref)//2]
    k=700/(bot-top)
    for i in r:
        x0,y0,x1,y1=bb(G[i])
        if i<34: k=700/(y1-y0); bot=y1
        pen=TTGlyphPen(None); q=Cu2QuPen(pen,1.0,reverse_direction=False); op=False
        f=lambda p:((p[0]-x0)*k+60,(bot-p[1])*k)
        for c,p in G[i]:
            if c=='M':
                if op: q.closePath()
                q.moveTo(f(p[0])); op=True; n=0
            elif c=='L': q.lineTo(f(p[0])); n+=1
            elif c=='C': q.curveTo(*map(f,p)); n+=1
            elif c=='Z' and op: q.closePath(); op=False
        if op: q.endPath()
        order.append(name(i)); glyphs[name(i)]=pen.glyph(); hm[name(i)]=(round((x1-x0)*k+120),60)
        K=keys[i]
        if len(K)==1:
            cmap[ord(K)]=name(i)
            if K.isalpha(): cmap[ord(K.lower())]=name(i)
        else: cmap[0xE000+i-26]=name(i)
e=TTGlyphPen(None).glyph(); glyphs['.notdef']=e; glyphs['space']=TTGlyphPen(None).glyph(); hm['.notdef']=(500,0); hm['space']=(420,0); cmap[32]='space'; cmap[0x2019]=cmap[39]; cmap[0x2014]=cmap[0x2013]=cmap[45]
fb=FontBuilder(1000,isTTF=True); fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs); fb.setupHorizontalMetrics(hm); fb.setupHorizontalHeader(ascent=850,descent=-200); fb.setupNameTable({'familyName':'KH Aurebesh','styleName':'Regular'}); fb.setupOS2(sTypoAscender=850,sTypoDescender=-200); fb.setupPost()
fb.save('src/aurebesh.ttf')
d=open('src/dom.svg').read(); d=d[d.rfind('</defs>'):]
W=[m[1] for m in re.finditer(r'<path [^>]*fill="rgb\(100%[^>]*? d="([^"]*)"',d)]
W=[w for w in W if 'M' in w]; D=[]
for w in W:
    g=parse(w); x=bb(g); D.append((x,w)); print([round(v) for v in x])
json.dump(D,open('src/dom.json','w'))
