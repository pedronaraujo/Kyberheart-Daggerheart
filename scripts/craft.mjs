/** Naves, veiculos e montarias: ficha, postos, armas, dano com escala, sistemas criticos e reparos. */
import { MOD, L, path, isKH, get } from './const.mjs';
import { TRAITS, esc, traitName, tierDC, focusTrait, say, show, gm, setEvasive, pickPC, target, roll, outcome, payHope, d, ask, confirm, registerAct, partyTier, fear } from './play.mjs';
import { patchBonus } from './cards.mjs';
import { onCraftRoll } from './ops.mjs';
import { isLight } from './theme.mjs';
import { isForceUser } from './darkness.mjs';

export const craftOf = a => a?.getFlag?.(MOD, 'craft');
export const scaleOf = a => a?.getFlag?.(MOD, 'scale') ?? 0;
const has = (a, key) => a.items.some(i => i.getFlag(MOD, 'key') === key);
const P = `flags.${MOD}.craft`;
const save = (a, changes, evasive) => (a.isOwner ? (async () => { if (changes && Object.keys(changes).length) await a.update(changes); if (evasive !== undefined) await setEvasive(a, evasive); })() : gm('craft', { uuid: a.uuid, changes, evasive }));
export const SYSTEMS = { ship: ['engines', 'weapons', 'shields', 'sensors', 'life', 'hyperdrive'], vehicle: ['drive', 'weapons', 'controls', 'sensors'], mount: [] };
const ICON = { engines: 'fa-fire-flame-simple', drive: 'fa-gears', weapons: 'fa-crosshairs', shields: 'fa-shield-halved', sensors: 'fa-satellite-dish', life: 'fa-lungs', hyperdrive: 'fa-star', controls: 'fa-gamepad' };
const SICON = { pilot: 'fa-jet-fighter', driver: 'fa-gauge-high', rider: 'fa-horse', gunner: 'fa-crosshairs', tailgunner: 'fa-crosshairs', navigator: 'fa-compass', engineer: 'fa-wrench', comms: 'fa-tower-broadcast' };

/** acao: atributo, alvo da dificuldade, custo, se avanca perseguicoes e saltos */
const ACTIONS = {
    evasive: { t: 'agility', vs: 'target', adv: 1 }, tail: { t: 'agility', vs: 'target', adv: 1 }, shake: { t: 'agility', vs: 'target', adv: 1 },
    afterburn: { stress: 1 }, strafe: { stress: 1 }, ram: { t: 'agility', vs: 'target', adv: 1 }, slip: { t: 'agility', vs: 'tier', adv: 1 }, draw: { hope: 1 }, dock: { t: 'agility', vs: 'target', adv: 1 },
    rundown: { stress: 1, t: 'agility', vs: 'target' }, bootleg: { t: 'agility', vs: 'target', adv: 1 },
    pointdef: { hope: 1, t: 'agility', vs: 'ask', reaction: true },
    plot: { t: ['knowledge', 'instinct'], vs: 'route', adv: 1 }, scan: { t: 'instinct', vs: 'target' }, targeting: { t: 'knowledge', vs: 'target' },
    repair: { t: 'knowledge', vs: 'tier', adv: 1 }, reroute: { t: 'knowledge', vs: 'tier' }, overload: { stress: 1 },
    hail: { t: 'presence', vs: 'target' }, jam: { t: 'knowledge', vs: 'target' }, coordinate: { hope: 1 }
};
const PILOT = ['evasive', 'tail', 'shake', 'afterburn', 'strafe', 'ram', 'slip', 'draw'];
const STATION = {
    pilot: [...PILOT, 'dock'], driver: [...PILOT, 'rundown', 'bootleg'], rider: ['evasive', 'tail', 'shake', 'afterburn', 'slip', 'draw', 'rundown', 'bootleg'],
    gunner: ['pointdef'], tailgunner: ['pointdef'], navigator: ['plot', 'scan', 'targeting'], engineer: ['repair', 'reroute', 'overload'], comms: ['hail', 'jam', 'coordinate']
};
const MISSING = ['navigator', 'engineer', 'comms'];

function stationActions(actor, c, role) {
    let l = STATION[role] ?? [];
    if (c.kind !== 'ship' || c.scale < 2) l = l.filter(a => a !== 'dock');
    if (c.kind === 'vehicle') l = l.filter(a => a !== 'pointdef');
    return l;
}
async function strain(actor, n = 1) {
    const s = actor.system.resources.stress, h = actor.system.resources.hitPoints, over = Math.max(0, s.value + n - s.max), up = { 'system.resources.stress.value': Math.min(s.max, s.value + n) };
    if (over) up['system.resources.hitPoints.value'] = Math.min(h.max, h.value + over);
    return save(actor, up);
}

