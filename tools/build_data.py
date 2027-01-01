#!/usr/bin/env python3
"""Gera src/packs/**.json (um conjunto por idioma) a partir de data/*.json.
uso: build_data.py [pasta do sistema daggerheart]"""
import json,re,os,sys,glob,hashlib,string,shutil,html,copy,collections
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(ROOT)
MOD='kyberheart-daggerheart'; SYS=sys.argv[1] if len(sys.argv)>1 else '/home/claude/dh'
S=json.load(open('data/srd.json')); G=json.load(open('data/gear.json')); NAT=json.load(open('data/native.json'))
PT=json.load(open('data/pt.json')) if os.path.exists('data/pt.json') else {}
AL=string.ascii_letters+string.digits
def rid(k): return ''.join(AL[b%62] for b in hashlib.sha256(f'{MOD}:{k}'.encode()).digest()[:16])
def slug(s): return re.sub(r'[^a-z0-9]+','-',s.lower().replace('’','').replace("'",'')).strip('-')
strip=lambda h:html.unescape(re.sub(r'<[^>]+>','',h))
LANG='en'; MISS=collections.Counter()
def tr(s):
    if LANG=='en' or not s: return s
    if s in PT: return PT[s]
    MISS[s]+=1; return s
def trh(ps): return ''.join(tr(p) for p in ps)
def art(kind,name,fb):
    p=f'assets/art/{kind}/{slug(name)}.webp'
    return f'modules/{MOD}/'+(p if os.path.exists(p) else f'assets/art/placeholder/{fb}.webp')
ATTR={'source':'Kyberheart','page':None,'campaignFrame':'','artist':'','srd':False}
def attr(p=None): return {**ATTR,'page':p}
# ---------- acoes
def cost(k,v=1,sc=False,item=None): return {'scalable':sc,'key':k,'value':v,'step':1 if sc else None,'itemId':item,'consumeOnSuccess':False}
def dv(dice='d6',mult='prof',flat=1,bonus=None,formula=None): return {'custom':{'enabled':formula is not None,'formula':formula or ''},'multiplier':mult,'flatMultiplier':flat,'dice':dice,'bonus':bonus}
def part(v,to='hitPoints',types=None):
    d={'value':v,'applyTo':to,'base':False,'resultBased':False,'valueAlt':None,'fullRestore':False,'itemId':None}
    if types is not None: d.update({'type':types,'includeBase':False,'direct':False})
    return d
def roll(t=None,trait=None,diff=None): return {'type':t,'trait':trait,'difficulty':diff,'bonus':None,'advState':'neutral','diceRolling':{'multiplier':'prof','flatMultiplier':1,'dice':'d6','compare':None,'treshold':None},'useDefault':False}
def plural(s): return re.sub(r'\b([2-9]|\d\d) Medo\b',r'\1 de Medo',re.sub(r'\b([2-9]|\d\d) (Esperança|Estresse)\b',r'\1 \2s',s)) if LANG=='pt' else s
def action(key,name,typ,img,**k):
    name=plural(name)
    a={'type':typ,'_id':k.get('id') or rid('action:'+key),'systemPath':'actions','description':'','chatDisplay':True,'actionType':k.get('kind','action'),'cost':k.get('cost') or [],
       'uses':{'value':None,'max':str(k['uses'][0]) if k.get('uses') else '','recovery':k['uses'][1] if k.get('uses') else None,'consumeOnSuccess':False},
       'name':name,'img':img,'range':k.get('range',''),'target':k.get('target') or {'type':'any','amount':None},'effects':k.get('effects') or [],'baseAction':False,'originItem':{'type':'itemCollection'},'triggers':[],'areas':[]}
    if typ in('attack','healing','damage'): a['damage']={'main':k.get('main'),'resources':k.get('res') or {}}
    if typ in('attack','healing','effect'): a['roll']=k.get('roll') or roll()
    if typ in('attack','effect') and (k.get('save') or typ=='attack'): a['save']=k.get('save') or {'trait':None,'difficulty':None,'damageMod':'none'}
    if typ=='effect': a.pop('roll'); 
    return a
def effect(key,name,img,changes=None,statuses=None,dur='',transfer=False,desc='',parent=None):
    name=plural(name)
    return {'name':name,'img':img,'_id':rid('effect:'+key),'type':'base','system':{'changes':changes or [],'duration':{'description':'','type':dur},'rangeDependence':None,'stacking':None,'targetDispositions':[],'conditionals':[]},
      'disabled':False,'duration':{'value':None,'units':'seconds','expiry':None,'expired':False},'description':desc,'tint':'#ffffff','transfer':transfer,'statuses':statuses or [],'sort':0,'flags':{},'_stats':{'compendiumSource':None},'start':None,'showIcon':1,'folder':None}
ch=lambda k,v,t='add':{'key':k,'type':t,'value':v,'priority':None,'phase':'initial'}
NUM={'a':1,'an':1,'one':1,'two':2,'three':3,'four':4,'five':5,'once':1,'twice':2}
num=lambda s:NUM.get(s.lower()) or (int(s) if s.isdigit() else None)
RNG={'melee':'melee','very close':'veryClose','close':'close','far':'far','very far':'veryFar'}
UI={'en':{'use':'Use','spend':'Spend {n} Hope','mark':'Mark {n} Stress','roll':'Focus Roll','troll':'{t} Roll','attack':'Attack','heal':'Recover','apply':'Apply'},
    'pt':{'use':'Usar','spend':'Gastar {n} Esperança','mark':'Marcar {n} Estresse','roll':'Teste de Foco','troll':'Teste de {t}','attack':'Atacar','heal':'Recuperar','apply':'Aplicar'}}
TPT={'agility':'Agilidade','strength':'Força','finesse':'Finesse','instinct':'Instinto','presence':'Presença','knowledge':'Conhecimento'}
def label(a_cost,rl,dmgd,heal):
    U=UI[LANG]
    for c in a_cost:
        if c['key'] in('hope','stress'): return U['spend' if c['key']=='hope' else 'mark'].format(n='X' if c['scalable'] else c['value'])
    if rl: return U['roll'] if rl['type']=='spellcast' else U['troll'].format(t=TPT[rl['trait']] if LANG=='pt' else rl['trait'].capitalize())
    return U['attack'] if dmgd else U['heal'] if heal else U['use']
