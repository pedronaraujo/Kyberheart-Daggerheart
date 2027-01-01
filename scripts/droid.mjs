/** Companheiros droides: a ficha de companheiro do sistema com modelo, melhorias, peculiaridade e manutencao. */
import { MOD, L, path, get } from './const.mjs';
import { isLight } from './theme.mjs';
import { esc, d, say, ask, confirm, pickPC, payHope } from './play.mjs';

const UPG = { resilient: 3, evasive: 1, vicious: 3, armored: 1, programming: 3, partner: 1, maintenance: 1, emergency: 1, sensors: 1, tool: 1, utility: 1, medical: 1, thrusters: 1, deflector: 1, guardian: 1, intimidation: 1, loyalty: 1 };
const DICE = ['d4', 'd6', 'd8', 'd10', 'd12'], RANGE = ['melee', 'veryClose', 'close', 'far', 'veryFar'];
const P = `flags.${MOD}.droidc`;
const data = a => ({ upgrades: [], quirk: '', used: false, ...(a.getFlag(MOD, 'droidc') ?? {}) });

async function upgrade(a, k, add) {
    const c = data(a), src = a._source.system, l = [...c.upgrades], o = {}, s = add ? 1 : -1;
    if (add) l.push(k); else l.splice(l.lastIndexOf(k), 1);
    o[`${P}.upgrades`] = l;
    if (k === 'resilient') o['system.resources.stress.max'] = a.system.resources.stress.max + s;
    if (k === 'evasive') o['system.evasion'] = src.evasion + 2 * s;
    if (k === 'vicious') {
        const v = c.vicious ?? [], w = add ? await ask(L('Droid.up.vicious.name'), `<select name="v"><option value="die">${L('Droid.die')}</option><option value="range">${L('Droid.range')}</option></select>`, e => e.v.value) : v.at(-1);
        if (!w) return;
        if (w === 'die') o['system.attack.damage.main.value.dice'] = DICE[Math.clamp(DICE.indexOf(src.attack.damage.main.value.dice) + s, 0, 4)];
        else o['system.attack.range'] = RANGE[Math.clamp(RANGE.indexOf(src.attack.range) + s, 0, 4)];
        o[`${P}.vicious`] = add ? [...v, w] : v.slice(0, -1);
    }
    if (k === 'programming') {
        const v = c.programmed ?? [], ex = src.experiences, w = add ? await ask(L('Droid.up.programming.name'), `<select name="v">${Object.entries(ex).map(([i, e]) => `<option value="${i}">${esc(e.name)} +${e.value}</option>`).join('')}</select>`, e => e.v.value) : v.at(-1);
        if (!w || !ex[w]) return;
        o[`system.experiences.${w}.value`] = ex[w].value + s;
        o[`${P}.programmed`] = add ? [...v, w] : v.slice(0, -1);
    }
    await a.update(o);
}
async function link(a, uuid) {
    const old = a.system.partner, pc = uuid ? await fromUuid(uuid) : null;
    if (old && old.uuid !== uuid && old.isOwner) await old.update({ 'system.companion': null });
    await a.update({ 'system.partner': uuid || null });
    if (pc?.isOwner) await pc.update({ 'system.companion': a.uuid });
}
const DO = {
    async repair(a) {
        const st = a.system.resources.stress, long = await ask(L('Droid.repair'), `<select name="r"><option value="0">${L('Droid.short')}</option><option value="1">${L('Droid.long')}</option></select>`, e => e.r.value);
        if (long === undefined || long === null) return;
        const n = Number(long) ? st.max : await d(`1d4 + ${a.system.partner?.system.tier ?? 1}`, L('Droid.repair'), a);
        await a.update({ 'system.resources.stress.value': Math.max(0, st.value - n), ...(Number(long) ? { [`${P}.used`]: false } : {}) });
        if (st.value >= st.max) await say(a.name, `<p>${L('Droid.online')}</p>`, { actor: a });
    },
    async alone(a) { if (data(a).used) return (await confirm(a.name, L('Droid.usedUp'))) ? DO.rest(a) : null; await a.update({ [`${P}.used`]: true }); await say(`${esc(a.name)}: ${L('Droid.alone')}`, `<p>${L('Droid.aloneText')}</p>`, { actor: a }); },
    async help(a) {
        const pc = a.system.partner?.isOwner ? a.system.partner : await pickPC();
        if (!pc || !(await payHope(pc, 1))) return;
        const die = await ask(L('Droid.help'), `<p><b>${esc(data(a).feature ?? '')}</b> ${esc(data(a).text ?? '')}</p><select name="d"><option value="d6">d6</option><option value="d8">${L('Droid.helpFrame')}</option></select>`, e => e.d.value);
        if (die) await d(`1${die}`, `${esc(a.name)}: ${L('Droid.help')}`, a);
    },
    async quirk(a) { const n = await d('1d10', L('Tab.quirk.name'), a); await a.update({ [`${P}.quirk`]: String(n) }); },
    async trouble(a) { const pc = a.system.partner; if (!pc) return ui.notifications.warn(L('Droid.noPartner')); await pc.modifyResource([{ key: 'hope', value: 1 }]); await say(a.name, `<p>${L('Droid.trouble')}</p>`, { actor: a }); },
    async rest(a) { await a.update({ [`${P}.used`]: false }); }
};
export function createDroidSheet() {
    const Base = game.system.api.applications.sheets.actors.Companion;
    return class KyberheartDroidSheet extends Base {
        static DEFAULT_OPTIONS = { classes: ['kh-npc', 'kh-droid'], position: { width: 460, height: 780 }, window: { resizable: true } };
        async _onRender(ctx, opts) {
            await super._onRender(ctx, opts);
            skin(this);
            const a = this.document, c = data(a), E = this.isEditable, host = this.element.querySelector('.window-content');
            host.querySelector('.kh-droid-panel')?.remove();
            const off = a.system.resources.stress.value >= a.system.resources.stress.max, n = k => c.upgrades.filter(x => x === k).length, el = document.createElement('section');
            el.className = 'kh-droid-panel';
            el.innerHTML = `${off ? `<p class="off">${L('Droid.offline')}</p>` : ''}
                <label>${L('Droid.partner')} <select data-partner ${E ? '' : 'disabled'}><option value="">–</option>${game.actors.filter(p => p.type === 'character').map(p => `<option value="${p.uuid}" ${a.system.partner?.uuid === p.uuid ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
                ${c.feature ? `<article><h4>${esc(c.feature)}</h4><p>${esc(c.text)}</p></article>` : ''}
                <div class="grid">${['alone', 'help', 'repair', 'trouble'].map(k => `<button type="button" data-dd="${k}" ${k === 'alone' && c.used ? 'class="used"' : ''} data-tooltip="${esc(L(`Droid.${k}Tip`))}">${L(`Droid.${k === 'trouble' ? 'troubleBtn' : k}`)}</button>`).join('')}</div>
                <h4>${L('Tab.quirk.name')} ${E ? `<button type="button" data-dd="quirk"><i class="fa-solid fa-dice-d10"></i></button>` : ''}</h4><select data-quirk ${E ? '' : 'disabled'}><option value="">–</option>${Array.from({ length: 10 }, (_, i) => `<option value="${i + 1}" ${c.quirk === String(i + 1) ? 'selected' : ''}>${esc(L(`Tab.quirk.${i + 1}`))}</option>`).join('')}</select>
                <h4>${L('Droid.upgrades')} <small>${c.upgrades.length}</small></h4><div class="ups">${Object.entries(UPG).map(([k, m]) => `<div class="${n(k) ? 'on' : ''}" data-tooltip="${esc(L(`Droid.up.${k}.text`))}"><span>${L(`Droid.up.${k}.name`)}</span>${Array.from({ length: m }, (_, i) => `<input type="checkbox" data-up="${k}" data-i="${i}" ${i < n(k) ? 'checked' : ''} ${E ? '' : 'disabled'}>`).join('')}</div>`).join('')}</div>`;
            (host.querySelector('.tab.details, [data-application-part=details]') ?? host).append(el);
            const stop = f => e => { e.stopPropagation(); f(e.target); };
            el.querySelector('[data-partner]').addEventListener('change', stop(t => link(a, t.value)));
            el.querySelector('[data-quirk]').addEventListener('change', stop(t => a.update({ [`${P}.quirk`]: t.value })));
            el.querySelectorAll('[data-dd]').forEach(b => b.addEventListener('click', () => DO[b.dataset.dd](a)));
            el.querySelectorAll('[data-up]').forEach(b => b.addEventListener('change', stop(t => upgrade(a, t.dataset.up, t.checked).then(() => this.render()))));
        }
    };
}
/** Pele comum das fichas de adversario, ambiente e droide. */
export function skin(app) {
    const el = app.element, a = app.document, img = a.img && !a.img.startsWith('systems/') ? a.img : path('assets/art/ui/sheet-cover.webp');
    el.classList.toggle('kh-light', isLight());
    el.style.setProperty('--kh-art', `url("${/^(https?:|data:|blob:)/.test(img) ? img : foundry.utils.getRoute(img)}")`);
}
export function createNpcSheets() {
    const S = game.system.api.applications.sheets.actors;
    const mk = Base => class extends Base { static DEFAULT_OPTIONS = { classes: ['kh-npc'] }; async _onRender(c, o) { await super._onRender(c, o); skin(this); } };
    const KyberheartAdversarySheet = (c => { Object.defineProperty(c, 'name', { value: 'KyberheartAdversarySheet' }); return c; })(mk(S.Adversary));
    const KyberheartEnvironmentSheet = (c => { Object.defineProperty(c, 'name', { value: 'KyberheartEnvironmentSheet' }); return c; })(mk(S.Environment));
    return { KyberheartAdversarySheet, KyberheartEnvironmentSheet };
}
