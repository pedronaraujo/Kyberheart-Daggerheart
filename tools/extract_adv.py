#!/usr/bin/env python3
"""Extrai adversarios, naves inimigas e ambientes do SRD para data/adv.json.  uso: extract_adv.py srd.pdf"""
import sys,re,json,os,collections
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'extract_srd.py')).read().split('\ndef feats')[0]
exec(compile(src,'extract_srd','exec'))
def badges(p):
    """selos desenhados (papel, tipo de acao): assinatura pelo numero de curvas de cada letra"""
    out=[]; cur=None
    D=[(g['rect'],g.get('fill'),len(g['items']),g) for g in doc[p-1].get_drawings()]
    G=sorted([(r.y1,r.x0,r.x1,r.y0,f,n) for r,f,n,g in D if r.height<9.5 and r.width<9.5 and r.height>1.5],key=lambda t:(round(t[3]/3),t[1]))
    R=[(r,f,n) for r,f,n,g in D if 9<r.height<16 and 25<r.width<80]
    rows=[]
    for y1,x0,x1,y0,f,n in sorted(G,key=lambda t:(t[1]>=310,t[0],t[1])):
        for w in rows:
            if abs(w['y']-y1)<2.5 and -1<x0-w['x1']<5.5: w['x1']=max(w['x1'],x1); w['n'].append(n); w['y']=max(w['y'],y1); break
        else: rows.append({'x0':x0,'x1':x1,'y':y1,'n':[n],'f':f})
    for w in rows:
        box=next(((r,f) for r,f,n in R if r.x0-2<=w['x0'] and w['x1']<=r.x1+2 and r.y0-2<=w['y']<=r.y1+2),None)
        out.append({'x':w['x0'],'x1':w['x1'],'y':w['y'],'sig':'-'.join(map(str,w['n'])),'box':None if not box else 'dark' if box[1] and box[1][0]<.3 else 'grey' if box[1] else 'line','bw':round(box[0].width,1) if box else 0})
    return out

ROLE={'22-26-28-24-26-34-24':'standard','32-24|17-32':'skulk','17-32-26-24-32-34':'leader','32-34-24-46':'bruiser','46-24|17-24':'solo','32-16-32-28-22':'event','13-34-12-28':'minion','18-32-24|34-24-32':'horde','27-27-24':'support','65-32-28-27':'exploration','68|46-24':'socialEnv','31-22-34-26':'traversal','34-26-28-40':'ranged','19-46-24':'social'}
ENV=('event','exploration','socialEnv','traversal')
def kind(b):
    if b['box']=='grey' and b['sig']=='26-34': return 'action'
    if b['box']=='line' and b['sig']=='34-32-26-34': return 'reaction'
    if b['box']=='line' and b['sig'].startswith('32-16'): return 'evolution'
    if b['box'] is None and b['sig']=='27-26-46-46': return 'passive'
