# adversarios, ambientes, naves, veiculos, montarias e droides (executado por build_data.py)
AD=json.load(open('data/adv.json')); CR=json.load(open('data/craft.json'))
FCOST=re.compile(r'<strong>\s*(?:can )?(spend|mark)s? (an?|\d+) (Fear|Stress)[^<]*</strong>',re.I)
SYSI='icons/svg/aura.svg'
def putA(pack,doc):
    doc.setdefault('flags',{}); doc['_key']=f"!actors!{doc['_id']}"; doc.setdefault('effects',[])
    for it in doc['items']:
        it['_key']=f"!actors.items!{doc['_id']}.{it['_id']}"
        for e in it['effects']: e['_key']=f"!actors.items.effects!{doc['_id']}.{it['_id']}.{e['_id']}"
    for e in doc['effects']: e['_key']=f"!actors.effects!{doc['_id']}.{e['_id']}"
    PK.setdefault(pack,[]).append(doc); return doc
def folderA(pack,key,names,parent=None,color=None,sort=0):
    i=folder(pack,key,names[LANG],parent,color,sort)
    next(x for x in PK[pack] if x['_id']==i)['type']='Actor'; return i
def proto(name,img,size=1,disp=-1,link=False):
    t=img.replace('/assets/art/','/assets/tokens/')
    img=t if os.path.exists(t.replace(f'modules/{MOD}/','')) else img
    return {'name':name,'displayName':30 if link else 20,'actorLink':link,'width':size,'height':size,'texture':{'src':img,'anchorX':.5,'anchorY':.5,'fit':'contain','scaleX':1,'scaleY':1,'tint':'#ffffff','alphaThreshold':.75},
     'disposition':disp,'displayBars':20,'bar1':{'attribute':'resources.hitPoints'},'bar2':{'attribute':'resources.stress'},'ring':{'enabled':'/tokens/' not in img,'colors':{'ring':'#c8a24a','background':'#05070d'},'effects':1,'subject':{'scale':1,'texture':img}},'appendNumber':False,'prependAdjective':False,'lockRotation':False,'rotation':0,'alpha':1}
LB={'en':{'fear':'Spend {n} Fear','stress':'Mark {n} Stress','count':'Start Countdown','summon':'Reinforcements','save':'Reaction Roll','gain':'Gain 1 Fear','lose':'Lose 1 Hope','spot':'Spotlight Again'},
    'pt':{'fear':'Gastar {n} Medo','stress':'Marcar {n} Estresse','count':'Iniciar Contagem','summon':'Reforços','save':'Teste de Reação','gain':'Ganhar 1 Medo','lose':'Perder 1 Esperança','spot':'Mais um Holofote'}}
ANAMES=sorted({r['name'] for k in('adversaries','ships') for r in AD[k]},key=len,reverse=True)
def aid(n): return rid('adv:'+n)
ISSHIP={r['name'] for r in AD['ships']}
def auuid(n): return f"Compendium.{MOD}.{'ships' if n in ISSHIP else 'adversaries'}-{LANG}.Actor.{aid(n)}"
WN={'a':'1','an':'1','one':'1','two':'2','three':'3','four':'4'}
def summons(t):
    out=[]
    if not re.search(r'(bring|arrive|deploy|appear)',t): return out
    rest=t
    for n in ANAMES:
        for m in re.finditer(r'(?:\b(an?|one|two|three|a group of|\d*d\d+(?:\+\d+)?)(?: more)? )?'+re.escape(n)+r'(s|\b)(?! Initiat)',rest):
            q=(m[1] or '').lower()
            if not q: continue
            unit=n.endswith(('Squad','Flight')) or q=='a group of'
            c=WN.get(q,'1') if 'd' not in q or q in WN else q
            out.append({'actorUUID':auuid(n),'count':('@partySize' if c=='1' else f'@partySize*{c}') if unit else c}); rest=rest[:m.start()]+'#'*(m.end()-m.start())+rest[m.end():]; break
    return out
def cdown(key,name,n,img):
    return [{'name':name,'type':'encounter','hidden':False,'img':img,'progress':{'looping':'noLooping','type':'custom','startFormula':str(n),'current':int(n),'start':int(n)},'ownership':{}}]
