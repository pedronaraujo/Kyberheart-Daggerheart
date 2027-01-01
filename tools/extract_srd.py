#!/usr/bin/env python3
"""Extrai o conteudo do Kyberheart SRD (PDF) para data/srd.json.  uso: extract_srd.py caminho.pdf"""
import sys,re,json,html,warnings
warnings.filterwarnings('ignore')
import pymupdf
doc=pymupdf.open(sys.argv[1])
SERIF,COND='ITCSerif','HerosCondensed'
def lines(p,split=310):
    out=[]
    for b in doc[p-1].get_text('dict')['blocks']:
        for l in b.get('lines',[]):
            for s in l['spans']:
                if not s['text'].strip() and s['size']<6: continue
                x,y=s['origin']
                if y>750: continue
                out.append({'x':s['bbox'][0],'x1':s['bbox'][2],'y':y,'f':s['font'].split('+')[-1].replace('TeXGyre',''),'z':round(s['size'],1),'t':s['text'].replace(chr(160),' ')})
    out.sort(key=lambda s:(0 if split is None or s['x']<split else 1,round(s['y']),s['x']))
    res=[]
    for s in out:
        c=0 if split is None or s['x']<split else 1
        if res and res[-1]['c']==c and abs(res[-1]['y']-s['y'])<2.2: res[-1]['s'].append(s)
        else: res.append({'c':c,'y':s['y'],'x':s['x'],'s':[s],'p':p})
    for r in res: r['s'].sort(key=lambda s:s['x']); r['x']=r['s'][0]['x']
    return res
def first(l): return next((s for s in l['s'] if s['t'].strip()),l['s'][0])
def text(l): return re.sub(r'\s+',' ',''.join(s['t'] for s in l['s'])).strip()
def is_(l,f,z=None): s=first(l); return s['f'].startswith(f) and (z is None or abs(s['z']-z)<.25)
def esc(t): return html.escape(t,quote=False)
def spans_html(ls):
    """junta linhas em HTML com negrito/italico"""
    out=[]
    for l in ls:
        for s in l['s']:
            f=s['f']; k='bi' if 'BoldItal' in f else 'b' if 'Bold' in f else 'i' if 'Italic' in f else ''
            out.append([k,s['t']])
        out.append(['', ' '])
    m=[]
    for k,t in out:
        if m and (m[-1][0]==k or not t.strip()): m[-1][1]+=t
        else: m.append([k,t])
    r=''
    for k,t in m:
        a=len(t)-len(t.lstrip()); b=len(t)-len(t.rstrip()); core=esc(t.strip())
        w={'bi':('<strong><em>','</em></strong>'),'b':('<strong>','</strong>'),'i':('<em>','</em>'),'':('','')}[k]
        r+=(' ' if a else '')+(w[0]+core+w[1] if core else '')+(' ' if b and core else '')
    r=re.sub(r'\s+',' ',r).strip()
    return re.sub(r'(\w)- (?=[a-z])',r'\1-',r)
def paras(ls,gap=16.2):
    """lista de paragrafos; quebra por espaco, coluna, marcador ou titulo em negrito-italico"""
    ps=[];cur=[]
    for l in ls:
        if cur:
            p=cur[-1]; same=p['c']==l['c'] and p['p']==l['p']
            bi='BoldItal' in first(l)['f'] and l['x']-min(a['x'] for a in cur)<3
            bullet=first(l)['t'].strip().startswith('▪')
            if (same and l['y']-p['y']>gap) or bi or bullet: ps.append(cur);cur=[]
            elif not same and re.search(r'[.!?)”’]$',text(p)): ps.append(cur);cur=[]
        cur.append(l)
    if cur: ps.append(cur)
    out=[]
    for c in ps:
        h=spans_html(c); li=h.startswith('▪') or '▪' in h[:12]
        h=h.replace('▪','').strip()
        if li:
            if out and out[-1].startswith('<ul>'): out[-1]=out[-1][:-5]+f'<li>{h}</li></ul>'
            else: out.append(f'<ul><li>{h}</li></ul>')
        elif h: out.append(f'<p>{h}</p>')
    return out
