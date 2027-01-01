/** Ficha de personagem do Kyberheart: a ficha do sistema com pele, retrato, capa e lado sombrio. */
import { MOD, DOMAINS, path, get, isKH, L } from './const.mjs';
import { isLight } from './theme.mjs';
import { coverOf, pickCover } from './covers.mjs';
import { darknessBar } from './darkness.mjs';

export function createSheet() {
    const Base = game.system.api.applications.sheets.actors.Character;
    return class KyberheartCharacterSheet extends Base {
        static DEFAULT_OPTIONS = { classes: ['kh'], position: { width: 900, height: 900 }, actions: { khCover() { pickCover(this.document); } } };

        _getHeaderControls() {
            const l = super._getHeaderControls();
            if (this.document.isOwner && !l.some(c => c.action === 'khCover')) l.push({ icon: 'fa-solid fa-panorama', label: 'KH.Cover.title', action: 'khCover' });
            return l;
        }

        async _onRender(context, options) {
            await super._onRender(context, options);
            decorate(this);
        }
    };
}

export function decorate(app) {
    const el = app.element, actor = app.document;
    el.classList.toggle('kh-light', isLight());
    const doms = (actor.system.class?.value?.system?.domains ?? []).map(d => d.replace(/^kh-/, '')).filter(d => DOMAINS[d]);
    el.style.setProperty('--kh-c1', DOMAINS[doms[0]] ?? '#1f6fc0');
    el.style.setProperty('--kh-c2', DOMAINS[doms[1] ?? doms[0]] ?? '#946400');
    el.style.setProperty('--kh-cover', `url("${coverOf(actor)}")`);
    // Balao dos atributos: nome e os tres verbos
    for (const t of el.querySelectorAll('.character-traits .trait')) {
        const raw = t.dataset.tooltip;
        if (!raw || t.dataset.khTip) continue;
        const [title, ...verbs] = raw.split(/<br\s*\/?>/i).map(s => s.replace(/<[^>]+>/g, '').replace(/:$/, '').trim()).filter(Boolean);
        t.dataset.khTip = '1';
        t.dataset.tooltip = `<div class="kh-trait-tip"><h4>${title}</h4>${verbs.map(v => `<span>${v}</span>`).join('')}</div>`;
        t.dataset.tooltipClass = 'kh-tip';
        t.dataset.tooltipDirection = 'DOWN';
    }
    darknessBar(app);
}

export function registerSheet() {
    const cls = createSheet();
    const DSC = foundry.applications.apps.DocumentSheetConfig;
    DSC.registerSheet(CONFIG.Actor.documentClass, MOD, cls, { types: ['character'], makeDefault: isKH(), label: 'KH.Sheet.character' });
    return cls;
}