/** Executa a acao de um posto. */
export async function act(actor, id, { crew, improvised = false, role } = {}) {
    const c = craftOf(actor), a = ACTIONS[id], name = L(`Act.${id}.name`), foe = target();
    if (improvised && ['overload', 'coordinate'].includes(id)) return ui.notifications.warn(L('Craft.noStation'));
    const pc = await pickPC(crew);
    if (!pc) return;
    if (a.vs === 'target' && !foe && !['evasive', 'shake', 'hail'].includes(id)) return ui.notifications.warn(L('Play.noTarget'));
    if (id === 'dock' && !foe) return ui.notifications.warn(L('Play.noTarget'));
    if (id === 'repair' && !actor.system.resources.stress.value) return ui.notifications.info(L('Craft.nothing'));
    let trait = a.t, dc = null, adv = 0, mod = null;
    if (Array.isArray(trait) || (a.adv && a.t === 'agility' && has(actor, 'force-responsive') && isForceUser(pc))) {
        const list = Array.isArray(trait) ? trait : ['agility', focusTrait(pc)];
        trait = [...new Set(list)].sort((x, y) => pc.system.traits[y].value - pc.system.traits[x].value)[0];
    }
    if (a.vs === 'target') dc = foe?.system.difficulty ?? foe?.system.evasion ?? tierDC(actor.system.tier);
    if (a.vs === 'tier') dc = tierDC(actor.system.tier);
    if (a.vs === 'ask') { dc = await ask(name, `<label>${L('Craft.askResult')} <input type="number" name="n" value="14" autofocus></label>`, e => Number(e.n.value)); if (!dc) return; }
    if (a.vs === 'route') return plotJump(actor, pc, trait);
    if (a.hope && !(await payHope(pc, a.hope))) return;
    if (a.stress && !(id === 'afterburn' && has(actor, 'thruster-boost') && !c.boosted)) await strain(actor, a.stress);
    else if (id === 'afterburn' && has(actor, 'thruster-boost')) await save(actor, { [`${P}.boosted`]: true });
    if (improvised && ['scan', 'targeting', 'repair', 'reroute', 'jam'].includes(id)) adv = -1;
    if (c.down?.sensors && ['plot', 'scan', 'targeting', 'hail', 'jam'].includes(id)) adv = -1;
    if (c.down?.controls && a.adv) adv = -1;
    if (id === 'scan' && c.upgrades?.includes('sensor')) adv += 1;
    if (id === 'hail' && ['royal-yacht', 'diplomatic-vessel', 'diplomatic-cruiser'].some(k => has(actor, k))) adv += 1;
    if (id === 'slip' && has(actor, 'daredevil')) adv += 1;
    if (['evasive', 'shake'].includes(id) && has(actor, 'graceful')) adv += 1;
    if (id === 'rundown' && actor.name.match(/bantha/i)) adv += 1;
    adv = Math.sign(adv);
    if (!trait) { // sem rolagem
        if (id === 'overload') await save(actor, { [`${P}.overload`]: true });
        await say(name, `<p>${L(`Act.${id}.text`)}</p>`, { actor: pc });
        return;
    }
    const overload = c.overload && (role === 'pilot' || role === 'driver');
    if (overload) { adv = Math.min(1, adv + 1); await save(actor, { [`${P}.overload`]: false }); }
    const r = await roll(pc, trait, { dc, adv, title: `${name}: ${actor.name}`, reaction: a.reaction });
    if (!r) return;
    let extra = '';
    const mark = (k, v) => gm('mark', { uuid: foe.uuid, key: k, value: v });
    if (r.ok) {
        if (id === 'evasive') await save(actor, null, has(actor, 'folding-wings') ? 3 : 2);
        if (id === 'tail') await gm('status', { uuid: foe.uuid, status: 'vulnerable' });
        if (id === 'shake') await gm('status', { uuid: actor.uuid, status: 'vulnerable', active: false });
        if (id === 'dock') { await gm('status', { uuid: foe.uuid, status: 'restrained' }); await gm('track', { create: 'boarding' }); }
        if (id === 'repair') await save(actor, { 'system.resources.stress.value': Math.max(0, actor.system.resources.stress.value - (r.hope ? 2 : 1)) });
        if (id === 'reroute') await reroute(actor);
        if (id === 'ram' || id === 'rundown') {
            const tier = actor.system.tier, n = id === 'ram' ? pc.system.proficiency : 1, b = (id === 'ram' ? 4 : 3) + 3 * (tier - 1), total = await d(`${n}d10+${b}`, `${name}: ${esc(foe.name)}`, pc);
            extra = `<p>${L('Craft.damage', { n: total })}</p>`;
            await gm('hit', { uuid: foe.uuid, total, scale: c.scale });
            if (id === 'rundown') await gm('status', { uuid: foe.uuid, status: 'vulnerable' });
            else await gm('mark', { uuid: actor.uuid, key: 'hitPoints', value: 1 });
        }
    } else {
        if (id === 'repair') await strain(actor, 1);
        if (id === 'ram') await gm('mark', { uuid: actor.uuid, key: 'hitPoints', value: 2 });
    }
    await say(`${name}: ${outcome(r)}`, `<p>${L(`Act.${id}.${r.ok ? 'text' : 'fail'}`)}</p>${extra}`, { actor: pc });
    if (a.adv && !(id === 'dock' && r.ok)) onCraftRoll(actor, r);
}
async function reroute(actor) {
    const c = craftOf(actor), down = Object.entries(c.down ?? {}).filter(([, v]) => v).map(([k]) => k), free = c.shields.value > 0;
    const pick = !down.length ? 'slot' : await ask(L('Act.reroute.name'), `<select name="s">${free ? `<option value="slot">${L('Craft.clearShield')}</option>` : ''}${down.map(k => `<option value="${k}">${L('Craft.restore', { s: L(`Sys.${k}`) })}</option>`).join('')}</select>`, e => e.s.value);
    if (pick === 'slot') { if (!free) return; await strain(actor, 1); await save(actor, { [`${P}.shields.value`]: Math.max(0, craftOf(actor).shields.value - 1) }); }
    else if (pick) await save(actor, { [`${P}.down.${pick}`]: false });
}

/* ------------------------------------------------ hiperespaco */
const TIMES = ['hour', 'hours', 'day', 'days', 'weeks'];
export async function plotJump(actor, pc, trait = 'knowledge') {
    const c = actor ? craftOf(actor) : { hyper: '1' };
    if (c.down?.hyperdrive || (actor && actor.statuses.has('restrained'))) return ui.notifications.warn(L('Jump.cant'));
    const o = await ask(L('Jump.title'), `<label>${L('Jump.route')} <select name="r"><option value="11">${L('Jump.known')} (11)</option><option value="14">${L('Jump.uncharted')} (14)</option><option value="17">${L('Jump.dangerous')} (17)</option></select></label>
        <label>${L('Jump.course')} <select name="c"><option value="0">${L('Jump.normal')}</option><option value="1">${L('Jump.slower')}</option><option value="-1">${L('Jump.faster')}</option></select></label>
        <label>${L('Jump.trait')} <select name="t"><option value="knowledge">${traitName('knowledge')}</option><option value="instinct" ${trait === 'instinct' ? 'selected' : ''}>${traitName('instinct')}</option></select></label>`, e => ({ dc: Number(e.r.value), c: Number(e.c.value), t: e.t.value }), L('Jump.go'));
    if (!o) return;
    pc ??= await pickPC();
    if (!pc) return;
    const r = await roll(pc, o.t, { dc: o.dc, adv: o.c, title: L('Jump.title') });
    if (!r) return;
    const h = parseFloat(c.hyper) || 1;
    let i = { 11: 1, 14: 2, 17: 3 }[o.dc] + o.c + (h <= 0.5 ? -1 : h >= 3 ? 1 : 0) - (r.crit ? 1 : 0);
    i = Math.clamp(i, 0, 4);
    if (r.ok) {
        const late = h > 1 && h < 3 ? `<p>${L('Jump.class2')}</p>` : '';
        await say(`${L('Jump.title')}: ${outcome(r)}`, `<p>${L('Jump.arrive', { t: L(`Jump.t.${TIMES[i]}`) })}</p>${late}${r.fear ? `<p>${L('Jump.fear')}</p>` : ''}`, { actor: pc });
    } else {
        if (actor) await strain(actor, 1);
        await say(`${L('Jump.title')}: ${outcome(r)}`, `<p>${L(r.fear ? 'Jump.mis2' : 'Jump.mis')}</p>`, { actor: pc, buttons: [{ act: 'table', arg: { t: 'misjump' }, label: L('Jump.roll') }] });
    }
    if (actor) onCraftRoll(actor, r);
}

