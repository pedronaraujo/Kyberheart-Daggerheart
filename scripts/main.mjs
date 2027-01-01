/** Kyberheart para Daggerheart (Foundryborne). */
import { MOD, DOMAINS, BASE, path, get, isKH, L } from './const.mjs';
import * as Mode from './mode.mjs';
import * as Sheet from './sheet.mjs';
import * as Dark from './darkness.mjs';
import * as Kyber from './kyber.mjs';
import { openAurebesh, showHolo, toAurebesh } from './aurebesh.mjs';
import FEATURES from './features.mjs';

const hooks = [];
const on = (h, f) => hooks.push([h, Hooks.on(h, f)]);

function settings() {
    const reg = (k, d) => game.settings.settings.has(`${MOD}.${k}`) || game.settings.register(MOD, k, d);
    reg('mode', {
        name: 'KH.Settings.mode.name', hint: 'KH.Settings.mode.hint', scope: 'world', config: true, type: String, default: 'kyberheart', requiresReload: true,
        choices: { daggerheart: 'KH.Settings.mode.daggerheart', kyberheart: 'KH.Settings.mode.kyberheart' }
    });
    reg('frame', {
        name: 'KH.Settings.frame.name', hint: 'KH.Settings.frame.hint', scope: 'client', config: true, type: String, default: 'dark',
        choices: { dark: 'KH.Settings.frame.dark', light: 'KH.Settings.frame.light' }, onChange: refreshSheets
    });
    reg('cover', { name: 'KH.Settings.cover.name', hint: 'KH.Settings.cover.hint', scope: 'world', config: true, type: String, filePicker: 'image', default: '', onChange: refreshSheets });
}
const refreshSheets = () => { for (const a of foundry.applications.instances.values()) if (a.element?.classList.contains('kh')) a.render(); };

function config() {
    for (const [id, color] of Object.entries(DOMAINS)) CONFIG.DH.DOMAIN.domains[`kh-${id}`] = {
        id: `kh-${id}`, label: `KH.Domain.${id}.label`, description: `KH.Domain.${id}.description`, src: path(`assets/domains/${id}.svg`), color
    };
    for (const [kind, store] of [['weapon', CONFIG.DH.ITEM.weaponFeatures], ['armor', CONFIG.DH.ITEM.armorFeatures]])
        for (const k of FEATURES[kind]) store[k] = { label: `KH.Feature.${kind}.${k}.name`, description: `KH.Feature.${kind}.${k}.text` };
}

/** No navegador de itens, os filtros de dominio mostram so os do jogo atual. */
function domainFilters() {
    const T = CONFIG.DH.ITEMBROWSER?.typeConfig;
    const mine = d => d.id.startsWith('kh-') === isKH();
    for (const f of [...(T?.cards?.filters ?? []), ...(T?.classes?.filters ?? [])])
        if (/domain/.test(f.key)) { f.choices = () => Object.values(CONFIG.DH.DOMAIN.allDomains()).filter(mine).map(d => ({ value: d.id, label: d.label })); delete f.field; }
}

export function start(live = false) {
    settings();
    config();
    Mode.installFilter();
    Sheet.registerSheet();
    try { domainFilters(); } catch (e) { console.warn(`${MOD} | filtros de dominio`, e); }
    Dark.installHooks(on);
    Kyber.installHooks(on);
    on('createItem', relinkCosts);
    on('renderCompendiumDirectory', Mode.filterDirectory);
    on('getSceneControlButtons', controls => {
        if (!game.user.isGM || !isKH() || !controls.tokens) return;
        controls.tokens.tools.khAurebesh = { name: 'khAurebesh', title: 'KH.Aurebesh.title', icon: 'fa-solid fa-language', button: true, order: 90, onChange: () => openAurebesh() };
    });
    on('renderSettingsConfig', (app, el) => modeSwitch(el instanceof HTMLElement ? el : el[0]));
    on('renderDaggerheartMenu', (app, el) => menuButton(el instanceof HTMLElement ? el : el[0]));
    on('renderChatMessageHTML', (msg, el) => {
        const t = msg.getFlag(MOD, 'aurebesh');
        if (t && game.user.isGM) el.querySelector('.kh-aurebesh')?.setAttribute('data-tooltip', foundry.utils.escapeHTML(t));
    });
    game.modules.get(MOD) && (game.modules.get(MOD).api = { openAurebesh, toAurebesh, darkness: Dark, attune: Kyber.attune, hooks });
    document.body.classList.toggle('kh-mode', isKH());
}

