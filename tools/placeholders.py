"""Artes provisorias por dominio e tipo, ate cada item ganhar a sua."""
import os
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FA='/home/claude/f/node_modules/@fortawesome/fontawesome-free/css/all.min.css'
D={'blade':'#a12a2a','command':'#5e6748','force':'#2a5cc8','gunplay':'#b9531a','hunt':'#2a8440','influence':'#6f3fb0','navigation':'#946400','shadow':'#5a6079','shield':'#12707f','tech':'#7a4b26'}
I={'ancestries':('fa-dna','#b8862e'),'communities':('fa-people-group','#157f93'),'loot':('fa-box-open','#6b5a2c'),'consumable':('fa-flask','#2a8440'),'armor':('fa-shield-halved','#4c7186'),'blaster':('fa-gun','#b9531a'),'melee':('fa-hammer','#a12a2a'),'lightsaber':('','#2a5cc8')}
saber='<svg viewBox="0 0 100 100" style="width:330px;height:330px;transform:rotate(45deg)"><rect x="46" y="2" width="8" height="62" rx="4" fill="#fff"/><rect x="44.5" y="66" width="11" height="31" rx="2" fill="#fff" opacity=".75"/></svg>'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--allow-file-access-from-files']); g=b.new_page(viewport={'width':900,'height':600})
    for n,(ic,c) in {**{k:(None,v) for k,v in D.items()},**I}.items():
        inner=f'<img src="assets/domains/{n}.svg" style="height:300px">' if ic is None else f'<i class="fa-solid {ic}"></i>' if ic else saber
        open('_p.html','w').write(f'''<link rel=stylesheet href="{FA}"><style>body{{margin:0;height:600px;display:grid;place-items:center;color:#fff;font-size:270px;background:radial-gradient(2px 2px at 12% 20%,#fff,#0000),radial-gradient(1.5px 1.5px at 34% 72%,#fff,#0000),radial-gradient(2px 2px at 71% 15%,#fff,#0000),radial-gradient(1.5px 1.5px at 86% 44%,#fff,#0000),radial-gradient(1.5px 1.5px at 22% 48%,#fff,#0000),radial-gradient(2px 2px at 92% 82%,#fff,#0000),radial-gradient(90% 90% at 50% 50%,{c},#0000 75%),#07090e}}body>*{{opacity:.92;filter:drop-shadow(0 0 40px {c})}}</style>{inner}''')
        g.goto('file://'+os.path.abspath('_p.html')); g.wait_for_timeout(150); g.screenshot(path='_p.png'); os.system(f'convert _p.png -resize 750x -quality 84 assets/art/placeholder/{n}.webp')
    os.remove('_p.html'); os.remove('_p.png')