/* ------------------------------------------------ armas */
function weaponItem(actor, c, w, i, pc) {
    const id = foundry.utils.randomID(), pow = w.feats.includes('powerful'), fx = [], tow = w.feats.includes('tow');
    const main = tow ? null : {
        applyTo: 'hitPoints', base: false, resultBased: false, valueAlt: null, fullRestore: false, itemId: null, includeBase: false, direct: false, type: ['physical'],
        value: { custom: { enabled: pow, formula: pow ? `(@prof + 1)${w.dice}dl1 + ${w.bonus}` : '' }, multiplier: 'prof', flatMultiplier: 1, dice: w.dice, bonus: w.bonus || null }
    };
    const ion = w.feats.includes('ion') ? { stress: { value: { custom: { enabled: true, formula: '1' }, multiplier: 'flat', flatMultiplier: 1, dice: 'd6', bonus: null }, applyTo: 'stress', base: false, resultBased: false, valueAlt: null, fullRestore: false, itemId: null } } : {};
    return {
        name: w.name, type: 'feature', img: actor.img,
        system: {
            description: `<p><strong>${esc(actor.name)}</strong></p>${weaponText(c, w)}`, featureForm: 'action',
            actions: { [id]: {
                _id: id, type: 'attack', name: L('Craft.fire'), img: actor.img, systemPath: 'actions', actionType: 'action', chatDisplay: true, range: w.range, target: { type: 'any', amount: 1 }, cost: [], uses: { value: null, max: '', recovery: null, consumeOnSuccess: false },
                roll: { type: 'attack', trait: w.trait, difficulty: null, bonus: null, advState: 'neutral', diceRolling: { multiplier: 'prof', flatMultiplier: 1, dice: 'd6', compare: null, treshold: null }, useDefault: false },
                damage: { main, resources: ion }, save: { trait: null, difficulty: null, damageMod: 'none' }, effects: []
            } }
        },
        effects: fx, flags: { [MOD]: { shipWeapon: { craft: actor.uuid, i, key: w.key }, scale: c.scale, ship: c.kind === 'ship', bomber: w.feats.includes('bomber'), slow: w.feats.includes('slow'), rear: w.feats.includes('rear') } }
    };
}
const weaponText = (c, w) => w.feats.map(f => `<p>${L(`WF.${f}`)}</p>`).join('');
export async function fire(actor, i, { crew, adv = 0 } = {}) {
    const c = craftOf(actor), w = c.weapons[i];
    if (c.down?.weapons) return ui.notifications.warn(L('Craft.weaponsDown'));
    if (w.max && w.used >= w.max) return ui.notifications.warn(L('Craft.empty'));
    const pc = await pickPC(crew);
    if (!pc) return;
    const old = pc.items.filter(x => x.getFlag(MOD, 'shipWeapon')).map(x => x.id);
    if (old.length) await pc.deleteEmbeddedDocuments('Item', old);
    const [it] = await pc.createEmbeddedDocuments('Item', [weaponItem(actor, c, w, i, pc)]);
    const over = c.overload ? 1 : 0;
    it.khAdv = Math.sign(adv + over);
    if (over) await save(actor, { [`${P}.overload`]: false });
    await [...it.system.actions][0].use(new MouseEvent('click'));
}
export async function disarm(pc) {
    const ids = pc?.items.filter(x => x.getFlag(MOD, 'shipWeapon')).map(x => x.id) ?? [];
    if (ids.length && pc.isOwner) await pc.deleteEmbeddedDocuments('Item', ids);
}

/* ------------------------------------------------ dano com escala, escudos e colapsos */
const sev = (v, t) => (v <= 0 ? 0 : t.severe && v >= t.severe ? 3 : t.major && v >= t.major ? 2 : 1);
const rep = (s, t) => (s <= 0 ? 0 : s === 1 ? 1 : s === 2 ? t.major : t.severe);
/** Diferenca de patamares entre quem ataca e quem recebe. */
export function shift(from, to, { bomber = false } = {}) {
    if (from === to) return 0;
    if (to === 0) return 1;
    if (from === 0) return -9;
    if (from < to) return bomber && to === 3 ? 0 : from - to;
    return from - to;
}
export function installDamage() {
    const proto = CONFIG.Actor.documentClass.prototype, original = proto.__khTake ?? proto.takeDamage;
    proto.__khTake = original;
    proto.takeDamage = async function (args, opts = {}) {
        if (!isKH()) return original.call(this, args, opts);
        const c = craftOf(this), src = opts.actionUuid ? await fromUuid(opts.actionUuid).catch(() => null) : null;
        const main = args && ('total' in args ? args : args.main ?? args.damage), total = typeof main === 'number' ? main : main?.total;
        if (typeof total !== 'number') return original.call(this, args, opts);
        const from = opts.khScale ?? src?.item?.getFlag?.(MOD, 'scale') ?? scaleOf(src?.actor), to = scaleOf(this), known = opts.khScale !== undefined || !!src;
        if (!c && (from === to || !known)) return original.call(this, args, opts);
        const resources = args.resources ?? {};
        if (c?.kind === 'mount') return this.modifyResource([{ key: 'stress', value: 1 }]);
        const t = this.system.damageThresholds, types = Array.from(main?.options?.damageTypes ?? main?.damageTypes ?? ['physical']);
        const before = sev(total, t), by = known ? shift(from, to, { bomber: src?.item?.getFlag?.(MOD, 'bomber') }) : 0;
        let s = before ? Math.clamp(before + by, 0, 3) : 0;
        const log = by && (by === -9 || s !== before) ? [L(by === -9 ? 'Craft.tooSmall' : by > 0 ? 'Craft.scaleUp' : 'Craft.scaleDown', { a: L(`Sev.${before}`), b: L(`Sev.${s}`) })] : [];
        if (c) {
            const free = c.shields.max - c.shields.value, kind = c.kind === 'ship' ? 'shield' : 'armor';
            if (s > 0 && free > 0 && !c.down?.shields && (await confirm(this.name, L(`Craft.ask.${kind}`, { s: L(`Sev.${s}`), t: L(`Sev.${s - 1}`), n: free })))) {
                s--; await save(this, { [`${P}.shields.value`]: c.shields.value + 1 }); log.push(L(`Craft.used.${kind}`));
            }
            if (this.effects.some(e => e.getFlag(MOD, 'evasive'))) await save(this, null, 0);
            if (c.open && s === 3) log.push(L('Craft.thrown', { dc: tierDC(this.system.tier) }));
        }
        if (log.length) await say(this.name, log.map(x => `<p>${x}</p>`).join(''), { actor: this });
        return original.call(this, { main: s ? { total: rep(s, t), damageTypes: types } : null, resources }, opts);
    };
}
const wreck = actor => {
    const c = craftOf(actor), l = c.kind === 'ship' ? ['blaze', 'crash', 'risk'] : ['crash', 'risk'];
    return say(L('Wreck.title', { name: esc(actor.name) }), `<p>${L(c.kind === 'ship' ? 'Wreck.ship' : 'Wreck.vehicle')}</p>`, {
        actor, dark: true, buttons: l.filter(k => !(k === 'risk' && has(actor, 'fragile'))).map(k => ({ act: 'wreck', arg: { uuid: actor.uuid, k }, label: L(`Wreck.${k}.name`) }))
    });
};
registerAct('wreck', async ({ uuid, k }) => {
    const actor = await fromUuid(uuid), c = craftOf(actor), name = L(`Wreck.${k}.name`), kind = c.kind === 'ship' ? 'ship' : 'vehicle';
    if (k === 'blaze') return say(name, `<p>${L('Wreck.blaze.text')}</p>`, { actor, dark: true });
    const pc = await pickPC(c.stations[0]?.crew);
    if (!pc) return;
    if (k === 'crash') {
        const r = await roll(pc, 'agility', { dc: tierDC(actor.system.tier), title: name });
        if (r) await say(`${name}: ${outcome(r)}`, `<p>${L(`Wreck.crash.${r.ok ? 'ok' : 'fail'}.${kind}`)}</p>`, { actor: pc, dark: !r.ok });
        return;
    }
    const r = await new Roll('1d12[Hope] + 1d12[Fear]').evaluate(), [h, f] = r.dice.map(x => x.total);
    await show(r, name, pc);
    const res = h === f ? 'tie' : h > f ? 'ok' : 'fail', hp = actor.system.resources.hitPoints;
    if (res === 'tie') await save(actor, { 'system.resources.hitPoints.value': 0, 'system.resources.stress.value': 0 });
    if (res === 'ok') await save(actor, { 'system.resources.hitPoints.value': Math.max(0, hp.value - h) });
    await say(name, `<p>${L(`Wreck.risk.${res}${res === 'fail' ? `.${kind}` : ''}`, { n: h })}</p>`, { actor: pc, dark: res === 'fail' });
});