def advfeat(key,f,img,r):
    """ficha de caracteristica de adversario, nave ou ambiente, com as acoes deduzidas do texto"""
    h=re.sub(r'(?:<strong>)?(?:<em>)?Variant:.*','',' '.join(f['html'])); t=strip(h); low=t.lower(); A={};E=[];nm=tr(f['name']); base=f['name'].split(' (')[0]; X=LB[LANG]
    any_={'type':'any','amount':None}; self_={'type':'self','amount':None}
    def add(n,name,typ,**k):
        a=action(f'{key}:{n}',name,typ,img,**k); A[a['_id']]=a; return a
    flat=lambda k,n: {k:part(dv(mult='flat',formula=str(n)),k)}
    form=f['form']
    if base=='Relentless':
        n=int(re.search(r'\d',f['name'])[0]); add(0,X['spot'],'effect',cost=[cost('fear')],uses=(n-1,None))
    elif base=='Momentum': add(0,X['gain'],'healing',res=flat('fear',1),kind='reaction',target=any_)
    elif base=='Terrifying':
        a=add(0,X['lose'],'damage',res=flat('hope',1),range='close',target=any_,kind='reaction'); a['damage']['main']=None; add(1,X['gain'],'healing',res=flat('fear',1),kind='reaction')
    elif base=='Group Attack':
        m=re.search(r'deal (\d+) (physical|Force) damage each',t); a=add(0,X['fear'].format(n=1),'attack',cost=[cost('fear')],roll=roll('attack'),main=part(dv(mult='flat',formula=m[1]),types=['physical']),target=any_); a['damage']['main']['groupAttack']='far' if 'far range' in low else 'close'
    elif base=='Horde':
        e=effect(key+':horde',nm,img,transfer=True); e['system']['conditionals']=[{'type':'dataCompare','key':'system.resources.hitPoints.value','comparator':'greaterEquals','value':'@system.resources.hitPoints.max / 2'}]
        e['system']['changes']=[{'type':'standardAttack','value':{'name':'','damageTypes':[],'attackRange':None,'trait':None,'damageFormula':'@system.typeData.hordeDamage','img':None},'priority':0,'phase':'initial'}]; E.append(e)
    else:
        m=re.search(r'when the .{2,40} takes physical damage(?: from a personal-scale weapon)?, reduce (?:it|the damage) by (\d)',low) or (r['name']=='AT-AT' and base=='Lumbering Giant' and re.search(r'reduce the damage by (\d)',low))
        if m: E.append(effect(key+':red',nm,img,[ch('system.resistance.physical.reduction',int(m[1]))],transfer=True))
        m=re.search(r'takes force damage.*reduce it by (\d)',low)
        if m: E.append(effect(key+':red',nm,img,[ch('system.resistance.magical.reduction',int(m[1]))],transfer=True))
        if base=='Flying' and '+2 bonus to its difficulty' in low: E.append(effect(key+':fly',nm,img,[ch('system.difficulty',2)],transfer=True))
        if base=='Braced Position': E.append(effect(key+':br',nm,img,[ch('system.attack.roll.bonus',2)],transfer=True)); E[-1]['disabled']=True
        C=[cost(m[3].lower(),1 if m[2].lower() in('a','an') else int(m[2])) for m in FCOST.finditer(h)][:1]
        once=re.search(r'(once|twice) per (scene|session|rest)|the first time (?:each scene )?',low); uses=(2 if once and once[1]=='twice' else 1,'scene' if not once or not once[2] or once[2]=='scene' else 'session' if once[2]=='session' else 'shortRest') if once and form!='passive' else None
        sv=re.search(r'(Agility|Strength|Finesse|Instinct|Presence|Knowledge)(?: or (?:Agility|Strength|Finesse|Instinct|Presence|Knowledge))? Reaction Roll(?: \((\d+)\))?',t)
        save={'trait':sv[1].lower(),'difficulty':int(sv[2]) if sv[2] else (int(re.match(r'\d+',r['stats']['DIFFICULTY'])[0]) if key.startswith('env:') else None),'damageMod':'half' if 'half damage' in low else 'none'} if sv else None
        cd=re.search(r'countdown(?: called \w+)? \((\d+)\)',low)
        D=re.search(r'(\d*)(d\d+)(?:\+(\d+))? (?:direct )?(physical|Force) damage',t)
        atk=bool(re.search(r'(make|makes|making) (?:an|one|a standard|their standard) (?:ion )?attack|to attack (?:a|two|up to)',low)) and form in('action','reaction')
        main=part(dv(D[2],'flat',int(D[1] or 1),int(D[3]) if D[3] else None),types=['magical' if D[4]=='Force' else 'physical']) if D and (atk or save or form in('action','reaction') or 'take' in low[:D.start()]) else None
        if main and 'direct' in D[0]: main['direct']=True
        rg=re.search(r'within (very close|very far|close|far|melee) range',low); rng=RNG[rg[1]] if rg else ''
        ef=[]
        for s_,pat in (('vulnerable','vulnerable'),('restrained','restrained'),('hidden','hidden')):
            m=re.search(r'(?:becomes?|become|is|are|be|them|them temporarily|target|they’re|temporarily|and|and become|until)(?: temporarily)? '+pat,low)
            if not m or form=='passive' or re.search(r'(?:can’t|cannot|every|against a|\ba|while|drag a) (?:become |be )?$',low[:m.start()+len(m[0])-len(pat)][-20:]) or re.search(r'(every|against a|drag a|spend hope.*) '+pat,low): continue
            e=effect(f'{key}:{s_}',nm,img,statuses=[s_],dur='temporary'); E.append(e); ef.append(({'_id':e['_id'],'onSave':False},s_))
        hide=bool(ef) and all(s_=='hidden' for _,s_ in ef)
        res={}
        plain=re.sub(r'<strong>.*?</strong>',' # ',h); pl=strip(plain).lower()
        m=re.search(r'(?:or|and|also|must|target|clan|attacker|them|damage,?) (?:must )?marks? (an?|\d) stress',pl) or re.search(r'(?:mark|marks) (\d) stress',pl)
        if m and not re.search(r'each time|spotlighted until',pl[m.start():m.start()+90]): res.update(flat('stress',1 if m[1] in('a','an') else m[1]))
        heal={}
        m=re.search(r'clears? (an?|\d+) (hit points?|stress)',pl)
        if m and form in('action','reaction','evolution'): heal=flat('hitPoints' if 'hit' in m[2] else 'stress',1 if m[1] in('a','an') else m[1])
        lb=lambda: X[C[0]['key']].format(n=C[0]['value']) if C else UI[LANG]['attack'] if atk else X['save'] if save else UI[LANG]['use']
        amt=1 if re.search(r'against a (?:\w+ )?target|\ba target\b|an ally|that ally',low) and 'all targets' not in low else None
        S_=summons(t) if form!='passive' or 'appears' in low else []
        main_done=False
        if heal and not(atk or main or save): add(0,lb(),'healing',cost=C,uses=uses,range=rng,res=heal,target=self_ if re.search(r'they clear|(?:acolyte|lord) clears',low) else any_,kind='reaction' if form!='action' else 'action'); main_done=True
        elif atk or main or save:
            if atk and not main and 'standard attack' in low:
                sa=r.get('attack'); dd=re.match(r'(\d*)(d\d+)?(?:\+?(\d+))?$',sa[2]) if sa else None
                if sa and 'd' in sa[2]: q=re.match(r'(\d*)(d\d+)(?:\+(\d+))?',sa[2]); main=part(dv(q[2],'flat',int(q[1] or 1),int(q[3]) if q[3] else None),types=['magical' if sa[3]=='frc' else 'physical']); rng=rng or RNG[sa[1].lower()]
            a=add(0,lb(),'attack',cost=C,uses=uses,range=rng,target={'type':'any','amount':amt},roll=roll('attack') if atk else roll(),main=main,res=res,save=save,effects=[] if hide else [e for e,_ in ef],kind='reaction' if form=='reaction' else 'action'); main_done=True
            if hide: add(9,tr('Hidden') if 'Hidden' in PT else {'en':'Hide','pt':'Esconder'}[LANG],'effect',target=self_,effects=[e for e,_ in ef])
        elif ef or ((C or uses) and not S_ and not cd): add(0,lb(),'effect',cost=C,uses=uses,range=rng,target=self_ if hide else {'type':'any','amount':amt},effects=[e for e,_ in ef],kind='reaction' if form=='reaction' else 'action'); main_done=True
        if cd:
            a=add(5,X['count'],'countdown',cost=[] if main_done else C,uses=None if main_done else uses); a['countdown']=cdown(key,nm,cd[1],img); a.pop('roll',None); a.pop('target',None); a.pop('effects',None); main_done=True
        if S_:
            alt=len(S_)>1 and bool(re.search(r' or (?:an?|one|two|three|a group of|vulture|stap) ?|instead',low)); tfc='instead' in low
            for z,G_ in enumerate([[q] for q in S_] if alt else [S_]):
                nn=next(n for n in ANAMES if auuid(n)==G_[0]['actorUUID'])
                a=add(6+z,X['summon']+(f': {tr(nn)}' if alt else ''),'summon',cost=[] if main_done else C,uses=None if main_done or (tfc and z==0) else uses); a['summon']=G_; [a.pop(k,None) for k in('roll','target','effects')]
    for a in A.values():
        if a['type'] in('countdown','summon'): [a.pop(k,None) for k in('roll','save','damage')]
    ds=trh(f['html'])
    if f.get('q'): ds+=f'<section class="secret" id="secret-{rid(key+":q")}"><p><em>{html.escape(tr(f["q"]),quote=False)}</em></p></section>'
    NFE['acao' if A else 'efeito' if E else 'texto']+=1
    d={'name':nm,'type':'feature','_id':rid(key),'img':img,'system':{'description':ds,'resource':None,'actions':A,'attribution':{},'gmNotes':'','featureForm':{'evolution':'reaction'}.get(form,form),'granter':None,'actorResources':[]},'effects':E,'folder':None,'sort':0}
    distinct(nm,d); return d