COST=re.compile(r'<strong>([^<]*?(?:spend|mark)s? (a|an|any number of|\d+(?: or more)?|one|two) (Hope|Stress)[^<]*?)</strong>',re.I)
def segments(name,ps):
    segs=[];L=re.compile(r'^(?:<ul><li>|<p>)<strong>(?:<em>)?([^<:]{3,40}):(?:</em>)?</strong>')
    items=[]
    for p in ps:
        if p.startswith('<ul>'): items+=['<li>'+x for x in re.findall(r'<li>(.*?)</li>',p)]
        else: items.append(p)
    for p in items:
        m=re.match(r'^(?:<li>|<p>)<strong>(?:<em>)?([^<:]{3,40}):(?:</em>)?</strong>',p)
        if m: segs.append([m[1],p])
        elif segs and segs[-1][0] is None and not re.match(r'^<p>Additionally',p): segs[-1][1]+=' '+p
        elif segs and segs[-1][0]: segs[-1][1]+=' '+p
        else: segs.append([None,p])
    return segs
def auto(key,name,ps,img):
    """acoes e efeitos deduzidos do texto da regra"""
    A={};E=[];n=0
    for sname,h in segments(name,ps):
        t=strip(h); low=t.lower()
        costs=[(m.start(),m[3].lower(),m[2].lower()) for m in COST.finditer(h)]
        r=re.search(r'<strong>Focus Rolls?(?: ?\((\d+)\))?</strong>',h); tr_=None; rp=None
        if r and not re.search(r'advantage on (?:an? )?<strong>Focus Roll',h): rp=(r.start(),roll('spellcast',None,int(r[1]) if r[1] else None))
        else:
            m=re.search(r'\b[Mm]ake an? (?:<strong>)?(Agility|Strength|Finesse|Instinct|Presence|Knowledge) (?:Roll|attack)(?: ?\((\d+)\))?',h)
            if m: rp=(m.start(),roll('trait',m[1].lower(),int(m[2]) if m[2] else None))
            else:
                m=re.search(r'\b[Mm]ake an? (Strength) or Presence Roll',h)
                if m: rp=(m.start(),roll('trait','strength'))
        sv=re.search(r'(Agility|Strength|Finesse|Instinct|Presence|Knowledge) (?:<strong>)?Reaction Roll ?(?:\((\d+)\))?',h)
        save=None
        if sv and not re.search(r'(?:you|ally) (?:can )?make',low[max(0,sv.start()-40):sv.start()]): save={'trait':sv[1].lower(),'difficulty':int(sv[2]) if sv[2] else None,'damageMod':'half' if 'half damage' in low or 'half the damage' in low else 'none'}
        u=re.search(r'\b(once|twice|three times|(?:two|three|four) times) per (short rest|long rest|rest|session|scene)',low)
        uses=None
        if u: uses=(num(u[1].split()[0]),{'short rest':'shortRest','long rest':'longRest','rest':'shortRest','session':'session','scene':'scene'}[u[2]])
        d=re.search(r'(\d*)(d\d+)(?:\+(\d+))? (?:of )?(physical|Force) damage(.{0,60})',t)
        extra=re.search(r'extra (\d*)(d\d+) (?:physical |Force )?damage',t)
        main=None
        if d and not (extra and extra.start()<d.start()<=extra.end()):
            ty=['magical' if d[4]=='Force' else 'physical']
            if re.search(r'for each (?:Stress|Hope)',d[5]): main=part(dv(formula=f'(@scale){d[2]}'+(f'+({d[3]}*@scale)' if d[3] else '')),types=ty)
            elif 'using your Proficiency' in d[5]: main=part(dv(d[2],'prof',1,int(d[3]) if d[3] else None),types=ty)
            else: main=part(dv(d[2],'flat',int(d[1] or 1),int(d[3]) if d[3] else None),types=ty)
        res={}
        if not re.search(r'target[^.]*clear|adversary[^.]*clears',low):
            for m in re.finditer(r'\b(?:clears?|to clear) (an?|an additional|\d+|\d*d\d+|one|two) (?:additional )?(hit points?|stress|armor slots?)',low):
                v=m[1].replace('an additional','1'); k={'h':'hitPoints','s':'stress','a':'armor'}[m[2][0]]
                f=v if 'd' in v else str(num(v) or 1); res.setdefault(k,part(dv(mult='flat',formula=f),k))
            m=re.search(r'\b(?:gains? (an?|\d+) hope)',low)
            if m: res.setdefault('hope',part(dv(mult='flat',formula=str(num(m[1]))),'hope'))
        ef=[];selfy=False
        for st,pat in [('vulnerable',r'vulnerable'),('restrained',r'restrained'),('hidden',r'hidden')]:
            m=re.search(r'(?:they’re|it’s|become|becomes|making (?:them|it)|make (?:them|it)|are|is|and|be) (?:both |temporarily |also )*(?:\w+ and )?'+pat,low)
            if m and not re.search(r'(?:can’t|cannot|when|if|while|who is|who’s|against|already|would) [^.]{0,60}$',low[:m.start()+3].split('.')[-1]): ef.append(st); selfy|=(st=='hidden')
        ename=sname or name
        for st in ef:
            e=effect(f'{key}:{n}:{st}',tr(ename),img,statuses=[st],dur='temporary'); E.append(e)
        for m in re.finditer(r'gains? an? \+(\d) bonus to (?:your|their|its) (evasion|armor score|proficiency|damage thresholds|severe (?:damage )?threshold|attack rolls|damage rolls)([^.]*)',low):
            if not(costs or uses) or 'against' in m[3] or 'next' in m[3] or 'that attack' in m[3]: continue
            v=int(m[1]);k=m[2]
            c=[ch('system.evasion',v)] if k=='evasion' else [{'type':'armor','phase':'initial','priority':20,'value':{'max':str(v),'current':0,'damageThresholds':None,'interaction':'none'}}] if k=='armor score' else [ch('system.proficiency',v)] if k=='proficiency' else [ch('system.damageThresholds.major',v),ch('system.damageThresholds.severe',v)] if k=='damage thresholds' else [ch('system.damageThresholds.severe',v)] if k.startswith('severe') else [ch('system.bonuses.roll.bonus',v)] if k=='attack rolls' else [ch('system.bonuses.damage.bonus',v)]
            du='longRest' if 'long rest' in m[3] else 'shortRest' if 'rest' in m[3] else 'scene' if 'scene' in m[3] else 'temporary'
            E.append(effect(f'{key}:{n}:b{k}',tr(ename),img,c,dur=du)); ef.append(k); selfy|='your' in m[0]
        rg=re.search(r'within (very close|very far|close|far|melee) range',low); rng=RNG[rg[1]] if rg else ''
        reac=bool(re.search(r'^(?:\W*(?:once|twice) per [\w ]+, )?(?:when|after) ',re.sub(r'^[^:]{3,40}: ','',low)))
        mine=[e for e in E if e['_id'] in {rid(f'effect:{key}:{n}:{s}') for s in ef}|{rid(f'effect:{key}:{n}:b{s}') for s in ef}]
        efs=[{'_id':e['_id'],'onSave':False} for e in mine]
        alt=re.search(r'clear (an?|\d+) (hit points?|stress|armor slots?) or (an?|\d+) (?:additional )?(hit points?|stress|armor slots?)',low); alt2=None
        if alt and not rp and not main:
            K=lambda q:{'h':'hitPoints','s':'stress','a':'armor'}[q[0]]; res={K(alt[2]):part(dv(mult='flat',formula=str(num(alt[1]))),K(alt[2]))}; alt2={K(alt[4]):part(dv(mult='flat',formula=str(num(alt[3]))),K(alt[4]))}
        attached=[];later=[]
        for pos,k,v in costs:
            sc=v.startswith('any') or 'or more' in v
            c=cost(k,1 if v.startswith('any') else num(v.split()[0]) or 1,sc)
            if rp is None:
                (attached if not attached or sc else later).append((c,pos))
            else: (attached if pos<rp[0] or (sc and main) else later).append((c,pos))
        tgt={'type':'self','amount':None} if (selfy or (res and not main and not re.search(r'\bally|allies|target|creature|them\b',low))) else {'type':'any','amount':1 if re.search(r'\ba target|a creature|an ally',low) else None}
        if attached or later or rp or save or main or res or ef or uses:
            C=[c for c,_ in attached]; 
            typ='attack' if (main or rp or save) else 'healing' if res and not ef else 'effect'
            if rp is None and main and not save and not C and extra: main=None
            nm=tr(sname) if sname else label(C,rp and rp[1],main,res)
            kw=dict(cost=C,uses=uses,range=rng,target=tgt,effects=efs,kind='reaction' if reac else 'action',save=save)
            if typ=='attack': kw.update(roll=rp and rp[1],main=main,res={} if rp else res)
            elif typ=='healing': kw.update(res=res)
            a=action(f'{key}:{n}',nm,typ,img,**kw); A[a['_id']]=a
            if alt2:
                HN={'hitPoints':{'en':'HP','pt':'PV'},'stress':{'en':'Stress','pt':'Estresse'},'armor':{'en':'Armor','pt':'Armadura'}}; a['name']+=f" ({HN[next(iter(res))][LANG]})"
                b=action(f'{key}:{n}:alt',nm+f" ({HN[next(iter(alt2))][LANG]})",'healing',img,**{**kw,'res':alt2}); A[b['_id']]=b
            for i,(c,pos) in enumerate(later):
                b=action(f'{key}:{n}:l{i}',label([c],None,None,None),'effect',img,cost=[c],range=rng,target=tgt,effects=efs if (rp and len(later)==1 and ef) else []); A[b['_id']]=b
                if rp and len(later)==1 and ef: a['effects']=[]
        n+=1
    return A,E
