/** Artes dos criadores: recorta os dois cartazes escolhidos pelo Mestre e guarda as imagens no servidor da mesa, fora do modulo. */
import { MOD, L, get, isKH } from './const.mjs';
import { ask } from './play.mjs';

const DIR = 'kyberheart-art';
const RX = /kyberheart-daggerheart[^"]*\/assets\/art\/(classes|ancestries)\/([\w-]+)\.webp$/i;
/** Medidas dos cartazes: tamanho de referencia, nomes e canto de cada arte. */
const SHEETS = {
    classes: {
        w: 1920, h: 1222, cw: 270, ch: 262, names: ['bounty-hunter', 'consular', 'envoy', 'guardian', 'operative', 'pilot', 'scoundrel', 'scout', 'soldier', 'technician', 'vanguard'],
        at: i => (i < 6 ? [58 + 309.6 * i, 204] : [213 + 309.7 * (i - 6), 684])
    },
    ancestries: {
        w: 4235, h: 5700, cw: 910, ch: 626, names: ['droid', 'duros', 'ewok', 'gungan', 'human', 'ithorian', 'jawa', 'kel-dor', 'mirialan', 'mon-calamari', 'nautolan', 'rodian', 'sullustan', 'togruta', 'trandoshan', 'twilek', 'wookiee', 'zabrak'],
        at: i => [155 + 1015 * ((i % 4) + (i > 15 ? 1 : 0)), 493 + 938 * Math.floor(i / 4)]
    }
};
const kinds = () => (get('artpack') || '').split(',').filter(Boolean);
/** Caminho da arte no servidor, ou o proprio caminho quando nao ha troca. */
export function swap(img) {
    const m = typeof img === 'string' && RX.exec(img), k = m && kinds().find(x => x.startsWith(m[1]));
    return k ? `${DIR}/${m[1]}/${m[2]}.webp?${k.split(':')[1]}` : img;
}
export function registerArtSetting() {
    if (!game.settings.menus.has(`${MOD}.art`)) {
        class ArtMenu extends foundry.applications.api.ApplicationV2 { async render() { openArt(); return this; } }
        game.settings.registerMenu(MOD, 'art', { name: 'KH.Art.title', label: 'KH.Art.go', hint: 'KH.Art.text', icon: 'fa-solid fa-image', type: ArtMenu, restricted: true });
        game.settings.register(MOD, 'artAsked', { scope: 'world', config: false, type: Boolean, default: false });
    }
    artSetting();
}
/** Uma vez por mundo, lembra o Mestre de importar os cartazes. */
export async function remind() {
    if (!game.user.isActiveGM || !isKH() || kinds().length > 1 || get('artAsked')) return;
    const yes = await foundry.applications.api.DialogV2.confirm({ window: { title: L('Art.title') }, classes: ['kh-app'], rejectClose: false, content: `<p>${L('Art.remind')}</p>`, yes: { label: L('Art.now') }, no: { label: L('Art.later') } });
    await game.settings.set(MOD, 'artAsked', true);
    if (yes) openArt();
}
const artSetting = () => game.settings.settings.has(`${MOD}.artpack`) || game.settings.register(MOD, 'artpack', { scope: 'world', config: false, type: String, default: '', requiresReload: true });

export function install() {
    const proto = CONFIG.Item.documentClass.prototype, original = proto.__khPrep ?? proto.prepareBaseData;
    proto.__khPrep = original;
    proto.prepareBaseData = function () { original.call(this); if (isKH()) { const i = swap(this._source.img); if (i !== this._source.img) this.img = i; } };
}
/** Listas de compendio usam o indice, nao o documento. */
export function patchIndexes() {
    if (!isKH() || !kinds().length) return;
    for (const p of game.packs) if (p.collection.startsWith(`${MOD}.`)) for (const e of p.index) e.img = swap(e.img);
}

async function load(file) { const u = URL.createObjectURL(file); try { const i = new Image(); i.src = u; await i.decode(); return i; } finally { setTimeout(() => URL.revokeObjectURL(u), 5000); } }
async function mkdir(d) { try { await foundry.applications.apps.FilePicker.implementation.createDirectory('data', d); } catch (e) { if (!/EEXIST|exist/i.test(String(e.message ?? e))) throw e; } }

export async function importArt(files) {
    const FP = foundry.applications.apps.FilePicker.implementation, done = new Map(kinds().map(k => k.split(':')));
    let n = 0;
    await mkdir(DIR);
    for (const file of files) {
        const im = await load(file), r = im.naturalWidth / im.naturalHeight, kind = Object.keys(SHEETS).find(k => Math.abs(SHEETS[k].w / SHEETS[k].h - r) < 0.02);
        if (!kind) { ui.notifications.warn(L('Art.unknown', { f: file.name })); continue; }
        const s = SHEETS[kind], f = im.naturalWidth / s.w;
        await mkdir(`${DIR}/${kind}`);
        for (const [i, name] of s.names.entries()) {
            const [x, y] = s.at(i), c = document.createElement('canvas'), z = Math.min(1.5, 750 / s.cw);
            c.width = Math.round(s.cw * z); c.height = Math.round(s.ch * z);
            const g = c.getContext('2d');
            g.imageSmoothingQuality = 'high';
            g.drawImage(im, x * f, y * f, s.cw * f, s.ch * f, 0, 0, c.width, c.height);
            const blob = await new Promise(ok => c.toBlob(ok, 'image/webp', 0.9)), out = await FP.upload('data', `${DIR}/${kind}`, new File([blob], `${name}.webp`, { type: 'image/webp' }), {}, { notify: false });
            if (!out?.path && out?.status !== 'success') throw new Error(`${kind}/${name}`);
            n++;
        }
        done.set(kind, String(Date.now()));
    }
    if (n) await game.settings.set(MOD, 'artpack', [...done].map(x => x.join(':')).join(','));
    return n;
}
export async function openArt() {
    const files = await ask(L('Art.title'), `<p>${L('Art.text')}</p><input type="file" name="f" accept="image/*" multiple>`, e => [...e.f.files], L('Art.go'));
    if (!files?.length) return;
    ui.notifications.info(L('Art.wait'));
    try {
        const n = await importArt(files);
        if (!n) return;
        ui.notifications.info(L('Art.done', { n }));
        setTimeout(() => foundry.utils.debouncedReload(), 1200);
    } catch (e) { console.error(e); ui.notifications.error(L('Art.fail')); }
}
