"""Separa em lotes os textos novos sem traducao. uso: lots.py pasta"""
import json,sys,os
A=json.load(open('data/adv.json')); K=json.load(open('data/craft.json')); P=json.load(open('data/pt.json')); N=[];X=[]
def n(s):
    if s and s not in P and s not in N: N.append(s)
def x(s):
    if s and s not in P and s not in X: X.append(s)
for k in A:
    for r in A[k]:
        n(r['name']); x(r['desc']); x(r['mot']); n(r['section'])
        if r['attack']: n(r['attack'][0])
        for e,_ in r['exp']: n(e)
        if r['pot']: x(r['pot'])
        for f in r['feats']:
            n(f['name']); x(f.get('q','')); [x(h) for h in f['html']]
for s in K['ships']+K['vehicles']:
    n(s[0]); w=s[-2]; [n(q[0]) for q in w]
    for a,b in s[-1]: n(a); x(b)
for m in K['mounts']: n(m[0]); n(m[5]); x(m[6])
for r in K['droids']: n(r[0]); n(r[3]); x(r[4]); [n(e) for e in r[5]]; n(r[6])
for u in K['droidUpgrades']: n(u[1]); x(u[2])
for u in K['shipUpgrades']: n(u[1]); x(u[2])
[x(q) for q in K['quirks']]
D=sys.argv[1]; os.makedirs(D,exist_ok=True)
json.dump({str(i):s for i,s in enumerate(N)},open(D+'/nomes.json','w'),ensure_ascii=False,indent=0)
L=[[]];c=0
for s in X:
    if c+len(s)>27000: L.append([]); c=0
    L[-1].append(s); c+=len(s)
for i,l in enumerate(L): json.dump({str(j):s for j,s in enumerate(l)},open(f'{D}/texto{i}.json','w'),ensure_ascii=False,indent=0)
print(len(N),sum(map(len,N)),len(X),[sum(map(len,l)) for l in L])
