#!/usr/bin/env python3
"""Gera lang/en.json, lang/pt-BR.json e scripts/features.mjs"""
import json,os
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
F=json.load(open('data/itemFeatures.json')); PT=json.load(open('data/pt.json')) if os.path.exists('data/pt.json') else {}
T={
'Settings.mode.name':('Game at this table','Jogo desta mesa'),'Settings.mode.hint':('In Kyberheart, players only see Kyberheart ancestries, classes, cards, and gear. Nothing is deleted: switch back any time.','Em Kyberheart, os jogadores só veem ancestralidades, classes, cartas e equipamentos do Kyberheart. Nada é apagado: você pode voltar quando quiser.'),
'Settings.mode.daggerheart':('Daggerheart','Daggerheart'),'Settings.mode.kyberheart':('Kyberheart','Kyberheart'),
'Settings.frame.name':('Sheet frame','Moldura da ficha'),'Settings.frame.hint':('Only with the Foundry default look. The other looks set this by themselves.','Só vale no visual Padrão do Foundry. Os outros visuais já definem isso.'),'Settings.frame.dark':('Dark','Escura'),'Settings.frame.light':('Light','Clara'),
'Settings.cover.name':('Sheet background','Fundo das fichas'),'Settings.cover.hint':('Default background image for Kyberheart sheets. Leave empty for the spaceport.','Imagem de fundo padrão das fichas de Kyberheart. Deixe vazio para usar o espaçoporto.'),
'Sheet.character':('Kyberheart Sheet','Ficha Kyberheart'),
'Aurebesh.title':('Aurebesh Translator','Tradutor de Aurebesh'),'Aurebesh.input':('Write normally','Escreva normalmente'),'Aurebesh.placeholder':('Landing Bay 7. Authorized personnel only.','Doca 7. Somente pessoal autorizado.'),
'Aurebesh.combined':('Combined letters (CH, SH, TH...)','Letras combinadas (CH, SH, TH...)'),'Aurebesh.reveal':('Show the translation below','Mostrar a tradução embaixo'),'Aurebesh.color':('Color','Cor'),
'Aurebesh.gold':('Gold','Dourado'),'Aurebesh.blue':('Blue','Azul'),'Aurebesh.red':('Red','Vermelho'),'Aurebesh.green':('Green','Verde'),'Aurebesh.white':('White','Branco'),
'Aurebesh.holo':('Hologram for everyone','Holograma para todos'),'Aurebesh.chat':('Chat','Chat'),'Aurebesh.journal':('Journal','Journal'),'Aurebesh.copy':('Copy','Copiar'),'Aurebesh.copied':('Copied. Paste it where the KH Aurebesh font is used.','Copiado. Cole onde a fonte KH Aurebesh estiver em uso.'),'Aurebesh.empty':('Write something first.','Escreva algo primeiro.'),
'Aurebesh.journalName':('Journal name','Nome do journal'),'Aurebesh.journalDefault':('Intercepted message','Mensagem interceptada'),
'Dark.label':('Darkness','Escuridão'),'Dark.fallen':('Fallen','No lado sombrio'),'Dark.gainTip':('Gain a Darkness token and roll to see if you fall','Ganhar um marcador de Escuridão e rolar para ver se cai'),'Dark.clearTip':('Clear a token','Remover um marcador'),
'Dark.callTip':('Call on the dark side: advantage on your next Focus Roll or Force weapon attack, then gain a token','Chamar o lado sombrio: vantagem no próximo Teste de Foco ou ataque com arma da Força e, depois, um marcador'),'Dark.fallTip':('Choose to fall','Escolher cair'),'Dark.redeemTip':('Return to the light (needs 0 tokens)','Voltar à luz (exige 0 marcadores)'),
'Dark.fallAsk':('Fall to the dark side without rolling? Then rewrite one of your Experiences.','Cair para o lado sombrio sem rolar? Depois, reescreva uma das suas Experiências.'),
'Dark.gain':('Darkness: {n} of 6','Escuridão: {n} de 6'),'Dark.rollTitle':('Darkness: {n} of 6','Escuridão: {n} de 6'),'Dark.fell':('Fear Die {r}, equal to or lower than {n}: <strong>{name} falls to the dark side.</strong> Rewrite one of your Experiences.','Dado de Medo {r}, igual ou menor que {n}: <strong>{name} cai para o lado sombrio.</strong> Reescreva uma das suas Experiências.'),
'Dark.held':('Fear Die {r}, higher than {n}: {name} holds on.','Dado de Medo {r}, maior que {n}: {name} resiste.'),'Dark.choseFall':('{name} gives in to the dark side','{name} se entrega ao lado sombrio'),'Dark.clear':('A token clears. Darkness: {n} of 6','Um marcador se dissipa. Escuridão: {n} de 6'),'Dark.redeem':('{name} returns to the light and gains a scar','{name} volta à luz e ganha uma cicatriz'),
'Dark.calling':('Calls on the dark side','Chama o lado sombrio'),'Dark.callingHint':('Advantage on the next Focus Roll or attack with a Force weapon.','Vantagem no próximo Teste de Foco ou ataque com arma da Força.'),'Dark.fromCall':('Called on the dark side','Chamou o lado sombrio'),'Dark.fromCard':('Used {name}','Usou {name}'),'Dark.noStress':('A fallen character needs a Stress to mark.','Um personagem caído precisa ter um Estresse para marcar.'),
'Kyber.title':('Attune a Kyber Crystal','Sintonizar Cristal Kyber'),'Kyber.hint':('Attacks with this weapon use the crystal’s attuned trait.','Ataques com esta arma usam o atributo sintonizado do cristal.'),'Kyber.trait':('Attuned trait','Atributo sintonizado'),'Kyber.focus':('Focus trait','atributo de Foco'),'Kyber.color':('Crystal color','Cor do cristal'),'Kyber.random':('Let the crystal reveal it (d6)','Deixar o cristal revelar (d6)'),
'Kyber.blue':('Blue','Azul'),'Kyber.green':('Green','Verde'),'Kyber.yellow':('Yellow','Amarelo'),'Kyber.purple':('Purple','Roxo'),'Kyber.red':('Red (bled)','Vermelho (sangrado)'),'Kyber.white':('White (healed)','Branco (curado)'),'Kyber.ok':('Attune','Sintonizar'),'Kyber.reveal':('The crystal glows: {color}','O cristal brilha: {color}'),'Kyber.done':('{item}: {trait}, {color} crystal.','{item}: {trait}, cristal {color}.'),
}
D={'blade':('Blade','Lâmina','Melee combat: lightsabers, vibroblades, and heavy weapons.','Combate corpo a corpo: sabres de luz, vibrolâminas e armas pesadas.'),'command':('Command','Comando','Leadership and tactics that hold a group together under fire.','Liderança e táticas que mantêm o grupo unido sob fogo.'),'force':('Force','Força','For those who feel and use the Force, such as the Jedi and the Sith.','Para quem sente e usa a Força, como os Jedi e os Sith.'),'gunplay':('Gunplay','Tiroteio','Blasters and explosives, from careful shots to covering fire.','Blasters e explosivos, do tiro preciso ao fogo de cobertura.'),'hunt':('Hunt','Caça','Tracking, traps, and survival.','Rastreio, armadilhas e sobrevivência.'),'influence':('Influence','Influência','Words and reputation: persuasion, bargains, and lies.','Palavras e reputação: persuasão, barganha e mentiras.'),'navigation':('Navigation','Navegação','Ships and vehicles, at the controls and under pressure.','Naves e veículos, nos controles e sob pressão.'),'shadow':('Shadow','Sombra','Stealth, disguise, and sabotage.','Furtividade, disfarce e sabotagem.'),'shield':('Shield','Escudo','Protection and endurance for you and your allies.','Proteção e resistência para você e seus aliados.'),'tech':('Tech','Tecnologia','Machines, slicing, and medicine.','Máquinas, invasão de sistemas e medicina.')}
import sys; sys.path.insert(0,'tools')
from lang_play import T2
T.update(T2)
K_=json.load(open('data/craft.json'))
for k,n,t,m,_ in K_['droidUpgrades']: T[f'Droid.up.{k}.name']=(n,PT.get(n,n)); T[f'Droid.up.{k}.text']=(t,PT.get(t,t))
def nest(i):
    o={}
    def put(k,v):
        c=o; *a,b=k.split('.')
        for x in a: c=c.setdefault(x,{})
        c[b]=v
    for k,v in T.items(): put(k,v[i])
    for k,v in D.items(): put(f'Domain.{k}.label',v[i]); put(f'Domain.{k}.description',v[2+i])
    for kind,x in F.items():
        for k,v in x.items(): put(f'Feature.{kind}.{k}.name',PT.get(v['name'],v['name']) if i else v['name']); put(f'Feature.{kind}.{k}.text',PT.get(v['text'],v['text']) if i else v['text'])
    return {'KH':o}
for i,f in enumerate(('en','pt-BR')): json.dump(nest(i),open(f'lang/{f}.json','w'),ensure_ascii=False,indent=2)
open('scripts/features.mjs','w').write('// gerado por tools/build_lang.py\nexport default '+json.dumps({k:list(v) for k,v in F.items()})+';\n')