# ---------- automacao herdada do sistema
NO={'feat:Soldier:Second Wind','feat:Trandoshan:Rending Claws'}
def native(key):
    n=NAT.get(key)
    if not n or key in NO or not n['nums']: return None
    if n['score']<(74 if key.startswith('card') else 79) and key!='feat:Kel Dor:Thick Skin': return None
    return json.load(open(f"{SYS}/{n['path']}"))
def inherit(key,name,ps,img,d):
    sysd=d['system']; raw=json.dumps({'a':sysd.get('actions') or {},'e':d.get('effects') or [],'r':sysd.get('resource')},ensure_ascii=False)
    ids=set(sysd.get('actions') or {})|{e['_id'] for e in d.get('effects') or []}
    for i in ids: raw=raw.replace(i,rid(f'n:{key}:{i}'))
    raw=raw.replace(d['_id'],rid(key)); x=json.loads(raw); segs=[s for s,_ in segments(name,ps) if s]; old=d['name']
    nm=[]
    for a in x['a'].values():
        b=re.sub(r' \(.*','',a['name'])
        if b not in nm: nm.append(b)
    for a in x['a'].values():
        b=re.sub(r' \(.*','',a['name'])
        if segs and len(segs)==len(nm): a['name']=tr(segs[nm.index(b)])+(' (2)' if '(' in a['name'] else '')
        else:
            g=[c for c in a.get('cost',[]) if c['key'] in('hope','stress')]
            a['name']=label(a.get('cost') or [],a.get('roll') if (a.get('roll') or {}).get('type')=='spellcast' else None,(a.get('damage') or {}).get('main'),(a.get('damage') or {}).get('resources'))
        a['description']='';a['img']=img
    ty=[('magical' if q=='Force' else 'physical') for q in re.findall(r'd\d+(?:\+\d+)? (?:of )?(physical|Force) damage',strip(' '.join(ps)))]
    used={f['_id'] for a in x['a'].values() for f in a.get('effects',[])}; i=0
    for a in x['a'].values():
        m=(a.get('damage') or {}).get('main')
        if m and ty: m['type']=[ty[min(i,len(ty)-1)]]; i+=1
    for e in x['e']:
        if e['_id'] in used: e['transfer']=False
        e.pop('_key',None); hit=[a['name'] for a in x['a'].values() if any(f['_id']==e['_id'] for f in a.get('effects',[]))]
        e['name']=(re.sub(r' \(2\)$','',hit[0]) if hit and segs else tr(name)); e['description']='';e['img']=img
    return x['a'],x['e'],x['r']
# ---------- efeitos passivos escritos a mao
STAT=lambda k,v=1,t='add':[ch(k,v,t)]
PASS={'Small Target':STAT('system.evasion'),'High Stamina':STAT('system.resources.stress.max'),'Mighty Frame':STAT('system.resources.hitPoints.max'),
 'Hard Target':STAT('system.evasion','ceil(@system.traits.agility.value / 2)'),'Durasteel Wall':STAT('system.damageThresholds.severe',2)}