export function installHooks(on) {
    installDamage();
    // naves e veiculos da mesa quebram no ultimo Estresse em vez de ficarem Vulneraveis
    on('preCreateActiveEffect', e => { if (craftOf(e.parent) && e.flags?.daggerheart?.autoApplyFlagId) return false; });
    on('preUpdateActor', (a, ch, o) => { if (craftOf(a)) o.khWas = { s: a.system.resources.stress.value, h: a.system.resources.hitPoints.value }; });
    on('updateActor', async (a, ch, o) => {
        const c = craftOf(a);
        if (!c || !o.khWas || !game.user.isActiveGM) return;
        const { stress, hitPoints } = a.system.resources;
        if (c.kind !== 'mount' && hitPoints.max && hitPoints.value >= hitPoints.max && o.khWas.h < hitPoints.max) return wreck(a);
        if (stress.value >= stress.max && o.khWas.s < stress.max) {
            if (c.kind === 'mount') return say(a.name, `<p>${L('Craft.mountOut')}</p>`, { actor: a });
            const list = SYSTEMS[c.kind], n = await d(`1d${list.length}`, L(c.kind === 'ship' ? 'Craft.critical' : 'Craft.breakdown'), a), k = list[n - 1];
            await a.update({ [`${P}.down.${k}`]: true });
            await say(`${L(`Sys.${k}`)}: ${L('Craft.down')}`, `<p>${L(`SysFx.${k}`)}</p>`, { actor: a, dark: true });
        }
    });
    on('daggerheart.preUseAction', (action, config) => {
        const f = action.item?.getFlag?.(MOD, 'shipWeapon');
        if (!f || !config.roll) return;
        let adv = action.item.khAdv ?? 0;
        const foe = target();
        if (action.item.getFlag(MOD, 'slow') && scaleOf(foe) === 1) adv -= 1;
        config.roll.advantage = Math.sign(adv);
        if (config.dialog) config.dialog.configure = true;
    });
    on('daggerheart.postUseAction', async action => {
        const f = action.item?.getFlag?.(MOD, 'shipWeapon');
        if (!f) return;
        const a = await fromUuid(f.craft), c = craftOf(a), w = c?.weapons[f.i];
        if (w?.max) { const ws = foundry.utils.deepClone(c.weapons); ws[f.i].used = Math.min(w.max, (w.used ?? 0) + 1); await save(a, { [`${P}.weapons`]: ws }); }
    });
}