NFE=collections.Counter()
SECT={'Galactic Empire':'#55606e','Rebel Alliance':'#b9531a','Galactic Republic':'#8a2f2f','Separatists':'#4a6a8a','Force Users':'#6a3fb0','Underworld':'#7a5a24','Creatures & Natives':'#2a7a44','Fighters':'#2a5cc8','Freighters':'#946400','Capital Ships':'#a12a2a'}
def adversaries():
    for kind,pack in (('adversaries','adversaries'),('ships','ships')):
        for i,r in enumerate(AD[kind]):
            sec=r['section'] if r['section'] in SECT else 'Galactic Empire'
            top=folderA(pack,'enemy',{'en':'Enemy Ships','pt':'Naves Inimigas'},sort=2) if kind=='ships' else None
            fo=folderA(pack,'s:'+sec,{LANG:tr(sec)},top,SECT[sec],list(SECT).index(sec)); img=art(kind,r['name'],{'adversaries':'gunplay','ships':'navigation'}[kind]); s=r['stats']
            an,rg,dm,ty=r['attack']; th=re.match(r'(\d+)/(\d+)',s['THRESHOLDS']); I=[]; typ=['magical' if ty=='frc' else 'physical']
            for j,f in enumerate(r['feats']): d=advfeat(f"adv:{r['name']}:{f['name']}",f,img,r); d['sort']=j*100; I.append(d)
            if 'd' in dm: q=re.match(r'(\d*)(d\d+)(?:\+(\d+))?',dm); m=part(dv(q[2],'flat',int(q[1] or 1),int(q[3]) if q[3] else None),types=typ)
            else: m=part(dv(mult='flat',formula=dm),types=typ)
            td=None
            if r['role']=='horde': hf=next(f for f in r['feats'] if f['name'].startswith('Horde')); td={'type':'horde','hordeHP':int(r['extra'].split('/')[0]),'hordeDamage':re.search(r'\((.*?)\)',hf['name'])[1]}
            num_=lambda v:int(v.replace('−','-'))
            atk={'name':tr(an),'img':img,'_id':rid(f"adv:{r['name']}:atk"),'baseAction':False,'systemPath':'attack','type':'attack','range':RNG[rg.lower()],'target':{'type':'any','amount':1},'roll':{**roll('attack'),'bonus':num_(s['ATK'])},'damage':{'main':m,'resources':{}},'description':'','chatDisplay':False,'actionType':'action','originItem':{'type':'itemCollection'},'triggers':[],'areas':[],'cost':[],'uses':{'value':None,'max':None,'recovery':None,'consumeOnSuccess':False},'effects':[],'save':{'trait':None,'difficulty':None,'damageMod':'none'}}
            scale={'Fighter':1,'Freighter':2,'Capital':3}.get(r['extra'],0); big=r['extra']=='Vehicle' or r['role']=='solo' and r['section'].startswith('Creat')
            fl={k:v for k,v in {'scale':scale,'vehicle':r['extra']=='Vehicle','droid':bool(re.search(r'Droid|Droideka|MagnaGuard',r['name'])),'seenIn':r['seen']}.items() if v}
            putA(pack,{'_id':aid(r['name']),'name':tr(r['name']),'type':'adversary','img':img,'folder':fo,'sort':i*100,'system':{'description':f"<p>{html.escape(tr(r['desc']),quote=False)}</p>"+(f"<p><em>{'Seen in' if LANG=='en' else 'Visto em'}: {html.escape(r['seen'],quote=False)}</em></p>" if r['seen'] else ''),'motivesAndTactics':tr(r['mot']),'type':r['role'],'typeData':td,'tier':r['tier'],'difficulty':num_(s['DIFFICULTY']),'notes':'',
              'damageThresholds':{'major':int(th[1]) if th else 0,'severe':int(th[2]) if th else 0},'resources':{'hitPoints':{'value':0,'max':int(s['HP'])},'stress':{'value':0,'max':int(s['STRESS'])}},'experiences':{rid(f"adv:{r['name']}:x:{n}"):{'name':tr(n),'value':v,'description':''} for n,v in r['exp']},
              'attack':atk,'criticalThreshold':20,'size':'custom','attribution':attr(r['page'])},'items':I,'prototypeToken':proto(tr(r['name']),img,2 if big or scale==2 else 4 if scale==3 else 1),'flags':{MOD:fl}})