def over(key,img):
    U_=UI[LANG]; P=lambda e,p:p if LANG=='pt' else e
    self_={'type':'self','amount':None}
    def H(n,k,f='1',**kw): return action(f'{key}:o{n}',kw.pop('name'),'healing',img,target=self_,res={k:part(dv(mult='flat',formula=f),k)},**kw)
    CX={'Graze':('Target Marks a Stress','Alvo Marca um Estresse'),'Flight Plan':('Place or Spend Token','Colocar ou Gastar Marcador'),'Study the Target':('Place or Spend Tokens','Colocar ou Gastar Marcadores'),'Fire Team':('Tag Team: d20 Hope Die (on/off)','Rolagem em Dupla: Dado de Esperança d20 (liga/desliga)'),'Bugged':('Listen Through the Bug','Ouvir pela Escuta'),'Battle-Tested Armor':('Roll to Save the Slot','Rolar para Poupar o Espaço'),'Ace of Aces':('Raise Experiences','Aumentar Experiências')}
    if key[:2]=='c:' or key.startswith('card'):
        n=key.split(':')[-1]
        if n in CX: return [action(f'{key}:o0',P(*CX[n]),'effect',img,target=self_ if n in('Flight Plan','Study the Target','Fire Team','Battle-Tested Armor','Ace of Aces') else None)]
    if key=='feat:Droid:Self-Repair Protocols': return [H(0,'hitPoints',name=P('Clear 1 HP','Limpar 1 PV'),uses=(1,'shortRest')),H(1,'armor',name=P('Clear 1 Armor Slot','Limpar 1 Espaço de Armadura'),uses=(1,'shortRest')),action(f'{key}:o2',P('Hit by Ion','Atingido por Íon'),'effect',img,cost=[cost('stress')],target=self_,kind='reaction')]
    if key=='feat:Trandoshan:Regeneration': return [H(0,'hitPoints',name=P('Regenerate','Regenerar'),uses=(1,'shortRest'))]
    if key=='feat:Ithorian:Two Stomachs': return [H(0,'stress',name=P('Clear Stress','Limpar Estresse'),uses=(1,'shortRest'))]
    if key=='feat:Ithorian:Four Throats': return [action(f'{key}:o{i}',P('Bellow (Strength)','Bramido (Força)') if t=='strength' else P('Bellow (Presence)','Bramido (Presença)'),'attack',img,cost=[cost('stress')],range='veryClose',roll=roll('trait',t)) for i,t in enumerate(('strength','presence'))]
    if key=='feat:Assassin:Kill Shot': return [action(f'{key}:o0',P('Extra Damage','Dano Extra'),'damage',img,main=part(dv(formula='@tierd8'.replace('@tier','(@tier)')),types=['physical']),kind='reaction')]
    if key=='feat:Duelist:Ferocity': return [action(f'{key}:o0',P('Mark 1 Stress','Marcar 1 Estresse'),'damage',img,cost=[cost('stress')],main=part(dv(formula='(@tier)d4'),types=['physical']),kind='reaction')] if 0 else None
    if key=='feat:Technician:Spare Parts': return [action(f'{key}:o{i}',tr(n),'effect',img,cost=[cost('resource',1,item=rid(key))]) for i,n in enumerate(('Improvise','Boost','Work Around'))]
REPORT=collections.Counter(); NOAUTO=[]
def autom(key,name,ps,img):
    d=native(key); res=None
    if d is not None and ((d['system'].get('actions') or d.get('effects') or d['system'].get('resource'))):
        A,E,res=inherit(key,name,ps,img,d); REPORT['herdada']+=1
    else:
        A,E=auto(key,name,ps,img); REPORT['deduzida' if A else 'sem acao']+=1
        t=strip(' '.join(ps)).lower(); m=re.search(r'place (?:a number of tokens|(\d+) tokens)[^.]*?equal to your (\w+)',t) or (re.search(r'place (\d+) tokens',t))
        if m and key.startswith('card'):
            st=m[2] if m.lastindex and m.lastindex>1 else None
            mx='@cast' if st=='focus' else f'@system.traits.{st}.value' if st in TPT else (m[1] or '')
            res={'type':'simple','value':0,'max':mx,'icon':'fa-solid fa-circle-dot','recovery':'longRest' if 'long rest' in t else None,'progression':'decreasing','diceStates':{},'dieFaces':'d4'}
        if not A and name not in PASS: NOAUTO.append(key)
    o=over(key,img)
    if o: A={a['_id']:a for a in o}; E=[]
    if name in PASS and not any(e['transfer'] for e in E): E.append(effect(key+':passive',tr(name),img,PASS[name],transfer=True))
    return A,E,res
# ---------- documentos
PK={}
RNM={'Comforting Presence':[('Clear 1 HP (target)','Limpar 1 PV (alvo)'),('Clear 2 HP (you)','Limpar 2 PV (você)')],'Exfil Beacon':[('Plant Beacon','Plantar Sinalizador'),('Return to Beacon','Voltar ao Sinalizador')],
 'Grapple and Bind':[('Hold','Imobilizar'),('Extra Damage','Dano Extra')],'Ordnance Kit':[('Tow Cable','Cabo de Reboque'),('Concussion Missile','Míssil de Concussão'),('Explosion','Explosão')],
 'Probe Droid':[('Deploy','Enviar'),('Self-Destruct','Autodestruir')],'Snare Line':[('Pull','Puxar'),('Constrict','Apertar'),('Lash','Chicotear')],'Team Disguise':[('Disguise','Disfarçar'),('Countdown','Contagem')]}
def distinct(key,doc):
    """botoes de um mesmo item nunca repetem o nome"""
    A=list(((doc.get('system') or {}).get('actions') or {}).values()); q=0 if LANG=='en' else 1
    if len({a['name'] for a in A})==len(A): return
    if key in RNM and len(RNM[key])==len(A):
        for a,n in zip(A,RNM[key]): a['name']=n[q]
        return
    R={'hitPoints':('HP','PV'),'stress':('Stress','Estresse'),'hope':('Hope','Esperança'),'armor':('Armor Slot','Espaço de Armadura')}
    C=collections.Counter(a['name'] for a in A)
    for a in A:
        if C[a['name']]<2: continue
        ex=[]
        for c in a['cost']:
            if c['key']=='resource' and a['type']!='healing': ex.append(f"{c['value']} "+(('token','marcador') if c['value']==1 else ('tokens','marcadores'))[q])
        for k,v in ((a.get('damage') or {}).get('resources') or {}).items():
            f=v['value']['custom']['formula'] if v['value']['custom']['enabled'] else str(v['value'].get('bonus') or 1)
            f=f.replace('@scale*','×') if '@' in f else f
            ex.append((('target marks ','alvo marca ')[q] if a['type']=='damage' else '')+(f'{f} ' if f.isdigit() else '')+R.get(k,(k,k))[q])
        if ex: a['name']+=': '+', '.join(ex)
    if len({a['name'] for a in A})!=len(A): print('NOMES REPETIDOS',LANG,doc['name'],[a['name'] for a in A])
