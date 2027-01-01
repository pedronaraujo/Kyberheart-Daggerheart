"""Recorta uma grade 2x2 (captura) em 4 artes. uso: split_grid.py captura.jpg tipo/slug tipo/slug tipo/slug tipo/slug ('-' pula)"""
import sys,os
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGB'); W,H=im.size; w,h=W//2,H//2; m=3
for i,n in enumerate(sys.argv[2:6]):
    if n=='-': continue
    x,y=(i%2)*w,(i//2)*h
    c=im.crop((x+m,y+m,x+w-m,y+h-m)).resize((900,600),Image.LANCZOS)
    os.makedirs(os.path.dirname(f'assets/art/{n}'),exist_ok=True); c.save(f'assets/art/{n}.webp',quality=86)