def environments():
    for i,r in enumerate(AD['environments']):
        sec=r['section']; fo=folderA('environments','e:'+sec,{LANG:tr(sec)},None,'#2a7a44' if 'Ground' in sec else '#2a5cc8',0 if 'Ground' in sec else 1); img=art('environments',r['name'],'hunt' if 'Ground' in sec else 'navigation')
        I=[]
        for j,f in enumerate(r['feats']): d=advfeat(f"env:{r['name']}:{f['name']}",f,img,r); d['sort']=j*100; I.append(d)
        pot={}; g=re.findall(r'([^(),;]+?) ?\(([^)]*)\)',r['pot']); gp=re.findall(r'([^(),;]+?) ?\(([^)]*)\)',tr(r['pot']))
        for q,(a,b) in enumerate(g):
            L=[]; rest=b
            for n in ANAMES:
                if re.search(r'(?<!\w)'+re.escape(n)+r's?\b',rest): L.append(auuid(n)); rest=re.sub(r'(?<!\w)'+re.escape(n)+r's?\b','#',rest)
            lab=gp[q][0] if len(gp)==len(g) else a
            pot[rid(f"env:{r['name']}:p{q}")]={'label':lab.strip(' ,;'),'adversaries':L}
        putA('environments',{'_id':rid('env:'+r['name']),'name':tr(r['name']),'type':'environment','img':img,'folder':fo,'sort':i*100,'system':{'potentialAdversaries':pot,'notes':f"<p>{html.escape(tr(r['pot']),quote=False)}</p>",'difficulty':int(re.match(r'\d+',r['stats']['DIFFICULTY'])[0]),'tier':r['tier'],'description':f"<p>{html.escape(tr(r['desc']),quote=False)}</p>",'type':'social' if r['role']=='socialEnv' else r['role'],'impulses':tr(r['mot']),'attribution':attr(r['page'])},'items':I,'prototypeToken':proto(tr(r['name']),img)})