/* ------------------------------------------------ reparos e evolucao */
const up = (a, o) => save(a, o);
const REPAIR = {
    async patch(a) {
        const c = craftOf(a), crew = (await Promise.all(c.stations.map(x => (x.crew ? fromUuid(x.crew) : null)))).filter(Boolean), n = await d(`1d4 + ${a.system.tier + patchBonus(crew)}`, L('Fix.patch.name'), a), s = a.system.resources.stress.value, down = Object.keys(c.down ?? {}).filter(k => c.down[k]);
        const o = await ask(L('Fix.patch.name'), `<p>${L('Fix.patch.ask', { n })}</p><label>${L('Craft.stress')} <input type="number" name="s" min="0" max="${s}" value="${Math.min(n, s)}"></label><label>${L(c.kind === 'ship' ? 'Craft.shields' : 'Craft.armor')} <input type="number" name="h" min="0" max="${c.shields.value}" value="${Math.min(Math.max(0, n - s), c.shields.value)}"></label>${down.length ? `<label>${L('Fix.or')} <select name="k"><option value=""></option>${down.map(k => `<option value="${k}">${L(`Sys.${k}`)}</option>`).join('')}</select></label>` : ''}`, e => ({ s: Number(e.s.value), h: Number(e.h.value), k: e.k?.value }));
        if (!o) return;
        if (o.k) return up(a, { [`${P}.down.${o.k}`]: false });
        if (o.s + o.h > n) return ui.notifications.warn(L('Fix.patch.ask', { n }));
        await up(a, { 'system.resources.stress.value': s - o.s, [`${P}.shields.value`]: c.shields.value - o.h, ...reload(c) });
    },
    async overhaul(a) {
        const c = craftOf(a), n = await d('1d4', L('Fix.overhaul.name'), a);
        await up(a, { 'system.resources.stress.value': 0, 'system.resources.hitPoints.value': Math.max(0, a.system.resources.hitPoints.value - n), [`${P}.shields.value`]: 0, [`${P}.down`]: Object.fromEntries(Object.keys(c.down ?? {}).map(k => [k, false])), ...reload(c) });
    },
    async drydock(a) {
        const h = a.system.resources.hitPoints.value, t = a.system.tier;
        if (await confirm(L('Fix.drydock.name'), L('Fix.drydock.ask', { h, c: L(`Fix.cost.${t}`) }))) await up(a, { 'system.resources.hitPoints.value': 0 });
    },
    async reload(a) { await up(a, reload(craftOf(a))); },
    async refit(a) {
        const c = craftOf(a), t = a.system.tier;
        if (t >= 4) return ui.notifications.info(L('Fix.maxTier'));
        const o = await ask(L('Fix.refit.name'), `<p>${L('Fix.refit.ask', { t: t + 1, c: L(`Fix.refitCost.${t + 1}`) })}</p><select name="k"><option value="h">+1 ${L('Craft.hull')}</option><option value="s">+1 ${L('Craft.stress')}</option></select>`, e => e.k.value);
        if (!o) return;
        const min = { 1: { 2: [8, 16], 3: [13, 26], 4: [16, 32] }, 2: { 2: [11, 22], 3: [15, 30], 4: [20, 40] }, 3: { 4: [22, 45] } }[c.scale]?.[t + 1] ?? [0, 0], th = a.system._source?.damageThresholds ?? a.system.damageThresholds;
        const [x, y] = c.kind === 'ship' ? [3, 6] : [4, 8], ws = foundry.utils.deepClone(c.weapons);
        for (const w of ws) if (w.dice) w.bonus += 3;
        await up(a, { 'system.tier': t + 1, 'system.damageThresholds.major': Math.max(min[0], th.major + x), 'system.damageThresholds.severe': Math.max(min[1], th.severe + y), [`system.resources.${o === 'h' ? 'hitPoints' : 'stress'}.max`]: a.system.resources[o === 'h' ? 'hitPoints' : 'stress'].max + 1, [`${P}.weapons`]: ws });
    }
};
const reload = c => ({ [`${P}.weapons`]: c.weapons.map(w => (w.max ? { ...w, used: 0 } : w)), [`${P}.boosted`]: false });
const UPG = ['hull', 'shield', 'engine', 'weapon', 'sensor', 'pods', 'socket', 'hyper', 'smuggling'];
const HYPER = ['0.5', '1', '1.5', '2', '3', '4'];
async function toggleUpgrade(a, k) {
    const c = craftOf(a), on = c.upgrades.includes(k), s = on ? -1 : 1, o = { [`${P}.upgrades`]: on ? c.upgrades.filter(x => x !== k) : [...c.upgrades, k] }, r = a.system.resources;
    if (!on && c.upgrades.length >= 1 + a.system.tier && !(await confirm(L('Craft.upgrades'), L('Craft.noSlots')))) return;
    if (k === 'hull') o['system.resources.hitPoints.max'] = r.hitPoints.max + s;
    if (k === 'shield') o[`${P}.shields.max`] = c.shields.max + s;
    if (k === 'engine') o['system.difficulty'] = a._source.system.difficulty + s;
    if (k === 'weapon') {
        const DI = ['d6', 'd8', 'd10', 'd12'], ws = foundry.utils.deepClone(c.weapons);
        let i = ws.findIndex(w => w.up);
        if (!on) { const l = ws.map((w, j) => [w, j]).filter(([w]) => w.dice && w.dice !== 'd12'); if (!l.length) return ui.notifications.warn(L('Craft.nothing')); i = Number(await ask(L('Up.weapon.name'), `<select name="w">${l.map(([w, j]) => `<option value="${j}">${esc(w.name)}</option>`).join('')}</select>`, e => e.w.value)); if (!ws[i]) return; }
        if (ws[i]) { ws[i].dice = DI[Math.clamp(DI.indexOf(ws[i].dice) + s, 0, 3)]; ws[i].up = !on; o[`${P}.weapons`] = ws; }
    }
    if (k === 'hyper') { const i = HYPER.indexOf(String(c.hyper)); if (i >= 0) o[`${P}.hyper`] = HYPER[Math.clamp(i - s, 0, 5)]; }
    await a.update(o);
}

