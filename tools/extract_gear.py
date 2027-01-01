#!/usr/bin/env python3
"""Extrai equipamento (armas, armaduras, saque, consumiveis, utilitarios, reliquias) para data/gear.json"""
import sys,re,json,warnings
warnings.filterwarnings('ignore')
import pymupdf
doc=pymupdf.open(sys.argv[1])
def page(p):
    pg=doc[p-1]; S=[]
    for b in pg.get_text('dict')['blocks']:
        for l in b.get('lines',[]):
            for s in l['spans']:
                if s['text'].strip() and s['origin'][1]<750: S.append({'x':s['bbox'][0],'x1':s['bbox'][2],'y':s['origin'][1],'f':s['font'].split('+')[-1],'z':s['size'],'t':s['text'].replace(chr(160),' ').strip()})
    G=[x['rect'] for x in pg.get_drawings()]
    return S,G,[ (r.x0,r.y0,r.x1,r.y1) for x in pg.get_drawings() if (r:=x['rect']) and x.get('fill') and .9<x['fill'][0]<.96]
def tables(p):
    S,G,gray=page(p); H=[s for s in S if 'HerosCondensed-Bo' in s['f'] and 7<s['z']<7.7 and s['t'].isupper() or ('HerosCondensed-Bo' in s['f'] and 7<s['z']<7.7 and s['t'].isdigit())]
    rows={}
    for h in H: rows.setdefault(round(h['y']),[]).append(h)
    heads=[(y,sorted(v,key=lambda s:s['x'])) for y,v in sorted(rows.items()) if any(s['t'] in('NAME','ITEM','CONSUMABLE','RELIC','MOD','IMPLANT') for s in v)]
    out=[]
    # colunas lado a lado: separa cabecalhos por salto de coluna repetida
    for hi,(y,v) in enumerate(heads):
        names=[]; 
        for h in v: names.append((h['t'],h['x'],h['x1']))
        xmin,xmax=min(n[1] for n in names)-6,max(569,max(n[2] for n in names))
        nexty=min([a for a,b in heads[hi+1:]]+[750])
        bodyS=[s for s in S if y+3<s['y']<nexty-8 and s['x']>=xmin and s['z']<8.5]
        stop=[s['y'] for s in S if s['y']>y+3 and 'Serif' in s['f'] and s['y']<nexty]
        end=min(stop+[nexty])-9; bodyS=[s for s in bodyS if s['y']<end]
        band=sorted({(round(a[1]),round(a[3])) for a in gray if y-4<a[1]<end})
        m=[]
        for a,b in band:
            if m and a-m[-1][1]<1: pass
            m.append([a,b])
        cuts=sorted({round(y)+4}|{c for a in m for c in a}|{round(end)+3})
        cells=[]
        for a,b in zip(cuts,cuts[1:]):
            if b-a<7: continue
            R=[s for s in bodyS if a<=s['y']<b]
            if not R: continue
            row={}
            for s in sorted(R,key=lambda s:(round(s['y']),s['x'])):
                c=max((n for n in names if n[1]-22<=s['x']),key=lambda n:n[1],default=names[0])
                # usa a coluna cujo inicio esta mais perto a esquerda (celulas alinhadas ao inicio)
                row.setdefault(c[0],[]).append(s)
            row={k:re.sub(r'\s+',' ',' '.join(s['t'] for s in v)) for k,v in row.items()}
            row['_hands']=sum(1 for g in G if 365<g.x0<400 and 4<g.width<6.5 and 6<g.height<8.6 and a-1<=g.y0<b)
            row['_y']=a; row['_bold']=any('Bold' in s['f'] for s in R); cells.append(row)
        out.append({'p':p,'y':y,'cols':[n[0] for n in names],'rows':cells})
    sec=[(s['y'],s['t']) for s in S if 'Serif' in s['f']]+[(s['y'],s['t']) for s in S if 'HerosCondensed-Bo' in s['f'] and 7.7<s['z']<7.9]
    return out,sorted(sec)
doc_=doc
if __name__=='__main__':
    for p in map(int,sys.argv[2].split(',')):
        t,s=tables(p); print('###',p,s)
        for x in t:
            print(x['cols'],x['y'])
            for r in x['rows']: print('  ',{k:v for k,v in r.items() if k not in('_y','_bold')})
