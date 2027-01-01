"""Encontra, para cada carta/feature do Kyberheart, o equivalente nativo do sistema Daggerheart (por semelhanca de texto)."""
import json,re,glob,sys,html
from rapidfuzz import fuzz
SYS=sys.argv[1] if len(sys.argv)>1 else '/home/claude/dh'
def norm(h):
    t=html.unescape(re.sub(r'<[^>]+>',' ',h or '')).lower().replace('’',"'")
    for a,b in [('spellcast','focus'),('magic damage','force damage'),('magical','force'),('hp','hit point'),('grimoire','kit'),('spell','technique'),('gold','credits'),('creature','target'),('you can ','')]: t=t.replace(a,b)
    return re.sub(r'[^a-z0-9+ ]',' ',re.sub(r'\s+',' ',t)).strip()
N=[]
for p in glob.glob(SYS+'/src/packs/**/*.json',recursive=True):
    d=json.load(open(p))
    if d.get('type') in('domainCard','feature','loot','consumable') and 'description' in d.get('system',{}): N.append((d['type'],d['name'],norm(d['system']['description']),p,d))
S=json.load(open('data/srd.json')); G=json.load(open('data/gear.json')) if glob.glob('data/gear.json') else {}
Q=[]
for c in S['cards']: Q.append(('card',f"card:{c['name']}",' '.join(c['html'])))
for c in S['classes']:
    for f in [c['hope']]+c['features']: Q.append(('feature',f"feat:{c['name']}:{f['name']}",' '.join(f['html'])))
    for s in c['subs']:
        for v in s['features'].values():
            for f in v: Q.append(('feature',f"feat:{s['name']}:{f['name']}",' '.join(f['html'])))
for a in S['ancestries']+S['communities']:
    for f in a['features']: Q.append(('feature',f"feat:{a['name']}:{f['name']}",' '.join(f['html'])))
for k in ('loot','consumables'):
    for x in G.get(k,[]): Q.append((k,f"{k}:{x['name']}",x['effect']))
out={}
for k,key,h in Q:
    t=norm(h); nums=sorted(re.findall(r'\d+d\d+|d\d+|\+\d+|\d+',t)); best=None
    for ty,n,nt,p,d in N:
        if (k=='card')!=(ty=='domainCard') and not(k!='card' and ty!='domainCard'): continue
        r=.5*fuzz.ratio(t,nt)+.5*fuzz.token_sort_ratio(t,nt)
        if best is None or r>best[0]: best=(r,n,ty,p,nt)
    same=sorted(re.findall(r'\d+d\d+|d\d+|\+\d+|\d+',best[4]))==nums
    out[key]={'score':round(best[0]),'native':best[1],'type':best[2],'path':best[3].replace(SYS+'/',''),'nums':same}
json.dump(out,open('data/native.json','w'),ensure_ascii=False,indent=1)
import collections
b=collections.Counter((k.split(':')[0],'>=80' if v['score']>=80 else '65-79' if v['score']>=65 else '<65',v['nums']) for k,v in out.items()); print(b)
for k,v in sorted(out.items(),key=lambda x:-x[1]['score']):
    if 58<=v['score']<82: print(v['score'],v['nums'],k,'<-',v['native'])