/* ------------------------------------------------ montagem: tudo o que define a nave */
const ROLES = { ship: ['pilot', 'gunner', 'tailgunner', 'navigator', 'engineer', 'comms'], vehicle: ['driver', 'gunner'], mount: ['rider'] };
const FEATS = { ship: ['ion', 'powerful', 'quick', 'splash', 'rear', 'slow', 'screen', 'bomber'], vehicle: ['ion', 'powerful', 'quick', 'splash', 'slow', 'tow'] };
const RANGES = ['melee', 'veryClose', 'close', 'far', 'veryFar'], DICE = ['d4', 'd6', 'd8', 'd10', 'd12'];
const opts = (l, v, f) => l.map(x => `<option value="${x}" ${String(x) === String(v) ? 'selected' : ''}>${f(x)}</option>`).join('');
const rangeName = r => game.i18n.localize(`DAGGERHEART.CONFIG.Range.${r}.name`);
function buildTab(a, c) {
    const s = a.system, r = s.resources, ship = c.kind === 'ship', mount = c.kind === 'mount', num = (n, l, v, x = '') => `<label>${l}<input type="number" name="${n}" value="${v}" ${x}></label>`;
    return `<h3>${L('Build.basics')}</h3><div class="edit">
            ${mount ? '' : num('system.tier', L('Craft.tier'), s.tier, 'min="1" max="4"')}${num('system.difficulty', L('Craft.evasion'), a._source.system.difficulty)}${mount ? '' : num('system.resources.hitPoints.max', L('Craft.hull'), r.hitPoints.max, 'min="1"')}${num('system.resources.stress.max', L('Craft.stress'), r.stress.max, 'min="1"')}
            ${mount ? '' : `${num(`${P}.shields.max`, L(ship ? 'Craft.shields' : 'Craft.armor'), c.shields.max, 'min="0"')}${num('system.damageThresholds.major', L('Sev.2'), s.damageThresholds.major)}${num('system.damageThresholds.severe', L('Sev.3'), s.damageThresholds.severe)}`}
            ${ship ? `<label>${L('Build.scale')}<select data-b="scale">${opts([1, 2, 3], c.scale, x => L(`Scale.${x}`))}</select></label>` : ''}
            <label>${L('Build.speed')}<select data-b="speed">${opts(['slow', 'standard', 'fast', 'blazing'], c.speed, x => L(`Speed.${x}`))}</select></label>
            ${ship ? `<label>${L('Craft.class')}<select data-b="hyper">${opts(['none', 'ring', ...HYPER], c.hyper, x => (x === 'none' ? L('Craft.noHyper') : x === 'ring' ? L('Craft.ring') : x))}</select></label>` : `<label>${L('Build.seats')}<input type="text" data-b="seats" value="${esc(c.seats)}"></label>`}
            ${c.kind === 'vehicle' ? `<label>${L('Build.body')}<select data-b="open">${opts(['', '1'], c.open ? '1' : '', x => L(x ? 'Craft.open' : 'Craft.enclosed'))}</select></label>` : ''}</div>
        ${mount ? '' : `<h3>${L('Build.stations')} <button type="button" data-add="station"><i class="fa-solid fa-plus"></i> ${L('Build.addStation')}</button></h3><div class="rows">${c.stations.map((x, i) => `<div class="brow" data-i="${i}"><select data-s="role">${opts(ROLES[c.kind], x.role, k => L(`St.${k}`))}</select><label class="ck"><input type="checkbox" data-s="fires" ${x.fires ? 'checked' : ''}> ${L('St.fires')}</label><button type="button" data-del="stations" data-tooltip="${L('Build.remove')}"><i class="fa-solid fa-trash"></i></button></div>`).join('')}</div>
        <h3>${L('Craft.weapons')} <button type="button" data-add="weapon"><i class="fa-solid fa-plus"></i> ${L('Build.addWeapon')}</button></h3><div class="rows">${c.weapons.map((w, i) => `<div class="brow wp" data-i="${i}"><input type="text" data-w2="name" value="${esc(w.name)}"><select data-w2="trait">${opts(TRAITS, w.trait, traitName)}</select><select data-w2="range">${opts(RANGES, w.range, rangeName)}</select><select data-w2="dice">${opts(DICE, w.dice, x => x)}</select><label>+<input type="number" data-w2="bonus" value="${w.bonus || 0}"></label><label data-tooltip="${L('Build.ammoTip')}">${L('Build.ammo')}<input type="number" min="0" data-w2="max" value="${w.max || 0}"></label><button type="button" data-del="weapons" data-tooltip="${L('Build.remove')}"><i class="fa-solid fa-trash"></i></button>
            <div class="fts">${FEATS[c.kind].map(k => `<label class="ck" data-tooltip="${esc(L(`WF.${k}`))}"><input type="checkbox" data-feat="${k}" ${w.feats.includes(k) ? 'checked' : ''}> ${L(`WFn.${k}`)}</label>`).join('')}</div></div>`).join('') || `<p class="none">${L('Craft.unarmed')}</p>`}</div>`}
        <h3>${L('Craft.features')} <button type="button" data-add="feature"><i class="fa-solid fa-plus"></i> ${L('Build.addFeature')}</button></h3><div class="rows">${a.items.filter(i => i.type === 'feature').map(i => `<div class="brow" data-item="${i.id}"><b>${esc(i.name)}</b><button type="button" data-edit-item="${i.id}"><i class="fa-solid fa-pen"></i></button><button type="button" data-del="item" data-tooltip="${L('Build.remove')}"><i class="fa-solid fa-trash"></i></button></div>`).join('')}</div>`;
}
function bindBuild(el, a) {
    const clone = k => foundry.utils.deepClone(craftOf(a)[k]), q = (s, ev, f) => el.querySelectorAll(s).forEach(n => n.addEventListener(ev, e => { if (ev === 'change') e.stopPropagation(); f(n); })), at = n => Number(n.closest('[data-i]').dataset.i);
    q('[data-b]', 'change', n => {
        const k = n.dataset.b, v = k === 'scale' ? Number(n.value) : k === 'open' ? !!n.value : n.value.trim(), o = { [`${P}.${k}`]: v };
        if (k === 'scale') { const z = [1, 1, 2, 4][v]; Object.assign(o, { [`flags.${MOD}.scale`]: v, 'prototypeToken.width': z, 'prototypeToken.height': z }); }
        a.update(o);
    });
    q('[data-s]', 'change', n => { const l = clone('stations'); l[at(n)][n.dataset.s] = n.type === 'checkbox' ? n.checked : n.value; a.update({ [`${P}.stations`]: l }); });
    q('[data-w2]', 'change', n => {
        const l = clone('weapons'), w = l[at(n)], k = n.dataset.w2, v = n.type === 'number' ? Math.max(0, Number(n.value) || 0) : n.value;
        if (k === 'name') { w.name = v.trim() || L('Build.weapon'); w.key = w.name.slugify({ strict: true }); }
        else if (k === 'max') { if (v) { w.max = v; w.used = Math.min(w.used ?? 0, v); } else { delete w.max; delete w.used; } }
        else w[k] = v;
        a.update({ [`${P}.weapons`]: l });
    });
    q('[data-feat]', 'change', n => { const l = clone('weapons'), w = l[at(n)]; w.feats = n.checked ? [...w.feats, n.dataset.feat] : w.feats.filter(x => x !== n.dataset.feat); a.update({ [`${P}.weapons`]: l }); });
    q('[data-add]', 'click', async n => {
        const c = craftOf(a), k = n.dataset.add;
        if (k === 'station') return a.update({ [`${P}.stations`]: [...clone('stations'), { role: 'gunner', fires: false, crew: '' }] });
        if (k === 'weapon') return a.update({ [`${P}.weapons`]: [...clone('weapons'), { name: L('Build.weapon'), key: 'weapon', trait: 'agility', range: 'far', dice: 'd8', bonus: 2, feats: [] }] });
        const [i] = await a.createEmbeddedDocuments('Item', [{ name: L('Build.feature'), type: 'feature', img: a.img }]);
        i.sheet.render({ force: true });
    });
    q('[data-del]', 'click', async n => {
        const k = n.dataset.del;
        if (k === 'item') return a.items.get(n.closest('[data-item]').dataset.item)?.delete();
        const l = clone(k), [x] = l.splice(at(n), 1);
        if (k === 'stations' && x?.crew) disarm(await fromUuid(x.crew));
        a.update({ [`${P}.${k}`]: l });
    });
}