def craftdoc(pack,key,name,img,fo,sort,tier,ev,hull,stress,th,craft,feats,size):
    I=[]
    for j,(a,b) in enumerate(feats):
        I.append({'name':tr(a),'type':'feature','_id':rid(f'{key}:{a}'),'img':img,'sort':j*100,'folder':None,'effects':[],'system':{'description':f'<p>{html.escape(tr(b),quote=False)}</p>','resource':None,'actions':{},'attribution':{},'gmNotes':'','featureForm':'passive','granter':None,'actorResources':[]},'flags':{MOD:{'key':slug(a)}}})
    atk={'name':UI[LANG]['attack'],'img':img,'_id':rid(key+':atk'),'baseAction':False,'systemPath':'attack','type':'attack','range':'melee','target':{'type':'any','amount':1},'roll':{**roll('attack'),'bonus':0},'damage':{'main':part(dv('d10','flat',1,4),types=['physical']),'resources':{}},'description':'','chatDisplay':False,'actionType':'action','originItem':{'type':'itemCollection'},'triggers':[],'areas':[],'cost':[],'uses':{'value':None,'max':None,'recovery':None,'consumeOnSuccess':False},'effects':[],'save':{'trait':None,'difficulty':None,'damageMod':'none'}}
    putA(pack,{'_id':rid(key),'name':tr(name),'type':'adversary','img':img,'folder':fo,'sort':sort*100,'system':{'description':'','motivesAndTactics':'','type':'standard','typeData':None,'tier':tier,'difficulty':ev,'notes':'','damageThresholds':{'major':th[0],'severe':th[1]},'resources':{'hitPoints':{'value':0,'max':hull},'stress':{'value':0,'max':stress}},'experiences':{},'attack':atk,'criticalThreshold':20,'size':'custom','attribution':attr()},'items':I,
      'prototypeToken':proto(tr(name),img,size,1,True),'flags':{MOD:{'craft':craft,'scale':craft['scale']},'core':{'sheetClass':MOD+'.KyberheartCraftSheet'}}})
