"""Recorta um token redondo de cada arte de adversario, nave, veiculo, montaria e droide."""
from PIL import Image, ImageDraw
import glob, os
S=320
for k in ('adversaries','ships','vehicles','mounts','droids'):
    os.makedirs(f'assets/tokens/{k}',exist_ok=True)
    for f in glob.glob(f'assets/art/{k}/*.webp'):
        im=Image.open(f).convert('RGB'); w,h=im.size; s=min(w,h); im=im.crop(((w-s)//2,(h-s)//2,(w+s)//2,(h+s)//2)).resize((S*2,S*2),Image.LANCZOS)
        m=Image.new('L',(S*2,S*2),0); ImageDraw.Draw(m).ellipse((6,6,S*2-7,S*2-7),fill=255)
        d=ImageDraw.Draw(im); c={'adversaries':'#8a1f27','ships':'#1f6fc0','vehicles':'#b9531a','mounts':'#4d7a2e','droids':'#a8741a'}[k]
        d.ellipse((6,6,S*2-7,S*2-7),outline='#0b0d12',width=22); d.ellipse((10,10,S*2-11,S*2-11),outline=c,width=12)
        im.putalpha(m); im.resize((S,S),Image.LANCZOS).save(f'assets/tokens/{k}/{os.path.basename(f)}',quality=82)
