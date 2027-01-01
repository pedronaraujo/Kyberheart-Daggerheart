/** Nave, veiculo, montaria e droide na janela "Criar Ator", em branco ou a partir de um modelo do compendio. */
import { MOD, L, path, isKH, packLang } from './const.mjs';
import { esc } from './play.mjs';

const KINDS = {
    'kh-ship': { pack: 'ships', kind: 'ship', img: 'navigation' }, 'kh-vehicle': { pack: 'vehicles', kind: 'vehicle', img: 'navigation' },
    'kh-mount': { pack: 'vehicles', kind: 'mount', img: 'hunt' }, 'kh-droid': { pack: 'droids', img: 'tech' }
};
const packOf = k => game.packs.get(`${MOD}.${KINDS[k].pack}-${packLang()}`);
const fits = (k, a) => (k === 'kh-droid' ? a.type === 'companion' : a.flags?.[MOD]?.craft?.kind === KINDS[k].kind);
async function models(k) { return (await packOf(k)?.getDocuments() ?? []).filter(a => fits(k, a)).sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang)); }

/** Tira do modelo tudo o que e dele e deixa uma base neutra para editar. */
function blank(k, o) {
    const S = o.system, img = path(`assets/art/placeholder/${KINDS[k].img}.webp`), f = o.flags[MOD];
    o.img = img;
    o.items = [];
    if (k === 'kh-droid') {
        S.evasion = 10;
        S.resources.stress = { value: 0, max: 3 };
        for (const [i, e] of Object.values(S.experiences).entries()) e.name = `${L('Create.exp')} ${i + 1}`;
        Object.assign(f.droidc, { frame: '', frameName: '', feature: '', text: '', upgrades: [], quirk: '' });
        S.attack.name = L('Create.attack');
    } else {
        const ship = f.craft.kind === 'ship', mount = f.craft.kind === 'mount';
        Object.assign(S, { tier: 1, difficulty: 11, damageThresholds: mount ? { major: 0, severe: 0 } : { major: 6, severe: 12 } });
        S.resources = { hitPoints: { value: 0, max: mount ? 0 : 4 }, stress: { value: 0, max: 3 } };
        Object.assign(f.craft, {
            scale: ship ? 1 : 0, speed: 'standard', hyper: ship ? '1' : '', seats: ship ? '' : mount ? '1' : '2', open: mount, shields: { value: 0, max: ship ? 1 : 0 },
            stations: [{ role: ship ? 'pilot' : mount ? 'rider' : 'driver', fires: !mount, crew: '' }], weapons: [], down: {}, upgrades: [], notes: ''
        });
        f.scale = f.craft.scale;
    }
    if (S.attack) S.attack.img = img;
    Object.assign(o.prototypeToken, { width: 1, height: 1 });
    o.prototypeToken.texture.src = img;
    if (o.prototypeToken.ring) o.prototypeToken.ring.enabled = true;
    return o;
}
export async function build(data) {
    const k = data.type, list = await models(k), model = list.find(a => a.id === data.khModel);
    if (!list.length) throw new Error(`${MOD} | compendio de modelos nao encontrado`);
    const src = (model ?? list[0]).toObject(), o = model ? src : blank(k, src);
    delete o._id; delete o.folder; delete o.sort; delete o.ownership;
    if (!model) delete o._stats;
    const { type, khModel, name, folder, ...rest } = data;
    return foundry.utils.mergeObject(o, { ...rest, name: name || o.name, folder: folder || null, 'prototypeToken.name': name || o.name });
}
export function installCreate(on) {
    const C = CONFIG.Actor.documentClass, create = C.__khCreate ?? C.create, dname = C.__khName ?? C.defaultName;
    C.__khCreate = create; C.__khName = dname;
    C.create = async function (data = {}, op = {}) { return create.call(this, !Array.isArray(data) && KINDS[data?.type] ? await build(data) : data, op); };
    C.defaultName = function (o = {}) { return KINDS[o.type] ? L(`Create.new.${o.type}`) : dname.call(this, o); };
    on('renderDialogV2', (app, el) => {
        el = el instanceof HTMLElement ? el : el[0];
        const sel = el.matches('.actor-create') && el.querySelector('select[name=type]');
        if (!sel || !isKH() || sel.querySelector('option[value^=kh-]')) return;
        const g = document.createElement('optgroup');
        g.label = 'Kyberheart';
        g.innerHTML = Object.keys(KINDS).map(k => `<option value="${k}">${L(`Create.${k}`)}</option>`).join('');
        sel.prepend(g);
        const row = document.createElement('div');
        row.className = 'form-group kh-model';
        row.innerHTML = `<label>${L('Create.model')}</label><div class="form-fields"><select name="khModel" disabled></select></div><p class="hint">${L('Create.hint')}</p>`;
        row.hidden = true;
        sel.closest('.form-group').after(row);
        const pick = row.querySelector('select');
        sel.addEventListener('change', async () => {
            const k = sel.value, mine = !!KINDS[k];
            row.hidden = !mine;
            pick.disabled = !mine;
            if (!mine) return app.setPosition({ height: 'auto' });
            pick.innerHTML = `<option value="">${L('Create.blank')}</option>`;
            app.setPosition({ height: 'auto' });
            const list = await models(k);
            if (sel.value === k) pick.insertAdjacentHTML('beforeend', list.map(a => `<option value="${a.id}">${esc(a.name)}</option>`).join(''));
        });
    });
}
