#!/usr/bin/env python3
"""Normaliza as tabelas extraidas em data/gear.json.  uso: gear_json.py srd.pdf"""
import sys,re,json
sys.path.insert(0,'tools'); import extract_gear as X
T={p:X.tables(p)[0] for p in range(92,102)}
TR='Agility Strength Finesse Instinct Presence Knowledge Attuned'.split(); up={t.upper() for t in TR}
W=[];A=[]
def hands(p,row,t):
    import pymupdf
    return row['_hands']
def dmg(s):
    m=re.match(r'(d\d+)(?:\+(\d+))?(?: (phy|frc))?',s); return m[1],int(m[2] or 0),m[3]
def feats(s): return [x.strip() for x in re.split(r';\s*',s)] if s else []
# mao(s): conta os icones na coluna BURDEN de cada tabela
def burden(p,y0,y1,x0,x1):
    G=X.doc[p-1].get_drawings(); return sum(1 for g in G if x0<g['rect'].x0<x1 and 4<g['rect'].width<6.5 and 6<g['rect'].height<8.6 and y0-1<=g['rect'].y0<y1)
def nameRows(p):
    """linhas base: cada nome em negrito 8.2 na coluna 1"""
    S,_,_=X.page(p); return S
def table(p,idx,trait=None):
    """le por linha de base dos nomes (robusto a secoes no meio)"""
    t=T[p][idx]; S,G,_=X.page(p); yh=t['y']
    others=[q['y'] for q in T[p] if q['y']>yh]; ser=[s['y'] for s in S if 'Serif' in s['f'] and s['y']>yh]; end=min(others+ser+[752])-10
    H=sorted([s for s in S if abs(s['y']-yh)<2 and 'HerosCondensed-Bo' in s['f']],key=lambda s:s['x'])
    N=[s for s in S if yh<s['y']<end and abs(s['x']-H[0]['x'])<6 and 'Pagella-Bold' in s['f']]
    sec=[(s['y'],s['t']) for s in S if s['t'] in up and yh<s['y']<end]
    bx=next((h['x'] for h in H if h['t']=='BURDEN'),None)
    rows=[]
    for i,n in enumerate(N):
        r={'NAME':n['t']}; L=[]
        for s in S:
            if s is n or not(yh+3<s['y']<end) or s['t'] in up: continue
            if min(N,key=lambda m:abs(m['y']-s['y']+ (0)))is n and abs(s['y']-n['y'])<9: L.append(s)
        for s in sorted(L,key=lambda s:(s['x']//1 if 0 else 0,round(s['y']),s['x'])):
            c=min(H,key=lambda h:0 if h['x']-24<=s['x']<=h['x1']+4 else min(abs(h['x']-s['x']),abs(h['x1']-s['x'])))
            cand=[h for h in H if h['x']-12<=s['x']]; 
            if s['f'].endswith('Regular') or 'Italic' in s['f'] or 'Pagella' in s['f']:
                c=max(cand,key=lambda h:h['x']) if cand else H[0]
            r[c['t']]=(r.get(c['t'],'')+' '+s['t']).strip()
        r['hands']=burden(p,n['y']-9,n['y']+5,bx-6,bx+34) if bx else 1
        r['sec']=next((t for y,t in reversed(sec) if y<n['y']),None); rows.append(r)
    return rows
def addW(name,tier,trait,rng,d,b,ty,hands,fe,ex,sec,base):
    W.append({'name':name,'base':base,'tier':tier,'trait':trait.lower(),'range':{'MELEE':'melee','VERY CLOSE':'veryClose','CLOSE':'close','FAR':'far','VERY FAR':'veryFar'}[rng],'dice':d,'bonus':b,'type':ty,'hands':hands,'features':fe,'examples':ex or '','secondary':sec})
PRE={1:'',2:'Improved ',3:'Advanced ',4:'Legendary '}
def tiers(rows,ty,sec=False):
    for r in rows:
        for t in range(1,5):
            d,b,y=dmg(r[str(t)]); fe=[]
            for f in feats(r.get('FEATURE')):
                m=re.match(r'(.+?) \((\+\d(?:/\+\d)+)\)',f); fe.append(f'{m[1]} ({m[2].split("/")[t-1]})' if m else f)
            addW(PRE[t]+r['NAME'],t,r.get('TRAIT') or r['sec'],r['RANGE'],d,b,ty or r['TYPE'],1 if sec else r['hands'],fe,r.get('EXAMPLES'),sec,r['NAME'])
tiers(table(92,0),'phy')
k=table(93,0)
for r in k: r['sec']=r['sec'] or 'KNOWLEDGE'
tiers(k,'phy'); tiers(table(93,1),'frc')
def single(rows,sec=False,tier=None):
    for r in rows:
        tt=r.get('TIER') or ''; tr=r.get('TRAIT') or ''
        m=re.search(r'\d',tt+' '+tr); t=tier or int(m[0]); tr=re.sub(r'[\d ]','',tr) or re.sub(r'[\d ]','',tt)
        d,b,y=dmg(r['DAMAGE']); addW(r['NAME'],t,tr,r['RANGE'],d,b,y,1 if sec else r['hands'],feats(r.get('FEATURE')),r.get('EXAMPLES'),sec,r['NAME'])
single(table(93,2)); single(table(93,3),tier=1); tiers(table(94,0),None,True); single(table(94,1),True)
for r in T[95][0]['rows']:
    m=re.match(r"(.+?) ((?:\d+ / \d+|—).*)$",r['NAME']); tail=(m[2]+' '+r['FEATURE'].split(' ')[0]); fe=r['FEATURE'].split(' ',1)[1]
    cells=re.findall(r'(\d+) / (\d+) (\d+)|(— —)',tail); first=True
    for t,c in enumerate(cells,1):
        if c[3]: continue
        A.append({'name':('' if first else PRE[t])+m[1],'base':m[1],'tier':t,'major':int(c[0]),'severe':int(c[1]),'score':int(c[2]),'feature':fe,'examples':r.get('EXAMPLES','')}); first=False
for r in T[95][1]['rows']:
    a,b=map(int,re.findall(r'\d+',r['BASE THRESHOLDS'])); A.append({'name':r['NAME'],'base':r['NAME'],'tier':int(r['TIER']),'major':a,'severe':b,'score':int(r['BASE SCORE']),'feature':r['FEATURE'],'examples':r.get('EXAMPLES','')})
fix=lambda s:re.sub(r' ([.,])',r'\1',s)
loot=[];cons=[];util=[]
for p,i in [(96,0),(97,0)]:
    for r in T[p][i]['rows']: loot.append({'name':r['ITEM'],'roll':int(r['ROLL']),'effect':fix(r['EFFECT']),'table':'loot'})
for p,i,tb in [(97,1,'more'),(98,0,'more'),(98,1,'moreRare')]:
    for r in T[p][i]['rows']: loot.append({'name':r['ITEM'],'roll':int(r['ROLL']),'effect':fix(r['EFFECT']),'table':tb})
for p,i in [(98,2),(99,0),(100,0),(100,1)]:
    for r in T[p][i]['rows']: cons.append({'name':r['CONSUMABLE'],'roll':int(r.get('ROLL',0)) or None,'rarity':r['RARITY'].lower(),'effect':fix(r['EFFECT'])})
for p,ids in [(100,(2,3,4)),(101,(0,1))]:
    for i in ids:
        for r in T[p][i]['rows']: util.append({'name':r['ITEM'],'effect':fix(r['FUNCTION']),'price':r['PRICE']})
for r in T[101][2]['rows']: util.append({'name':r['ITEM'],'effect':fix(r['EFFECT']),'price':'','relic':r['CATEGORY']})
# textos das features de arma e armadura
F={'weapon':{},'armor':{}}
t=open('/home/claude/src/kyberheart-srd-v4.0.txt').read().split('\f')
def ft(txt,store):
    cur=None
    for l in txt.split('\n'):
        m=re.match(r'^ ?([A-Z][A-Za-z-]+(?: [A-Z][a-z]+)?) {3,}(\S.*)$',l)
        if m: cur=m[1]; store[cur]=m[2].strip()
        elif cur and re.match(r'^ {8,}\S',l): store[cur]+=' '+l.strip()
        elif l.strip(): cur=None
a=t[89]; ft(a[a.index('Weapon Features'):a.index('KYBERHEART SRD')],F['weapon']); ft(t[90][:t[90].index('KYBERHEART SRD')],F['weapon'])
a=t[93]; ft(a[a.index('Armor Features'):a.index('KYBERHEART SRD')],F['armor']); a=t[94]; ft(a[:a.index('Armor by Tier')],F['armor'])
json.dump({'weapons':W,'armors':A,'loot':loot,'consumables':cons,'utility':util,'features':F},open('data/gear.json','w'),ensure_ascii=False,indent=1)
print(len(W),len(A),len(loot),len(cons),len(util)); print(len(F['weapon']),len(F['armor']))
import collections
print(collections.Counter((w['trait'],w['hands']) for w in W))
used={re.sub(r' \(.*','',f) for w in W for f in w['features']}; print('sem texto:',used-set(F['weapon']),{a['feature'] for a in A}-set(F['armor']))
for w in W:
    if w['tier']==1 or w['base']==w['name']: print(w['name'],w['tier'],w['trait'],w['range'],w['dice'],w['bonus'],w['type'],w['hands'],w['features'],w['examples'],end=' | ')