def put(pack,doc,key=None):
    distinct(key or doc['name'],doc)
    for a in ((doc.get('system') or {}).get('actions') or {}).values():  # areas e contagens herdadas levam o nome do item
        for x in list(a.get('areas') or [])+list(a.get('countdown') or []):
            if isinstance(x,dict) and 'name' in x: x['name']=doc['name']
    doc.setdefault('effects',[]); doc.setdefault('flags',{}); doc['_key']=f"!items!{doc['_id']}"
    for e in doc['effects']: e['_key']=f"!items.effects!{doc['_id']}.{e['_id']}"
    PK.setdefault(pack,[]).append(doc); return doc
def folder(pack,key,name,parent=None,color=None,sort=0):
    f={'name':name,'type':'Item','_id':rid(f'folder:{pack}:{key}'),'folder':parent,'sorting':'m','color':color,'sort':sort,'description':'','flags':{}}; f['_key']=f"!folders!{f['_id']}"
    L=PK.setdefault(pack,[])
    if not any(x['_id']==f['_id'] for x in L): L.append(f)
    return f['_id']
U=lambda pack,i:f'Compendium.{MOD}.{pack}-{LANG}.Item.{i}'
def feature(pack,key,name,ps,img,fold=None,page=None,sort=0):
    A,E,res=autom(key,name,ps,img)
    if key=='feat:Pilot:Full Throttle': res={'type':'diceValue','value':0,'max':'1','icon':'fa-solid fa-gauge-high','recovery':'scene','progression':'increasing','diceStates':{},'dieFaces':'d6'}
    if key=='feat:Technician:Spare Parts': res={'type':'simple','value':0,'max':'6','icon':'fa-solid fa-gears','recovery':None,'progression':'decreasing','diceStates':{},'dieFaces':'d4'}
    form='passive' if not A else 'reaction' if all(a['actionType']=='reaction' for a in A.values()) else 'action'
    d=put(pack,{'_id':rid(key),'name':tr(name),'type':'feature','img':img,'folder':fold,'sort':sort,'system':{'attribution':attr(page),'description':trh(ps),'gmNotes':'','resource':res,'actions':A,'featureForm':form,'granter':None,'actorResources':[]},'effects':E})
    if dark(ps): d['flags']={MOD:{'darkness':True}}
    return d
dark=lambda ps:bool(re.search(r'(?:gives you|gain|gives? them) an? Darkness token',strip(' '.join(ps))))
DC={'blade':'#a12a2a','command':'#5e6748','force':'#2a5cc8','gunplay':'#b9531a','hunt':'#2a8440','influence':'#6f3fb0','navigation':'#946400','shadow':'#3d4152','shield':'#12707f','tech':'#7a4b26'}
DPT={'blade':'Lâmina','command':'Comando','force':'Força','gunplay':'Tiroteio','hunt':'Caça','influence':'Influência','navigation':'Navegação','shadow':'Sombra','shield':'Escudo','tech':'Tecnologia'}
def cards():
    for i,c in enumerate(sorted(S['cards'],key=lambda c:(c['domain'],c['level'],c['name']))):
        d=c['domain']; f=folder('cards',d,DPT[d] if LANG=='pt' else d.capitalize(),color=DC[d]); k='card:'+c['name']; img=art('cards',c['name'],d)
        A,E,res=autom(k,c['name'],c['html'],img)
        put('cards',{'_id':rid(k),'name':tr(c['name']),'type':'domainCard','img':img,'folder':f,'sort':i*1000,'system':{'description':f"<p><em>{html.escape(tr(c['flavor']),quote=False)}</em></p>"+trh(c['html']),'domain':'kh-'+d,'recallCost':c['recall'],'level':c['level'],'type':{'ability':'ability','technique':'spell','kit':'grimoire'}[c['type']],'actions':A,'attribution':attr(c['page']),'gmNotes':'','resource':res,'inVault':False,'vaultActive':False,'loadoutIgnore':False,'domainTouched':None},'effects':E,'flags':{MOD:{'card':slug(c['name']),**({'darkness':True} if dark(c['html']) else {})}}},key=c['name'])
def heritage():
    for kind,typ,L in (('ancestries','ancestry',S['ancestries']),('communities','community',S['communities'])):
        fa=folder('heritage',kind,{'en':kind.capitalize(),'pt':'Ancestralidades' if kind=='ancestries' else 'Comunidades'}[LANG]); ff=folder('heritage',kind+'-f',{'en':'Features','pt':'Características'}[LANG],fa)
        for i,a in enumerate(L):
            img=art(kind,a['name'],kind); fs=[]
            for j,f in enumerate(a['features']):
                d=feature('heritage',f"feat:{a['name']}:{f['name']}",f['name'],f['html'],img,ff,a['page'],i*10+j); fs.append({'type':('primary','secondary')[j],'item':U('heritage',d['_id'])})
            s={'attribution':attr(a['page']),'description':trh(a['desc']),'gmNotes':'','features':fs if typ=='ancestry' else [x['item'] for x in fs]}
            if typ=='ancestry': s['loreReference']=None
            put('heritage',{'_id':rid(typ+':'+a['name']),'name':tr(a['name']),'type':typ,'img':img,'folder':fa,'sort':i*1000,'system':s,'flags':{MOD:{typ:slug(a['name'])}}})
