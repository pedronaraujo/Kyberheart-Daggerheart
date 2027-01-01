/** Alternancia Daggerheart / Kyberheart: filtro de conteudo, termos e compendios visiveis. */
import { MOD, isKH, packLang } from './const.mjs';

const OURS = id => id?.startsWith(`${MOD}.`);

/** O que some dos navegadores e da criacao de personagem no modo atual. */
export function hiddenPack(pack) {
    if (!pack) return false;
    const meta = pack.metadata;
    if (OURS(pack.collection)) return !isKH() || !meta.name.endsWith(`-${packLang()}`);
    if (!isKH()) return false;
    return meta.packageType !== 'world'; // no modo Kyberheart so restam os do modulo e os do proprio mundo
}

export function installFilter() {
    const setting = game.settings.settings.get(`${CONFIG.DH.id}.${CONFIG.DH.SETTINGS.gameSettings.CompendiumBrowserSettings}`);
    const proto = setting?.type?.prototype;
    if (!proto?.isEntryExcluded) return console.error(`${MOD} | filtro do navegador de compendios nao encontrado`);
    const original = proto.__khOriginal ?? proto.isEntryExcluded;
    proto.__khOriginal = original;
    proto.isEntryExcluded = function (item) {
        const pack = item.pack ? game.packs.get(item.pack) : null;
        if (pack && hiddenPack(pack)) return true;
        return original.call(this, item);
    };
}

/** Esconde, na barra lateral dos jogadores, os compendios do outro jogo e do outro idioma. */
export function filterDirectory(app, html) {
    const el = html instanceof HTMLElement ? html : html[0];
    for (const li of el.querySelectorAll('[data-pack]')) {
        const pack = game.packs.get(li.dataset.pack);
        if (!pack) continue;
        const hide = OURS(pack.collection) ? hiddenPack(pack) : !game.user.isGM && hiddenPack(pack) && (pack.metadata.type === 'Item' || /^daggerheart/.test(pack.metadata.packageName));
        li.classList.toggle('kh-hidden', hide);
    }
    for (const f of [...el.querySelectorAll('.directory-item.folder')].reverse()) {
        const packs = [...f.querySelectorAll('[data-pack]')];
        if (packs.length) f.classList.toggle('kh-hidden', packs.every(p => p.classList.contains('kh-hidden')));
    }
}

const RULES = {
    en: [
        [/\bSpellcasting\b/g, 'Focus'], [/\bspellcasting\b/g, 'focus'], [/\bSpellcast\b/g, 'Focus'], [/\bspellcast\b/g, 'focus'],
        [/\bMagical\b/g, 'Force'], [/\bmagical\b/g, 'Force'], [/\bMagic\b/g, 'Force'], [/\bmagic\b/g, 'Force'], [/^Mag$/g, 'Frc'],
        [/\bGrimoires\b/g, 'Kits'], [/\bGrimoire\b/g, 'Kit'], [/\bgrimoire\b/g, 'kit'],
        [/\bSpells\b/g, 'Techniques'], [/\bSpell\b/g, 'Technique'], [/\bspells\b/g, 'techniques'], [/\bspell\b/g, 'technique'],
        [/\bGold\b/g, 'Credits'], [/\bgold\b/g, 'credits']
    ],
    pt: [
        [/\b(?:de |da )?Conjura[cç][aã]o\b/g, m => (/^d/.test(m) ? 'de Foco' : 'Foco')], [/\bconjura[cç][aã]o\b/g, 'foco'],
        [/^Mágic[oa]$/g, 'Força'], [/^mágic[oa]$/g, 'da Força'], [/\bMágic[oa]s?\b/g, 'da Força'], [/\bmágic[oa]s?\b/g, 'da Força'], [/\bMagia\b/g, 'Técnica'], [/\bmagia\b/g, 'técnica'], [/^Mág$/g, 'For'],
        [/\bGrimórios\b/g, 'Kits'], [/\bGrimório\b/g, 'Kit'], [/\bgrimório\b/g, 'kit'],
        [/\bFeitiços\b/g, 'Técnicas'], [/\bFeitiço\b/g, 'Técnica'], [/\bfeitiços\b/g, 'técnicas'], [/\bfeitiço\b/g, 'técnica'],
        [/\bOuro\b/g, 'Créditos'], [/\bouro\b/g, 'créditos']
    ]
};

/** Troca os termos do sistema pelos do Kyberheart (Spellcast -> Focus, dano magico -> da Forca, Gold -> Credits...). */
export function applyTerms() {
    if (!isKH()) return;
    const rules = [...RULES.en, ...RULES.pt];
    const walk = node => {
        for (const [k, v] of Object.entries(node)) {
            if (v && typeof v === 'object') walk(v);
            else if (typeof v === 'string') {
                // nao mexe em enriquecedores como @Lookup[@item...]
                node[k] = v.split(/(@\w+\[[^\]]*\])/).map((p, i) => (i % 2 ? p : rules.reduce((t, [a, b]) => t.replace(a, b), p))).join('');
            }
        }
    };
    for (const src of [game.i18n.translations?.DAGGERHEART, game.i18n._fallback?.DAGGERHEART]) if (src) walk(src);
}
