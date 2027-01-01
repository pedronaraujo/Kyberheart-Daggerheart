/** Fundos da ficha de personagem: um padrao por jogador e um para cada personagem. */
import { MOD, L, get, path } from './const.mjs';
import { themeArt } from './theme.mjs';
import { esc } from './play.mjs';

export const COVERS = ['outpost', 'hyperspace', 'desert', 'undercity', 'ice', 'forest', 'crystal', 'lava', 'fleet'];
const file = k0 => { const k = k0 === 'theme' ? themeArt() : k0; return path(k === 'outpost' ? 'assets/art/ui/sheet-cover.webp' : `assets/art/ui/bg-${k}.webp`); };
const route = s => (/^(https?:|data:|blob:)/.test(s) ? s : foundry.utils.getRoute(s));
export const coverOf = actor => { const c = actor?.getFlag(MOD, 'cover'); return route(c ? (COVERS.includes(c) ? file(c) : c) : get('cover') || file(get('background'))); };

export const registerCoverSetting = onChange => game.settings.settings.has(`${MOD}.background`) || game.settings.register(MOD, 'background', {
    name: 'KH.Cover.setting', hint: 'KH.Cover.hint', scope: 'client', config: true, type: String, default: 'theme', choices: Object.fromEntries(['theme', ...COVERS].map(k => [k, `KH.Cover.${k}`])), onChange
});

export function pickCover(actor) {
    const now = actor.getFlag(MOD, 'cover') ?? '', D = foundry.applications.api.DialogV2;
    const tile = (v, img, t) => `<button type="button" data-cover="${v}" class="${now === v ? 'on' : ''}" style="background-image:linear-gradient(#0000 50%,#000c),url('${img}')"><b>${t}</b></button>`;
    new D({
        window: { title: `${L('Cover.title')}: ${actor.name}`, icon: 'fa-solid fa-panorama' }, classes: ['kh-app', 'kh-covers'], position: { width: 640 },
        content: `<div class="grid">${tile('', route(get('cover') || file(get('background'))), L('Cover.default'))}${COVERS.map(k => tile(k, route(file(k)), L(`Cover.${k}`))).join('')}${now && !COVERS.includes(now) ? tile(esc(now), route(esc(now)), L('Cover.custom')) : ''}</div>`,
        buttons: [{ action: 'file', label: L('Cover.file'), icon: 'fa-solid fa-folder-open', callback: () => new foundry.applications.apps.FilePicker.implementation({ type: 'image', callback: p => actor.setFlag(MOD, 'cover', p) }).render({ force: true }) }, { action: 'close', label: L('Cover.close'), default: true }]
    }).render({ force: true }).then(app => app.element.addEventListener('click', async ev => {
        const b = ev.target.closest('[data-cover]');
        if (!b) return;
        ev.preventDefault();
        app.element.querySelectorAll('[data-cover]').forEach(x => x.classList.toggle('on', x === b));
        if (b.dataset.cover) await actor.setFlag(MOD, 'cover', b.dataset.cover); else await actor.unsetFlag(MOD, 'cover');
    }));
}