WID={};AID={};IID={}
def classes():
    TN=dict(zip(('agility','strength','finesse','instinct','presence','knowledge'),('Agility','Strength','Finesse','Instinct','Presence','Knowledge') if LANG=='en' else ('Agilidade','Força','Finesse','Instinto','Presença','Conhecimento')))
    for i,c in enumerate(S['classes']):
        n=c['name']; fo=folder('classes',n,tr(n),color=DC[c['domains'][0]],sort=i); img=art('classes',n,c['domains'][0]); F=[]
        for t,f in [('hope',c['hope'])]+[('class',f) for f in c['features']]:
            d=feature('classes',f"feat:{n}:{f['name']}",f['name'],f['html'],img,fo,c['page'],10+len(F)); F.append({'type':t,'item':U('classes',d['_id'])})
        g=c['guide']['Suggested Gear']; g=re.sub(r'\(.*?\)','',g).split(',')[0]; p=s=ar=None
        for x in re.split(r'; | or ',g):
            x=x.strip()
            if x in WID: 
                if WID[x][1]: s=U('gear',WID[x][0])
                else: p=p or U('gear',WID[x][0])
            elif x in AID: ar=ar or U('gear',AID[x])
            else: print('! equipamento sugerido',n,x)
        ci=re.split(r', or (?=an? |the )',c['guide']['Class Items']); CI=[]
        for x in ci:
            x=x.strip(); d=put('gear',{'_id':rid(f'ci:{n}:{x}'),'name':tr(x[0].upper()+x[1:]),'type':'loot','img':art('items',x[0].upper()+x[1:],'loot'),'folder':folder('gear','classitems',{'en':'Class Items','pt':'Itens de Classe'}[LANG],sort=90),'system':{'description':'','quantity':1,'actions':{},'attribution':attr(c['page']),'gmNotes':''}}); CI.append(U('gear',d['_id']))
        cid=rid('class:'+n); VT={}; VN=''
        m=re.search(r'\((\w+) subclass: (.*?)\)',c['guide'].get('Suggested Traits',''))
        if m:
            t={a.lower():int(b.replace('−','-')) for a,b in re.findall(r'(\w+) ([+−-]\d)',m[2])}; g={'traits':{**c['traits'],**t}}
            assert sorted(g['traits'].values())==[-1,0,0,1,1,2],(n,g)
            z=re.search(r'\('+m[1]+r' subclass: (.*?)\)',c['guide']['Suggested Gear'])
            for x in (z[1].split('; ') if z else []): g['weapon' if x in WID else 'armor']=U('gear',WID[x][0] if x in WID else AID[x])
            VT[m[1]]=g; sub='Pesado' if LANG=='pt' and m[1]=='Heavy' else tr(m[1])
            VN='<p><strong>'+({'en':'Suggested traits for the {} subclass:','pt':'Traits sugeridas para a subclasse {}:'}[LANG].format(sub))+'</strong> '+', '.join(f"{TN[k]} {v:+d}".replace('-','−') for k,v in g['traits'].items())+'.</p>'
        ex=''.join(f"<p><strong>{tr(k)}:</strong> {tr(c['guide'][k])}</p>" for k in('Clothes','Personality','Experiences'))
        put('classes',{'_id':cid,'name':tr(n),'type':'class','img':img,'folder':fo,'sort':0,'system':{'attribution':attr(c['page']),'description':f"<p><em>{tr(c['tagline'])}</em></p>"+trh(c['desc'])+ex+VN,'gmNotes':'','domains':['kh-'+d for d in c['domains']],'classItems':CI,'hitPoints':c['hp'],'evasion':c['evasion'],'features':F,
          'inventory':{'take':[U('gear',IID[x]) for x in('Glow Rod','Syntherope (50 feet)','Basic Supplies')],'choiceA':[U('gear',IID['Bacta Patch']),U('gear',IID['Stamina Stim'])],'choiceB':CI},
          'characterGuide':{'suggestedTraits':c['traits'],'suggestedPrimaryWeapon':p,'suggestedSecondaryWeapon':s,'suggestedArmor':ar},'backgroundQuestions':[tr(x) for x in c['background']],'connections':[tr(x) for x in c['connections']],'isMulticlass':False},'flags':{MOD:{'class':slug(n)}}})
        for q,sb in enumerate(c['subs']):
            SF=[]; simg=art('subclasses',sb['name'],c['domains'][q%2])
            for st in('foundation','specialization','mastery'):
                for f in sb['features'][st]:
                    d=feature('classes',f"feat:{sb['name']}:{f['name']}",f['name'],f['html'],simg,fo,c['page']+1,100+q*20+len(SF)); SF.append({'type':st,'item':U('classes',d['_id'])})
            put('classes',{'_id':rid('sub:'+sb['name']),'name':'Pesado' if LANG=='pt' and sb['name']=='Heavy' else tr(sb['name']),'type':'subclass','img':simg,'folder':fo,'sort':1+q,'system':{'description':trh(sb['desc']),'spellcastingTrait':sb['trait'],'features':SF,'featureState':1,'isMulticlass':False,'attribution':attr(c['page']+1),'linkedClass':U('classes',cid),'gmNotes':''},**({'flags':{MOD:{'guide':VT[sb['name']]}}} if sb['name'] in VT else {})})
# recursos de armas: reaproveita efeitos/acoes nativos
def fem(n):
    w=n.split(' ')[0].split('-')[0]
    return 'as' if w in('Vestes',) else 'os' if w in('Lançadores',) else 'a' if (w.endswith('a') and '-' not in n.split(' ')[0]) or w in('Bo','Foice') else 'o'
def tiername(base,pre): return tr(base)+({'Improved':' Aprimorad','Advanced':' Avançad','Legendary':' Lendári'}[pre]+fem(tr(base)) if pre else '')
LIB={}
for p in sorted(glob.glob(SYS+'/src/packs/items/**/*.json',recursive=True)):
    d=json.load(open(p)); fe=d.get('system',{}).get('itemFeatures') or {}
    for k,v in fe.items():
        E_=[e for e in d['effects'] if e['_id'] in v.get('effectIds',[])]; A_={i:a for i,a in d['system']['actions'].items() if i in v.get('actionIds',[])}
        whole=len(E_)==len(v.get('effectIds',[])) and len(A_)==len(v.get('actionIds',[]))
        if (d['type'],k) not in LIB or (whole and not LIB[(d['type'],k)][3]): LIB[(d['type'],k)]=(v,E_,A_,whole)