def bullets(ls):
    r=[]
    for l in ls:
        t=text(l)
        if t.startswith('▪') or not r: r.append(t.lstrip('▪ ').strip())
        elif l['y']-prev>17: r.append(t)
        else: r[-1]+=' '+t
        prev=l['y']
    return [re.sub(r'\s+',' ',x) for x in r]
def feats(ls):
    """separa 'Nome: texto' (negrito-italico) em features"""
    fs=[]
    for l in ls:
        s=first(l)
        if 'BoldItal' in s['f'] and ':' in ''.join(a['t'] for a in l['s'] if 'BoldItal' in a['f']):
            n=''.join(a['t'] for a in l['s'] if 'BoldItal' in a['f']).strip().rstrip(':').strip()
            fs.append({'name':n,'l':[{**l,'s':[a for a in l['s'] if 'BoldItal' not in a['f']]}]})
        elif fs: fs[-1]['l'].append(l)
    return [{'name':f['name'],'html':paras(f['l'])} for f in fs]
D={}
# ---- cartas de dominio
cards=[];cur=None
for p in range(39,69):
    ls=lines(p); lv=[(s['x'],s['y'],int(s['t'])) for l in ls for s in l['s'] if s['f'].startswith(SERIF) and abs(s['z']-12.6)<.3 and s['t'].strip().isdigit()]
    for l in ls: l['s']=[s for s in l['s'] if not (s['f'].startswith(SERIF) and abs(s['z']-12.6)<.3)]
    ls=[l for l in ls if l['s'] and text(l)]
    top=any(is_(l,SERIF) and first(l)['z']>20 for l in ls)
    for l in ls:
        s=first(l)
        if top and l['y']<108 and l['c']==0 and (s['z']>20 or s['x']>100): continue
        if s['f'].startswith(SERIF) and abs(s['z']-10.6)<.3:
            rec=next((a['t'] for a in l['s'] if 'RECALL' in a['t']),None); name=''.join(a['t'] for a in l['s'] if a['f'].startswith(SERIF)).strip()
            n=min((v for v in lv if (v[0]<310)==(l['c']==0)),key=lambda v:abs(v[1]-l['y']))
            if rec is None: cur['name']+=' '+name; continue
            cur={'name':name,'recall':int(re.search(r'\d+',rec)[0]),'level':n[2],'page':p,'l':[]};cards.append(cur)
        elif s['f'].startswith(COND) and s['z']<8 and re.search(r'(ABILITY|TECHNIQUE|KIT)$',text(l)):
            d,t=text(l).rsplit(' ',1); cur['domain']=d.lower(); cur['type']=t.lower()
        elif s['f'].startswith(COND): continue
        elif cur: cur['l'].append(l)
for c in cards:
    i=0
    while i<len(c['l']) and first(c['l'][i])['f'].endswith('Italic'): i+=1
    c['flavor']=re.sub(r'</?em>','',spans_html(c['l'][:i])); c['html']=paras(c['l'][i:]); del c['l']
D['cards']=cards
# ---- ancestralidades e comunidades
def heritage(pages,start):
    out=[];cur=None
    for p in pages:
        for l in lines(p):
            if not text(l): continue
            if is_(l,SERIF,11.3): cur={'name':text(l),'page':p,'l':[]};out.append(cur)
            elif first(l)['f'].startswith(SERIF) or first(l)['z']<9: continue
            elif cur: cur['l'].append(l)
    for o in out:
        i=next(k for k,l in enumerate(o['l']) if 'BoldItal' in first(l)['f'])
        o['desc']=paras(o['l'][:i],15); o['features']=feats(o['l'][i:]); del o['l']
    return out