/* ------------------------------------------------ ficha */
export function createCraftSheet() {
    const { ActorSheetV2 } = foundry.applications.sheets;
    return class KyberheartCraftSheet extends ActorSheetV2 {
        static DEFAULT_OPTIONS = {
            classes: ['kh-craft'], position: { width: 900, height: 780 }, window: { resizable: true },
            form: { submitOnChange: true, closeOnSubmit: false }, tag: 'form'
        };
        constructor(...x) {
            super(...x);
            // a janela de caracteristica do sistema conta com esta lista, que so a ficha nativa de adversario preparava
            const t = game.system.tagManager;
            t?.registerActorTags?.('adversary', this.document);
            t?.registerAllActorCategoryTags?.('adversary');
        }
        tab = 'crew';
        open = null;
        get title() { return this.document.name; }
        async _renderHTML() {
            const a = this.document, c = craftOf(a), s = a.system, r = s.resources, E = this.isEditable, ship = c.kind === 'ship', mount = c.kind === 'mount';
            const crew = await Promise.all(c.stations.map(x => (x.crew ? fromUuid(x.crew).catch(() => null) : null)));
            const pips = (k, v, m) => `<div class="pips ${k}" data-k="${k}">${Array.from({ length: m }, (_, i) => `<i class="${i < v ? 'on' : ''}" data-v="${i + 1}"></i>`).join('')}</div>`;
            const chip = (i, t, tip = '') => `<span class="chip" ${tip ? `data-tooltip="${tip}"` : ''}><i class="fa-solid ${i}"></i>${t}</span>`;
            const roles = c.stations.map(x => x.role), miss = ship ? MISSING.filter(m => !roles.includes(m)) : [];
            const btn = (id, i, imp = '') => `<button type="button" data-act="${id}" data-st="${i}" ${imp ? `data-imp="1"` : ''} data-tooltip="${esc(`<div class='kh-act-tip'><h4>${L(`Act.${id}.name`)}</h4><p>${L(`Act.${id}.rule`)}</p></div>`)}" data-tooltip-class="kh-tip">${L(`Act.${id}.name`)}${ACTIONS[id].stress ? '<em class="st">1</em>' : ''}${ACTIONS[id].hope ? '<em class="ho">1</em>' : ''}</button>`;
            const station = (x, i) => `<section class="station" data-i="${i}"><header><div class="seat" data-drop="${i}">${crew[i] ? `<img src="${crew[i].img}">` : `<i class="fa-solid ${SICON[x.role]}"></i>`}</div><div><h4>${L(`St.${x.role}`)}${x.fires ? ` <small>${L('St.fires')}</small>` : ''}</h4>
                ${E ? `<select data-crew="${i}"><option value="">${L('St.empty')}</option>${game.actors.filter(p => p.type === 'character').map(p => `<option value="${p.uuid}" ${p.uuid === x.crew ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>` : `<span>${esc(crew[i]?.name ?? L('St.empty'))}</span>`}</div></header><div class="acts">${stationActions(a, c, x.role).map(id => btn(id, i)).join('')}</div></section>`;
            const gun = c.stations.findIndex(x => x.role === 'gunner'), pil = c.stations.findIndex(x => x.fires);
            const weapon = (w, i) => `<div class="weapon"><div class="wn"><b>${esc(w.name)}</b><small>${traitName(w.trait)} · ${game.i18n.localize(`DAGGERHEART.CONFIG.Range.${w.range}.name`)}</small></div><span class="dmg">${w.dice ? `${w.dice}${w.bonus ? `+${w.bonus}` : ''}` : '—'}</span><span class="wf">${w.feats.map(f => `<i data-tooltip="${esc(L(`WF.${f}`))}">${L(`WFn.${f}`)}</i>`).join('')}</span>${w.max ? `<span class="ammo" data-w="${i}">${Array.from({ length: w.max }, (_, j) => `<i class="${j < w.max - w.used ? 'on' : ''}"></i>`).join('')}</span>` : ''}<button type="button" class="fire" data-fire="${i}" data-st="${gun >= 0 ? gun : pil}">${L('Craft.fire')}</button></div>`;
            const html = `<div class="kh-c-head" style="--art:url('${foundry.utils.getRoute ? (/^https?:/.test(a.img) ? a.img : foundry.utils.getRoute(a.img)) : a.img}')">
                <div class="ttl"><input name="name" value="${esc(a.name)}" ${E ? '' : 'disabled'}><div class="chips">${mount ? '' : chip('fa-layer-group', `${L('Craft.tier')} ${s.tier}`)}${ship ? chip('fa-up-right-and-down-left-from-center', L(`Scale.${c.scale}`), L('Scale.tip')) : ''}${chip('fa-gauge-high', L(`Speed.${c.speed}`), L(`SpeedFx.${ship ? 'ship' : 'ground'}.${c.speed}`))}${ship ? chip('fa-star', c.hyper === 'none' ? L('Craft.noHyper') : c.hyper === 'ring' ? L('Craft.ring') : `${L('Craft.class')} ${c.hyper}`) : ''}${c.seats ? chip('fa-users', c.seats) : ''}${ship || mount ? '' : chip(c.open ? 'fa-wind' : 'fa-box', L(c.open ? 'Craft.open' : 'Craft.enclosed'), L(c.open ? 'Craft.openTip' : 'Craft.enclosedTip'))}</div></div>
                <button type="button" class="pic" data-img data-tooltip="${L('Craft.image')}"><i class="fa-solid fa-image"></i></button></div>
            <div class="kh-c-stats"><div class="big"><b>${s.difficulty}</b><span>${L('Craft.evasion')}</span></div>
                <div class="tracks">${mount ? '' : `<label>${L('Craft.hull')}</label>${pips('hitPoints', r.hitPoints.value, r.hitPoints.max)}`}<label>${L('Craft.stress')}</label>${pips('stress', r.stress.value, r.stress.max)}${c.shields.max ? `<label>${L(ship ? 'Craft.shields' : 'Craft.armor')}</label>${pips('shields', c.shields.value, c.shields.max)}` : ''}</div>
                ${mount ? '' : `<div class="thr"><span>${L('Sev.1')}</span><b>${s.damageThresholds.major}</b><span>${L('Sev.2')}</span><b>${s.damageThresholds.severe}</b><span>${L('Sev.3')}</span></div>`}
                ${SYSTEMS[c.kind].length ? `<div class="systems">${SYSTEMS[c.kind].map(k => `<button type="button" data-sys="${k}" class="${c.down?.[k] ? 'down' : ''}" data-tooltip="${esc(`${L(`Sys.${k}`)}. ${c.down?.[k] ? L(`SysFx.${k}`) : L('Craft.working')}`)}"><i class="fa-solid ${ICON[k]}"></i></button>`).join('')}</div>` : ''}</div>
            <nav class="kh-c-tabs">${['crew', 'hull', 'notes', ...(E ? ['build'] : [])].map(t => `<button type="button" data-tab2="${t}" class="${this.tab === t ? 'on' : ''}">${L(`Craft.tab.${t}`)}</button>`).join('')}</nav>
            <div class="kh-c-body">
            ${this.tab === 'crew' ? `<div class="stations">${c.stations.map(station).join('')}${miss.length ? `<section class="station imp"><header><div class="seat"><i class="fa-solid fa-people-carry-box"></i></div><div><h4>${L('St.improvised')}</h4><small>${L('St.improvisedTip')}</small></div></header><div class="acts">${miss.flatMap(m => STATION[m].filter(id => !['overload', 'coordinate'].includes(id)).map(id => btn(id, 0, true))).join('')}</div></section>` : ''}</div>
                ${c.weapons.length ? `<h3>${L('Craft.weapons')}</h3><div class="weapons">${c.weapons.map(weapon).join('')}</div>` : mount ? '' : `<p class="none">${L('Craft.unarmed')}</p>`}` : ''}
            ${this.tab === 'hull' ? `<h3>${L('Craft.features')}</h3>${a.items.filter(i => i.type === 'feature').map(i => `<article class="feat" data-item="${i.id}"><b>${esc(i.name)}</b><div>${i.system.description}</div>${E ? `<button type="button" data-edit-item="${i.id}"><i class="fa-solid fa-pen"></i></button>` : ''}</article>`).join('')}
                ${ship ? `<h3>${L('Craft.upgrades')} <small>${c.upgrades.length} / ${1 + s.tier} · ${L(`Craft.upPrice.${s.tier}`)}</small></h3><div class="upg">${UPG.map(k => `<label class="${c.upgrades.includes(k) ? 'on' : ''}" data-tooltip="${esc(L(`Up.${k}.text`))}"><input type="checkbox" data-upg="${k}" ${c.upgrades.includes(k) ? 'checked' : ''} ${E ? '' : 'disabled'}>${L(`Up.${k}.name`)}</label>`).join('')}</div>` : ''}
                ${mount ? '' : `<h3>${L('Craft.repairs')}</h3><div class="fix">${['patch', 'overhaul', 'drydock', 'reload', 'refit'].map(k => `<button type="button" data-fix="${k}" ${E ? '' : 'disabled'} data-tooltip="${esc(L(`Fix.${k}.tip`))}">${L(k === 'drydock' && !ship ? 'Fix.garage' : `Fix.${k}.name`)}</button>`).join('')}</div>`}` : ''}
            ${this.tab === 'notes' ? `<textarea name="flags.${MOD}.craft.notes" placeholder="${L('Craft.notesPh')}" ${E ? '' : 'disabled'}>${esc(c.notes ?? '')}</textarea>` : ''}
            ${this.tab === 'build' ? buildTab(a, c) : ''}</div>`;
            const el = document.createElement('div');
            el.innerHTML = html;
            return el;
        }
        _replaceHTML(result, content) { const y = content.querySelector('.kh-c-body')?.scrollTop ?? 0; content.replaceChildren(...result.childNodes); const b = content.querySelector('.kh-c-body'); if (b) b.scrollTop = y; }
        async _onRender(ctx, opts) {
            await super._onRender?.(ctx, opts);
            const el = this.element, a = this.document;
            el.classList.toggle('kh-light', isLight());
            const q0 = s => el.querySelectorAll(s), q = (s, ev, f) => el.querySelectorAll(s).forEach(n => n.addEventListener(ev, e => f(n, e)));
            const c = () => craftOf(a);
            // quem ocupa um posto age mesmo sem ser dono da nave; o sistema trava o formulario inteiro
            if (!this.isEditable) q0('[data-tab2],[data-act],[data-fire]').forEach(b => (b.disabled = false));
            if (this.tab === 'build') bindBuild(el, a);
            q('[data-tab2]', 'click', n => { this.tab = n.dataset.tab2; this.render(); });
            q('[data-img]', 'click', () => this.isEditable && new (foundry.applications.apps.FilePicker.implementation)({ type: 'image', current: a.img, callback: p => a.update({ img: p, 'prototypeToken.texture.src': p }) }).render({ force: true }));
            q('.pips i', 'click', (n) => {
                if (!a.isOwner) return;
                const k = n.parentElement.dataset.k, v = Number(n.dataset.v);
                if (k === 'shields') return a.update({ [`${P}.shields.value`]: c().shields.value >= v ? v - 1 : v });
                a.update({ [`system.resources.${k}.value`]: a.system.resources[k].value >= v ? v - 1 : v });
            });
            q('[data-sys]', 'click', n => a.isOwner && a.update({ [`${P}.down.${n.dataset.sys}`]: !c().down?.[n.dataset.sys] }));
            q('[data-crew]', 'change', (n, e) => { e.stopPropagation(); this.#seat(Number(n.dataset.crew), n.value); });
            q('[data-act]', 'click', n => act(a, n.dataset.act, { crew: n.dataset.imp ? '' : c().stations[n.dataset.st]?.crew, improvised: !!n.dataset.imp, role: n.dataset.imp ? '' : c().stations[n.dataset.st]?.role }));
            q('[data-fire]', 'click', n => fire(a, Number(n.dataset.fire), { crew: c().stations[n.dataset.st]?.crew }));
            q('.ammo', 'click', n => { if (!a.isOwner) return; const ws = foundry.utils.deepClone(c().weapons), w = ws[n.dataset.w]; w.used = (w.used + 1) % (w.max + 1); a.update({ [`${P}.weapons`]: ws }); });
            q('[data-upg]', 'change', (n, e) => { e.stopPropagation(); toggleUpgrade(a, n.dataset.upg).then(() => this.render()); });
            q('[data-fix]', 'click', n => REPAIR[n.dataset.fix](a));
            q('[data-edit-item]', 'click', n => a.items.get(n.dataset.editItem)?.sheet.render({ force: true }));
            q('[data-drop]', 'dragover', (n, e) => e.preventDefault());
            q('[data-drop]', 'drop', async (n, e) => {
                e.preventDefault(); e.stopPropagation();
                const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(e), doc = data?.uuid && (await fromUuid(data.uuid));
                const pc = doc?.actor ?? doc;
                if (pc?.type === 'character') this.#seat(Number(n.dataset.drop), pc.uuid);
            });
        }
        /** Cada personagem ocupa um posto por vez. */
        async #seat(i, uuid) {
            const st = foundry.utils.deepClone(craftOf(this.document).stations), old = st[i].crew;
            if (uuid) for (const s of st) if (s.crew === uuid) s.crew = '';
            st[i].crew = uuid;
            if (old && old !== uuid) disarm(await fromUuid(old));
            await this.document.update({ [`${P}.stations`]: st });
        }
    };
}
