"""Remove o fundo branco de uma arte de item, a partir das bordas. uso: cutout.py entrada saida.webp"""
import sys
from PIL import Image,ImageDraw,ImageFilter,ImageChops
im=Image.open(sys.argv[1]).convert('RGB'); w,h=im.size
f=im.copy()
for p in [(0,0),(w-1,0),(0,h-1),(w-1,h-1),(w//2,0),(w//2,h-1)]: ImageDraw.floodfill(f,p,(255,0,255),thresh=40)
# buracos internos grandes e brancos (ex.: guarda-mato)
px=f.load()
for y in range(0,h,8):
    for x in range(0,w,8):
        if px[x,y]!=(255,0,255) and min(px[x,y])>250:
            g=f.copy(); ImageDraw.floodfill(g,(x,y),(255,0,255),thresh=14)
            d=ImageChops.difference(f,g).convert('L').point(lambda v:255 if v else 0)
            if sum(d.histogram()[255:])>1200: f=g; px=f.load()
m=Image.new('L',(w,h),255); mp=m.load(); px=f.load()
for y in range(h):
    for x in range(w):
        if px[x,y]==(255,0,255): mp[x,y]=0
m=m.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.7))
im.putalpha(m); im=im.crop(m.getbbox()); im.save(sys.argv[2],quality=92)
print(im.size)