D['ancestries']=heritage([32,33],0); D['communities']=heritage([34,35,36],0)
# ---- classes
TR=['Agility','Strength','Finesse','Instinct','Presence','Knowledge']
classes=[]
for p in range(10,31,2):
    ls=[l for l in lines(p)]; al=lines(p,None)
    flat=[s for l in al for s in l['s']]
    name=''.join(s['t'] for s in flat if s['f'].startswith(SERIF) and abs(s['z']-29.8)<.3 and s['x']<440).strip()
    nums=[int(s['t']) for s in sorted(flat,key=lambda s:s['x']) if s['f'].startswith(SERIF) and abs(s['z']-29.8)<.3 and s['x']>440]
    doms=[s['t'].strip().lower() for s in sorted(flat,key=lambda s:s['x']) if s['f'].startswith(COND) and abs(s['z']-8.9)<.2]
    tag=' '.join(s['t'].strip() for s in flat if s['f'].endswith('Italic') and s['x']>190 and s['y']<118 and 'BoldItal' not in s['f'])
    guideY=next(l['y'] for l in ls if text(l)=='Character Guide')
    body=[l for l in ls if 145<l['y']<guideY-4]
    sec='desc';S={'desc':[],'hope':[],'class':[]}
    for l in body:
        if is_(l,SERIF,12.3): sec='hope' if 'Hope Feature' in text(l) else 'class'; continue
        S[sec].append(l)
    guide={};k=None
    for l in [l for l in al if l['y']>guideY+4]:
        a=''.join(s['t'] for s in l['s'] if 'Bold' in s['f'] and s['x']<130).strip(); b=''.join(s['t'] for s in l['s'] if s['x']>=130).strip()
        if a: k=a;guide[k]=b
        elif k and l['s'][0]['x']>=130: guide[k]+=(('' if guide[k].endswith('-') else ' ')+b)
    sg=guide['Suggested Traits']; main=sg.split('(')[0]
    traits={t.lower():int(v.replace('−','-')) for t,v in re.findall(r"(\w+)\s+([+−-]\d)",main.replace("\xa0"," "))}
    c={'name':name,'page':p,'evasion':nums[0],'hp':nums[1],'domains':doms,'tagline':tag,'desc':paras(S['desc'],16.5),'hope':feats(S['hope'])[0],'features':feats(S['class']),'guide':guide,'traits':traits,'subs':[]}
    # subclasses
    q=lines(p+1); sub=None;st=None;mode=None;Q={'bg':[],'cn':[]}
    for l in q:
        t=text(l)
        if not t or l['y']<100: continue
        if is_(l,SERIF,14.1):
            sub={'name':''.join(s['t'] for s in l['s'] if s['f'].startswith(SERIF)).strip(),'trait':re.search(r'Focus Trait: (.+)',t)[1].lower(),'desc':[], 'F':{}};c['subs'].append(sub);mode='sub';st=None
        elif is_(l,SERIF,12.3): mode='bg' if 'Background' in t else 'cn'
        elif mode in('bg','cn'): Q[mode].append(l)
        elif re.match(r'(FOUNDATION|SPECIALIZATION|MASTERY) FEATURE',t): st=t.split()[0].lower();sub['F'][st]=[]
        elif st: sub['F'][st].append(l)
        else: sub['desc'].append(l)
    for s in c['subs']: s['desc']=paras(s['desc']); s['features']={k:feats(v) for k,v in s.pop('F').items()}
    c['background']=bullets(Q['bg']); c['connections']=bullets(Q['cn']); classes.append(c)
D['classes']=classes
json.dump(D,open('data/srd.json','w'),ensure_ascii=False,indent=1)
import collections
print(len(cards),collections.Counter(c['domain'] for c in cards),collections.Counter(c['type'] for c in cards))
print(len(D['ancestries']),[len(a['features']) for a in D['ancestries']],len(D['communities']),[len(a['features']) for a in D['communities']])
for c in classes: print(c['name'],c['domains'],c['evasion'],c['hp'],c['hope']['name'],[f['name'] for f in c['features']],[(s['name'],s['trait'],{k:[f['name'] for f in v] for k,v in s['features'].items()}) for s in c['subs']],len(c['background']),len(c['connections']),c['traits'],'|',c['guide']['Suggested Gear'])
print([c['name'] for c in cards if not c['html'] or not c['flavor']])