def run(a,b):
    R=[];cur=None;sec='';feat=None;mode=None
    for p in range(a,b+1):
        B=badges(p); L=lines(p)
        for l in list(L):  # o patamar e a classe ficam numa linha de base um pouco diferente da do titulo
            if re.match(r'^TIER \d',text(l)):
                h=[x for x in L if x is not l and x['c']==l['c'] and abs(x['y']-l['y'])<14 and first(x)['f'].startswith('ITCSerif')]
                if h: h=min(h,key=lambda x:abs(x['y']-l['y'])); h['s']+=l['s']; h['ty']=l['y']; L.remove(l)
                else: print('patamar solto',p,text(l))
        for i,l in enumerate(L):
            f=first(l); t=text(l); c=l['c']
            near=[x for x in B if abs(x['y']-l['y'])<7 and (x['x']>=310)==(c==1)]
            if any(x['sig']=='16' and x['box'] is None and x['x']<l['x'] for x in near): l['s'].insert(0,{**f,'x':f['x'],'t':'▪ '})
            tl=re.match(r'^TIER (\d)',t) and cur is not None and '_half' in cur
            if f['f'].startswith('ITCSerif') or tl:
                if tl: pass
                elif f['z']>14.5 or not re.search(r'TIER \d',t):
                    if f['z']>14.5: sec=t; cur=None; continue
                    # titulo em duas linhas
                    pend=t; 
                    nxt=L[i+1] if i+1<len(L) else None
                    l['_t']=t; cur={'_half':t}; continue
                name=text({'s':[s for s in l['s'] if s['f'].startswith('ITCSerif')]}) if not tl else cur['_half']; tier=int(re.search(r'TIER (\d)',t)[1]); extra=re.search(r'\(([^)]+)\)\s*$',t)
                D='|'.join(x['sig'] for x in sorted([x for x in B if x['box']=='dark' and abs(x['y']-l.get('ty',l['y']))<8 and (x['x']>=310)==(c==1)],key=lambda x:x['x']))
                role=next((v for k,v in ROLE.items() if k in D),None)
                cur={'name':name,'tier':tier,'role':role,'extra':extra[1] if extra else '','section':sec,'page':p,'desc':[],'mot':[],'stats':{},'attack':None,'exp':[],'feats':[],'seen':'','pot':[]}; R.append(cur); mode='desc'; cur['stats'].update({'DIFFICULTY':'14'} if name=='Duel' else {}); feat=None; continue
            if cur is None or '_half' in cur: 
                if cur and re.match(r'TIER',t): print('meio titulo?',p,cur,t)
                continue
            if t.startswith('Motives & Tactics:') or t.startswith('Impulses:'): mode='mot'; cur['mot'].append(l); continue
            k=next((kind(x) for x in near if kind(x)),None)
            if k and f['f'].startswith('Pagella-Bold') and f['z']>8.8:
                bx=min(x['x'] for x in near if kind(x)); bold=[s for s in l['s'] if s['x']<bx]; rest=[s for s in l['s'] if s['x']>=bx]
                feat={'name':text({'s':bold}),'form':k,'ls':[{**l,'s':rest or [{**l['s'][-1],'t':''}]}]}; cur['feats'].append(feat); mode='feat'; continue
            if t.startswith('SEEN IN'): cur['seen']=t[7:].strip(); mode='seen'; continue
            if mode=='seen': cur['seen']+=' '+t; continue
            if f['z']>11 and re.match(r'^(\d|\(|Same|See|The )',t) and mode in('mot','desc'):
                env=cur['role'] in ENV; mode='stats'
                cur['_row']=[(round(s['x']),s['t'].strip()) for s in l['s'] if s['t'].strip()]
                if env:
                    cur['stats']['DIFFICULTY']=f['t'].strip(); rest=[s for s in l['s'] if s is not f and s['t'].strip()]
                    if rest: cur['pot'].append({**l,'s':rest})
                    mode='pot'
                continue
            if 'POTENTIAL ADVERSARIES' in t: mode='pot'; continue
            if mode=='pot' and cur['stats'].get('DIFFICULTY') is None and re.match(r'^\d',t) and f['z']>11: cur['stats']['DIFFICULTY']=f['t'].strip(); l={**l,'s':[s for s in l['s'] if s is not f]}; cur['pot'].append(l); continue
            if t.startswith('DIFFICULTY') and cur['role'] in ENV: cur['pot'].append({**l,'s':[s for s in l['s'] if 'DIFFICULTY' not in s['t']]}); continue
            if False: pass
            if t.startswith('DIFFICULTY'):
                lab=[(s['x'],s['t'].strip()) for s in l['s'] if s['t'].strip()]
                for x,v in cur.get('_row',[]):
                    n=min(lab,key=lambda q:abs(q[0]-x))[1]
                    if abs(min(lab,key=lambda q:abs(q[0]-x))[0]-x)<25: cur['stats'][n]=v
                if 'POTENTIAL' in t or cur['role'] in ENV: mode='pot'; cur['pot'].append(l)
                continue
            if t.startswith('ATTACK'): cur['attack']=re.sub(r'^ATTACK\s*','',t); mode='atk'; continue
            if t.startswith('EXPERIENCE'): cur['exp'].append(re.sub(r'^EXPERIENCES?\s*','',t)); mode='exp'; continue
            if mode=='atk': cur['attack']+=' '+t
            elif mode=='exp': cur['exp'].append(t)
            elif mode=='desc': cur['desc'].append(l)
            elif mode=='mot': cur['mot'].append(l)
            elif mode=='pot': cur['pot'].append(l)
            elif mode=='feat': feat['ls'].append(l)
            else: print('sobra',p,mode,t[:80])
    for r in R:
        r.pop('_row',None); r['desc']=' '.join(text(l) for l in r['desc']); r['mot']=re.sub(r'^(Motives & Tactics|Impulses):\s*','',' '.join(text(l) for l in r['mot'])); r['exp']=' '.join(r['exp'])
        r['pot']=' '.join(text(l) for l in r['pot'])
        for f in r['feats']: f['html']=paras(f.pop('ls'))
    return R
