"""Junta os lotes traduzidos em data/pt.json e padroniza termos. uso: merge_pt.py pasta"""
import json,sys,re
T=sys.argv[1]; P={}
for n in ['nomes']+[f'texto{i}' for i in range(5)]:
    en=json.load(open(f'{T}/{n}.json')); pt=json.load(open(f'{T}/{n}.pt.json')); assert set(en)==set(pt)
    for k in en: P[en[k]]=pt[k]
FIX=[('Fascinado','Cativado'),('Fascinada','Cativada'),('50 pés','15 metros'),('1 milha','1,5 km'),('Companheiros Droide ','Companheiros Droides '),('Projetos no Descanso','Projetos Durante o Descanso'),('a Scorekeeper','a Caça-Sobreviventes')]
for k,v in P.items():
    for a,b in FIX:
        if a!='Fascinado' or 'Captivated' in k: v=v.replace(a,b) if a!='a Scorekeeper' else v
    P[k]=v
json.dump(P,open('data/pt.json','w'),ensure_ascii=False,indent=0,sort_keys=True); print(len(P))
for w in ['Captivated','Dazed','Horrified','Resolve Die','Surge Die','Silenced','Cloaked']:
    print(w,{m for k,v in P.items() if w in k for m in re.findall(r'(?:Cativad|Fascinad|Atordoad|Horrorizad|Silenciad|Encobert|Dado de \w+)\w*',v)})
