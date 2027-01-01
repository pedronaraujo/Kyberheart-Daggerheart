"""Recorta uma grade (captura de tela) em artes. uso: split_grid.py captura.jpg COLSxLINHAS tipo/slug ... ('-' pula)"""
import sys,os
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGB'); W,H=im.size; C,R=map(int,sys.argv[2].split('x')); w,h=W/C,H/R; m=3
N=sys.argv[3:]; assert len(N)==C*R,(len(N),C*R)
for i,n in enumerate(N):
    if n=='-': continue
    x,y=(i%C)*w,(i//C)*h; c=im.crop((round(x+m),round(y+m),round(x+w-m),round(y+h-m)))
    if n.startswith('items/'): s=min(c.size); c=c.crop(((c.width-s)//2,(c.height-s)//2,(c.width+s)//2,(c.height+s)//2)).resize((256,256),Image.LANCZOS)
    else: c=c.resize((750,500),Image.LANCZOS)
    os.makedirs(os.path.dirname(f'assets/art/{n}'),exist_ok=True); c.save(f'assets/art/{n}.webp',quality=84)
print('ok',len(N))