def crafts():
    def weap(w): return {'name':tr(w[0]),'key':slug(w[0]),'trait':w[1],'range':w[2],'dice':w[3],'bonus':w[4],'feats':w[5],**({'max':w[6],'used':0} if len(w)>6 else {})}
    def sta(l): return [{'role':x.strip('*'),'fires':x.endswith('*'),'crew':''} for x in l]
    top=folderA('ships','player',{'en':'Player Ships','pt':'Naves dos Jogadores'},sort=1,color='#c8a24a')
    for i,(n,sc,t,ev,hu,stz,sh,th,sp,hy,stn,ws,fe) in enumerate(CR['ships']):
        fo=folderA('ships',f'p{sc}',{'en':['','Fighters','Freighters','Capital Ships'][sc],'pt':['','Caças','Cargueiros','Naves Capitais'][sc]},top,sort=sc)
        craftdoc('ships','craft:'+n,n,art('ships',n,'navigation'),fo,i,t,ev,hu,stz,th,{'kind':'ship','scale':sc,'speed':sp,'hyper':hy,'seats':'','open':False,'shields':{'value':0,'max':sh},'stations':sta(stn),'weapons':[weap(w) for w in ws],'down':{},'upgrades':[]},fe,[1,1,2,4][sc])
    for i,(n,t,ev,hu,stz,ar,th,sp,se,op,stn,ws,fe) in enumerate(CR['vehicles']):
        fo=folderA('vehicles','veh',{'en':'Ground Vehicles','pt':'Veículos Terrestres'},color='#7a4b26',sort=1)
        craftdoc('vehicles','veh:'+n,n,art('vehicles',n,'navigation'),fo,i,t,ev,hu,stz,th,{'kind':'vehicle','scale':0,'speed':sp,'hyper':'','seats':se,'open':op,'shields':{'value':0,'max':ar},'stations':sta(stn),'weapons':[weap(w) for w in ws],'down':{},'upgrades':[]},fe,2 if hu>6 else 1)
    for i,(n,sp,ev,stz,ri,found,txt) in enumerate(CR['mounts']):
        fo=folderA('vehicles','mnt',{'en':'Mounts','pt':'Montarias'},color='#2a8440',sort=2)
        craftdoc('vehicles','mnt:'+n,n,art('mounts',n,'hunt'),fo,i,1,ev,0,stz,(0,0),{'kind':'mount','scale':0,'speed':sp,'hyper':'','seats':str(ri),'open':True,'shields':{'value':0,'max':0},'stations':[{'role':'rider','fires':False,'crew':''}],'weapons':[],'down':{},'upgrades':[]},[({'en':'Nature','pt':'Natureza'}[LANG] if 0 else 'Mount',txt)],1)
def droids():
    fo=folderA('droids','frames',{'en':'Droid Frames','pt':'Modelos de Droide'},color='#7a4b26')
    for i,(n,ev,stz,fn,ft,ex,an,rg,die) in enumerate(CR['droids']):
        k='droid:'+n; img=art('droids',n,'tech')
        putA('droids',{'_id':rid(k),'name':({'en':'{n} Droid','pt':'Droide {n}'}[LANG]).format(n=tr(n)),'type':'companion','img':img,'folder':fo,'sort':i*100,'system':{'partner':None,'evasion':ev,'resources':{'stress':{'value':0,'max':stz}},'experiences':{rid(f'{k}:x{j}'):{'name':tr(e),'value':2,'description':'','core':True} for j,e in enumerate(ex)},
         'attack':{'name':tr(an),'img':img,'_id':rid(k+':atk'),'systemPath':'attack','chatDisplay':False,'type':'attack','range':rg,'target':{'type':'any','amount':1},'roll':{**roll('attack'),'bonus':0},'damage':{'main':part(dv(die,'prof',1,None),types=['physical']),'resources':{}}}},'items':[],'prototypeToken':proto('' or tr(n),img,1,1,True),
         'flags':{MOD:{'droidc':{'frame':slug(n),'frameName':tr(n),'feature':tr(fn),'text':tr(ft),'upgrades':[],'quirk':''}},'core':{'sheetClass':MOD+'.KyberheartDroidSheet'}}})