if __name__=='__main__':
    O={'adversaries':run(137,159),'ships':run(160,168),'environments':run(169,177)}
    for k in O:
        for r in O[k]:
            for i,f in enumerate(r['feats']):
                f['html']=[re.sub(r'\s*(?:<em>)?Inspired by:.*?(</p>)$',r'\1',h) for h in f['html']]; f['html']=[h for h in f['html'] if h!='<p></p>']
                if f['html'] and f['html'][-1].endswith('and add</p>') and i+1<len(r['feats']): f['html'][-1]=f['html'][-1][:-4]+' <strong>'+r['feats'][i+1]['name']+'</strong>.</p>'
                q=re.search(r'for <strong>([\w ]+)</strong></p>$',f['html'][-1]) if f['html'] else None
                if q and i+1<len(r['feats']): g=r['feats'][i+1]; g['name']=q[1]+' '+g['name']; f['html'][-1]=re.sub(r'<strong>[\w ]+</strong></p>$',f"<strong>{g['name']}</strong>.</p>",f['html'][-1])
            m=re.match(r'(.+?): ?(Melee|Very Close|Close|Far|Very Far)\s*(\S+) (phy|frc)$',r['attack'] or '')
            if m: r['attack']=[m[1],m[2],m[3],m[4]]
            elif k!='environments': print('ataque?',r['name'],r['attack'])
            r['exp']=[[a.strip(),int(b)] for a,b in re.findall(r'([^,+]+?) \+(\d)',r['exp'])]
            if k=='environments':
                r['pot']=re.sub(r'\s+',' ',r['pot']).strip()
                for f in r['feats']:
                    last=f['html'][-1]; q=re.search(r'\s*<em>([^<]*\?)</em></p>$',last) or re.match(r'^<p><em>([^<]*)</em></p>$',last)
                    f['q']=q[1] if q else ''
                    if q:
                        f['html'][-1]=last[:q.start()]+('</p>' if q.start() else ''); f['html']=[h for h in f['html'] if h and h!='</p>']
    for r in O['environments']:
        if r['name']=='Duel': r['pot']='Any duelist (Sith Acolyte, Sith Lord, Jedi Knight, MagnaGuard, Bounty Hunter, Elite Bounty Hunter)'
    json.dump(O,open('data/adv.json','w'),ensure_ascii=False,indent=1)
    for k,v in O.items():
        print(k,len(v),collections.Counter(r['role'] for r in v),collections.Counter(r['section'] for r in v),collections.Counter(r['extra'] for r in v))
        for r in v:
            need=('DIFFICULTY',) if k=='environments' else ('DIFFICULTY','THRESHOLDS','HP','STRESS','ATK')
            if any(n not in r['stats'] for n in need) or not r['feats'] or not r['mot'] or not r['role'] or (k!='environments' and not r['attack']): print('  FALTA',r['name'],r['page'],r['stats'],r['role'],r['attack'],len(r['feats']))