WF={'Aimed':'aimed','Barrier':'barrier','Bolstering':'bolstering','Braced':'braced','Brutal':'brutal','Burning':'burning','Charged':'charged','Concussive':'concussive','Cumbersome':'cumbersome','Deflecting':'deflecting','Devastating':'devastating','Disturbing':'disturbing','Double Duty':'doubleDuty','Dueling':'dueling','Heavy':'heavy','Hooked':'hooked','Incendiary':'incendiary','Locked On':'lockedOn','Padded':'padded','Paired':'paired','Piercing':'piercing','Powerful':'powerful','Protective':'protective','Quick':'quick','Reliable':'reliable','Reloading':'reloading','Scary':'scary','Sheltering':'sheltering','Stockpiled':'stockpiled','Versatile':'versatile'}
AF={'Channeling':'channeling','Cumbersome':'cumbersome','Difficult':'difficult','Flexible':'flexible','Gilded':'gilded','Heavy':'heavy','Hopeful':'hopeful','Quick-Striding':'quickStriding','Reinforced':'reinforced','Resilient':'resilient','Shifting':'shifting','Very Heavy':'veryheavy','Warded':'warded'}
CUSTOM={'weapon':{},'armor':{}}
camel=lambda s:'kh'+''.join(w.capitalize() for w in re.split(r'[^A-Za-z]+',s) if w)
def gearfeat(kind,key,full,img):
    base=re.sub(r' \(.*','',full); m=(WF if kind=='weapon' else AF).get(base)
    if m and (kind,m) in LIB:
        v,E,A,ok=copy.deepcopy(LIB[(kind,m)])
        raw=json.dumps([v,E,A])
        for i in [e['_id'] for e in E]+list(A): raw=raw.replace(i,rid(f'{key}:{i}'))
        v,E,A=json.loads(raw)
        for e in E: e.pop('_key',None); e['name']=tr(base); e['description']=''
        for a in A.values(): a['name']=tr(base); a['description']=''
        v.setdefault('config',{}); v['effectIds']=[i for i in v.get('effectIds',[]) if any(e['_id']==i for e in E)]; v['actionIds']=[i for i in v.get('actionIds',[]) if i in A]
        if m=='versatile':
            z=re.search(r'\((\w+), ([\w ]+), (d\d+)\+(\d+) (\w+)\)',full); v['config']={'trait':'instinct' if z[1]=='Attuned' else z[1].lower(),'range':RNG[z[2].lower()],'damage':{'dice':z[3],'bonus':int(z[4]),'type':['magical' if z[5]=='frc' else 'physical']}}
        return m,v,E,A
    k=camel(base); txt=G['features'][kind][base]; CUSTOM[kind][k]=base; E=[];A={}
    if base=='Flexible': E=[effect(key+':flex',tr(base),img,STAT('system.evasion'),transfer=True)]
    elif base in('Stunning',): pass
    c=re.search(r'(?:spend|mark) (a|any number of) (Hope|Stress)',txt)
    if c:
        ef=[]
        if base=='Snaring': e=effect(key+':snare',tr(base),img,statuses=['restrained'],dur='temporary'); E.append(e); ef=[{'_id':e['_id'],'onSave':False}]
        if base=='Parry': e=effect(key+':parry',tr(base),img,STAT('system.evasion',2),dur='temporary'); E.append(e); ef=[{'_id':e['_id'],'onSave':False}]
        if base=='Commanding': e=effect(key+':cmd',tr(base),img,STAT('system.traits.presence.value',2),dur='temporary'); E.append(e); ef=[{'_id':e['_id'],'onSave':False}]
        a=action(key+':'+base,tr(base),'effect',img,cost=[cost(c[2].lower(),1,c[1]!='a')],effects=ef,target={'type':'self' if base in('Commanding','Parry') else 'any','amount':None}); A[a['_id']]=a
    return k,{'value':k,'effectIds':[e['_id'] for e in E],'actionIds':list(A),'config':{}},E,A
def icon(n,kind):
    n=n.lower()
    for k in ('lightsaber','shoto','lightwhip'): 
        if k in n: return 'lightsaber'
    if kind=='armor': return 'armor'
    if re.search(r'blaster|carbine|rifle|launcher|pistol|bow|gun|atlatl|flamethrower|designator',n): return 'blaster'
    return 'melee'