/** Custos em marcadores guardam o id do proprio item; quando a copia nasce com id novo, o vinculo e refeito. */
async function relinkCosts(item, options, userId) {
    if (userId !== game.user.id || !item.actor) return;
    const src = item._source.system?.actions ?? {}, up = {};
    for (const [id, a] of Object.entries(src)) {
        if (a.cost?.some(c => c.itemId && c.itemId !== item.id && !item.actor.items.has(c.itemId)))
            up[`system.actions.${id}.cost`] = a.cost.map(c => (c.itemId && !item.actor.items.has(c.itemId) ? { ...c, itemId: item.id } : c));
        for (const [k, r] of Object.entries(a.damage?.resources ?? {}))
            if (r?.itemId && r.itemId !== item.id && !item.actor.items.has(r.itemId)) up[`system.actions.${id}.damage.resources.${k}.itemId`] = item.id;
    }
    if (!foundry.utils.isEmpty(up)) await item.update(up);
}

/** O botao grande Daggerheart / Kyberheart nas configuracoes do modulo. */
function modeSwitch(el) {
    const sel = el.querySelector(`[name="${MOD}.mode"]`);
    if (!sel || sel.dataset.kh) return;
    sel.dataset.kh = '1';
    sel.hidden = true;
    sel.style.display = 'none';
    const box = document.createElement('div');
    box.className = 'kh-switch';
    const draw = () => { box.innerHTML = ['daggerheart', 'kyberheart'].map(m => `<button type="button" data-m="${m}" aria-pressed="${sel.value === m}" class="${m}"><b>${L(`Settings.mode.${m}`)}</b></button>`).join(''); };
    box.addEventListener('click', ev => {
        const b = ev.target.closest('[data-m]');
        if (!b) return;
        sel.value = b.dataset.m;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        draw();
    });
    draw();
    sel.after(box);
}

function menuButton(el) {
    if (!game.user.isGM || !isKH() || el.querySelector('.kh-menu')) return;
    const f = document.createElement('fieldset');
    f.className = 'kh-menu';
    f.innerHTML = `<legend>Kyberheart</legend><button type="button"><i class="fa-solid fa-language"></i> ${L('Aurebesh.title')}</button>`;
    f.querySelector('button').addEventListener('click', openAurebesh);
    (el.querySelector('.menu-sections, .window-content, section') ?? el).append(f);
}

Hooks.once('init', () => start());
Hooks.once('i18nInit', () => Mode.applyTerms());
/** O modulo do Core Book tambem se registra como ficha padrao: no modo Kyberheart, a nossa vem primeiro. */
function claimDefault() {
    if (!isKH()) return;
    const C = CONFIG.Actor.sheetClasses.character, mine = Object.keys(C).find(k => k.startsWith(`${MOD}.`));
    const chosen = game.settings.get('core', 'sheetClasses')?.Actor?.character;
    if (mine && (!chosen || !C[chosen])) for (const k in C) C[k].default = k === mine;
}
Hooks.once('setup', claimDefault);
Hooks.once('ready', () => {
    claimDefault();
    game.socket.on(`module.${MOD}`, d => d?.type === 'holo' && showHolo(d));
    console.log(`${MOD} | pronto (${get('mode')})`);
});

/** Desenvolvimento: liga esta versao num mundo aberto, servida de outro endereco. */
export async function devBoot(base) {
    BASE.url = base;
    const lang = await fetch(path(`lang/${game.i18n.lang.startsWith('pt') ? 'pt-BR' : 'en'}.json`)).then(r => r.json());
    foundry.utils.mergeObject(game.i18n.translations, lang);
    for (const css of ['styles/kh-sheet.css', 'styles/kh.css']) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = path(css); document.head.append(l); }
    start(true);
    Mode.applyTerms();
    claimDefault();
}