def gear():
    R=folder('gear','weapons',{'en':'Weapons','pt':'Armas'}[LANG],sort=1); AR=folder('gear','armor',{'en':'Armor','pt':'Armaduras'}[LANG],sort=2)
    for i,w in enumerate(G['weapons']):
        k=f"weapon:{w['name']}:{w['tier']}"; fo=folder('gear',f"w{w['tier']}",('Patamar ' if LANG=='pt' else 'Tier ')+str(w['tier']),R,sort=w['tier']); img=art('items',w['base'],icon(w['base'],'w')); IF={};E=[];A={}
        for f in w['features']:
            n,v,e,a=gearfeat('weapon',k+':'+f,f,img); IF[n]=v;E+=e;A.update(a)
        tr_=w['trait']; at=tr_=='attuned'
        if at:
            a=action(k+':attune',{'en':'Attune Crystal','pt':'Sintonizar Cristal'}[LANG],'effect',img,id=rid(k+':attune')); A[a['_id']]=a
        ty=w['type'] or 'phy'
        atk={'name':UI[LANG]['attack'],'img':img,'_id':rid(k+':atk'),'baseAction':True,'systemPath':'attack','type':'attack','range':w['range'],'target':{'type':'any','amount':1},'roll':roll('attack','instinct' if at else tr_),
          'damage':{'main':part(dv(w['dice'],'prof',1,w['bonus'] or None),types=['magical' if ty=='frc' else 'physical']),'resources':{}},'description':'','chatDisplay':False,'actionType':'action','cost':[],'uses':{'value':None,'max':None,'recovery':None,'consumeOnSuccess':False},'effects':[],'save':{'trait':None,'difficulty':None,'damageMod':'none'},'originItem':{'type':'itemCollection'},'triggers':[],'areas':[]}
        nm=w['name']; pre=nm[:-len(w['base'])].strip(); tn=tr(w['base'])
        tn=tiername(w['base'],pre) if LANG=='pt' else nm
        fl={'base':slug(w['base'])}
        if at: fl.update(attuned=True,attuneAction=rid(k+':attune'),lightsaber=True)
        ds=f"<p><em>{w['examples']}</em></p>" if w['examples'] else ''
        for f in w['features']:
            b=re.sub(r' \(.*','',f)
            if camel(b) not in CUSTOM['weapon']: continue
        d=put('gear',{'_id':rid(k),'name':tn,'type':'weapon','img':img,'folder':fo,'sort':i*100,'system':{'description':ds,'actions':A,'tier':w['tier'],'equipped':False,'secondary':w['secondary'],'burden':'twoHanded' if w['hands']==2 else 'oneHanded','attack':atk,'rules':{'attack':{'roll':{'trait':None}}},'attribution':attr(93),'gmNotes':'','resource':{'type':'simple','value':1,'max':'1','icon':'fa-solid fa-gun','recovery':None,'progression':'decreasing','diceStates':{},'dieFaces':'d4'} if 'reloading' in IF else None,'quantity':1,'itemFeatures':IF},'effects':E,'flags':{MOD:fl}})
        if w['tier']==1: WID[w['name']]=(d['_id'],w['secondary'])
    for i,a in enumerate(G['armors']):
        k=f"armor:{a['name']}:{a['tier']}"; fo=folder('gear',f"a{a['tier']}",('Patamar ' if LANG=='pt' else 'Tier ')+str(a['tier']),AR,sort=a['tier']); img=art('items',a['base'],'armor')
        n,v,E,A=gearfeat('armor',k,a['feature'],img); pre=a['name'][:-len(a['base'])].strip(); tn=a['name'] if LANG=='en' else tiername(a['base'],pre)
        d=put('gear',{'_id':rid(k),'name':tn,'type':'armor','img':img,'folder':fo,'sort':i*100,'system':{'armor':{'current':0,'max':a['score']},'description':f"<p><em>{a['examples']}</em></p>" if a['examples'] else '','actions':A,'tier':a['tier'],'equipped':False,'baseThresholds':{'major':a['major'],'severe':a['severe']},'attribution':attr(95),'gmNotes':'','resource':None,'quantity':1,'itemFeatures':{n:v}},'effects':E,'flags':{MOD:{'base':slug(a['base'])}}})
        if a['tier']==1: AID[a['name']]=d['_id']
    L=folder('gear','loot',{'en':'Loot','pt':'Saque'}[LANG],sort=3); CO=folder('gear','cons',{'en':'Consumables','pt':'Consumíveis'}[LANG],sort=4); UT=folder('gear','util',{'en':'Utility Items','pt':'Itens Utilitários'}[LANG],sort=5)
    IMP={'Reflex Implant':'agility','Muscle-Weave Implant':'strength','Stabilizer Implant':'finesse','Sensory Implant':'instinct','Vocal Modulator Implant':'presence','Cyber-Memory Implant':'knowledge'}
    def simple(kind,key,x,fo,sort,typ):
        img=art('items',x['name'],kind); p=['<p>'+html.escape(x['effect'],quote=False)+'</p>'] if x['effect'] else []
        h=[re.sub(r'((?:[Ss]pend|[Mm]ark) (?:a|an|any number of|\d+) (?:Hope|Stress))',r'<strong>\1</strong>',q) for q in p]; h=[re.sub(r'(Focus Roll(?: \(\d+\))?)',r'<strong>\1</strong>',q) for q in h]
        A,E=auto(key,x['name'],h,img) if p else ({},[])
        if x['name'] in IMP: E.append(effect(key+':imp',tr(x['name']),img,STAT(f"system.traits.{IMP[x['name']]}.value"),transfer=True)); A={}
        if x['name']=='Bacta Tank Dose':
            a=action(key+':0',UI[LANG]['heal'],'healing',img,target={'type':'self','amount':None},res={'hitPoints':{**part(dv(mult='flat',formula='0'),'hitPoints'),'fullRestore':True}}); A={a['_id']:a}
        s={'description':trh(p)+(f"<p><em>{tr(x['price'])}</em></p>" if x.get('price') else ''),'quantity':1,'actions':A,'attribution':attr(),'gmNotes':''}
        if typ=='consumable':
            s['consumeOnUse']=True
            for a in A.values(): a['cost'].append(cost('quantity',1,item=rid(key)))
        fl={k:x[k] for k in('roll','rarity','table','price') if x.get(k)}
        d=put('gear',{'_id':rid(key),'name':tr(x['name']),'type':typ,'img':img,'folder':fo,'sort':sort*100,'system':s,'effects':E,'flags':{MOD:fl}}); IID[x['name']]=d['_id']
    for i,x in enumerate(G['loot']): simple('loot','loot:'+x['name'],x,L,i,'loot')
    for i,x in enumerate(G['consumables']): simple('consumable','cons:'+x['name'],x,CO,i,'consumable')
    for i,x in enumerate(G['utility']+[{'name':'Syntherope (50 feet)','effect':''},{'name':'Basic Supplies','effect':''}]): simple('loot','util:'+x['name'],x,UT,i,'loot')
exec(open('tools/build_actors.py').read())
shutil.rmtree('src/packs',ignore_errors=True)
for LANG in ('en','pt'):
    PK={};WID={};AID={};IID={};REPORT.clear();NOAUTO.clear()
    NFE.clear(); gear();cards();heritage();classes();adversaries();environments();crafts();droids()
    for p,docs in PK.items():
        ids=[d['_id'] for d in docs]; assert len(ids)==len(set(ids)),(p,[x for x,c in collections.Counter(ids).items() if c>1])
        o=f'src/packs/{p}-{LANG}'; os.makedirs(o)
        def fixn(o):
            if isinstance(o,dict):
                if isinstance(o.get('name'),str): o['name']=plural(o['name'])
                for v in o.values(): fixn(v)
            elif isinstance(o,list):
                for v in o: fixn(v)
        for d in docs: fixn(d)
        for d in docs: json.dump(d,open(f"{o}/{d.get('type','x')}_{slug(strip(d['name']))[:40]}_{d['_id']}.json",'w'),ensure_ascii=False,indent=1)
    if LANG=='en': print('caracteristicas de adversario',dict(NFE)); print({p:len(d) for p,d in PK.items()},dict(REPORT)); print('sem acao:',[k.split(':',1)[1] for k in NOAUTO if k.startswith('card')])
json.dump({'weapon':{k:{'name':n,'text':G['features']['weapon'][n]} for k,n in CUSTOM['weapon'].items()},'armor':{k:{'name':n,'text':G['features']['armor'][n]} for k,n in CUSTOM['armor'].items()}},open('data/itemFeatures.json','w'),ensure_ascii=False,indent=1)
json.dump(sorted(MISS),open('data/_faltando_pt.json','w'),ensure_ascii=False,indent=0); print('textos sem traducao:',len(MISS),sum(map(len,MISS)))
