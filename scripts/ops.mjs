/** Painel de operacoes: contagens ligadas, Calor, esquadrao, hiperespaco, trabalhos, kyber e tabelas. Estado unico da mesa, gravado pelo Mestre. */
import { MOD, L } from './const.mjs';
import { TRAITS, esc, traitName, say, show, gm, registerOp, registerAct, pickPC, roll, outcome, ADVANCE, d, ask, confirm, payHope, party, partyTier, tierDC, fear, focusTrait, target } from './play.mjs';
import { gain, isForceUser, darkness, fallen } from './darkness.mjs';
import { attune } from './kyber.mjs';

const BLANK = { tracks: [], heat: { on: false, value: 0, pursuer: '', papers: false }, squad: { on: false, name: '', leader: '', spec: 'clone', value: 0, max: 5, used: [] }, bounties: [], debts: [] };
export const state = () => foundry.utils.mergeObject(foundry.utils.deepClone(BLANK), foundry.utils.deepClone(game.settings.get(MOD, 'ops') ?? {}));
const write = s => game.settings.set(MOD, 'ops', s);
export function registerOpsSetting() {
    if (!game.settings.settings.has(`${MOD}.ops`)) game.settings.register(MOD, 'ops', { scope: 'world', config: false, type: Object, default: BLANK, onChange: () => app?.rendered && app.render() });
}

/* ------------------------------------------------ contagens ligadas */
const SEC = { civilian: [11, 3, 6], commercial: [14, 4, 5], imperial: [17, 5, 5], secret: [20, 6, 5] };
/** [progresso, consequencia] iniciais de cada tipo */
const KIND = { chase: [6, 4], ground: [6, 4], jump: [4, 0], slice: [4, 5], hunt: [4, 4], boarding: [3, 4], custom: [4, 4] };
const KICON = { chase: 'fa-jet-fighter-up', ground: 'fa-motorcycle', jump: 'fa-star', slice: 'fa-terminal', hunt: 'fa-crosshairs', boarding: 'fa-door-open', custom: 'fa-hourglass-half' };
const newTrack = (kind, o = {}) => {
    const [a, b] = o.sec ? SEC[o.sec].slice(1) : KIND[kind];
    return { id: foundry.utils.randomID(8), kind, title: o.title || L(`Track.${kind}.name`), dc: o.dc ?? (o.sec ? SEC[o.sec][0] : tierDC(partyTier())), a: o.a ?? a, b: o.b ?? b, amax: o.a ?? a, bmax: o.b ?? b, sec: o.sec ?? '', done: [] };
};
async function advance(s, t, key, who = '') {
    const [x, y] = ADVANCE[key], a0 = t.a, b0 = t.b;
    t.a = Math.max(0, t.a - x);
    if (t.bmax) t.b = Math.max(0, t.b - y);
    await write(s);
    const line = `<p>${L(`Track.${t.kind}.a`)}: <b>${a0} → ${t.a}</b>${t.bmax ? ` · ${L(`Track.${t.kind}.b`)}: <b>${b0} → ${t.b}</b>` : ''}</p>`;
    const ends = [a0 && !t.a ? `<p class="good">${L(`Track.${t.kind}.aEnd`)}</p>` : '', b0 && !t.b && t.bmax ? `<p class="bad">${L(`Track.${t.kind}.bEnd`)}</p>` : ''].join('');
    await say(esc(t.title), `${who ? `<p>${esc(who)}: ${L(`Play.out.${key}`)}</p>` : ''}${line}${ends}`, { dark: b0 > 0 && !t.b && !!t.bmax });
}
registerOp('track', async o => {
    const s = state();
    if (o.create) { if (!s.tracks.some(t => t.kind === o.create && t.a && t.b)) { s.tracks.push(newTrack(o.create, o)); await write(s); } return; }
    const t = s.tracks.find(x => x.id === o.id);
    if (!t) return;
    if (o.lead !== undefined && !t.done.includes(o.lead)) t.done.push(o.lead);
    if (o.key) return advance(s, t, o.key, o.who);
    if (o.b) { t.b = Math.max(0, t.b + o.b); await write(s); }
});
/** Manobras, rotas e reparos feitos na ficha da nave avancam a perseguicao ou o salto em curso. */
export function onCraftRoll(craft, r) {
    const ship = craft.getFlag(MOD, 'craft')?.kind === 'ship', t = state().tracks.find(x => x.a > 0 && (!x.bmax || x.b > 0) && (ship ? ['chase', 'jump', 'boarding'] : ['ground']).includes(x.kind));
    if (t) gm('track', { id: t.id, key: r.key, who: craft.name });
}
async function trackRoll(t) {
    const pc = await pickPC();
    if (!pc) return;
    const o = await ask(t.title, `<label>${L('Ops.trait')} <select name="t">${TRAITS.map(k => { const h = L(`Track.${t.kind}.${k}`), used = t.kind === 'hunt' && t.done.includes(k); return `<option value="${k}" ${used ? 'disabled' : ''}>${traitName(k)} (${pc.system.traits[k].value >= 0 ? '+' : ''}${pc.system.traits[k].value})${h.startsWith('KH.') ? '' : `: ${h}`}</option>`; }).join('')}</select></label>
        <label>${L('Ops.dc')} <input type="number" name="d" value="${t.dc}" ${game.user.isGM ? '' : 'readonly'}></label><label>${L('Ops.adv')} <select name="v"><option value="0">–</option><option value="1">${L('Ops.advantage')}</option><option value="-1">${L('Ops.disadvantage')}</option></select></label>`, e => ({ t: e.t.value, d: Number(e.d.value), v: Number(e.v.value) }), L('Ops.roll'));
    if (!o) return;
    const r = await roll(pc, o.t, { dc: o.d, adv: o.v, title: t.title });
    if (r) await gm('track', { id: t.id, key: r.key, who: pc.name, ...(t.kind === 'hunt' ? { lead: o.t } : {}) });
}
async function buyTime(t) {
    const pc = await pickPC();
    if (!pc) return;
    const k = await ask(L('Ops.buyTime'), `<p>${L('Ops.buyTimeTip')}</p><select name="t">${TRAITS.map(k => `<option value="${k}">${traitName(k)}</option>`).join('')}</select>`, e => e.t.value, L('Ops.roll'));
    const r = k && (await roll(pc, k, { dc: t.dc, title: L('Ops.buyTime') }));
    if (r?.ok) await gm('track', { id: t.id, b: 1 });
}

/* ------------------------------------------------ Calor */
async function addHeat(n) {
    const s = state(), h = s.heat, was = h.value;
    if (n > 0 && was >= 6) { fear(1); return say(L('Heat.title'), `<p>${L('Heat.max')}</p>`, { dark: true }); }
    if (n < 0 && was >= 6 && !(await confirm(L('Heat.title'), L('Heat.locked')))) return;
    h.value = n < 0 && was >= 6 ? 3 : Math.clamp(was + n, 0, 6);
    if (n > 0 && h.papers) h.papers = false;
    await write(s);
    const cross = h.value >= 6 && was < 6 ? 'hunted' : h.value >= 3 && was < 3 ? 'wanted' : '';
    await say(`${L('Heat.title')}: ${h.value} / 6`, cross ? `<p>${L(`Heat.${cross}`)}</p>` : `<p>${L(n > 0 ? 'Heat.up' : 'Heat.down', { p: esc(h.pursuer || L('Heat.pursuer')) })}</p>`, { dark: n > 0 });
}
registerOp('heat', ({ n }) => state().heat.on && addHeat(n));
async function startSession() {
    const s = state(), n = s.heat.on ? Math.floor(s.heat.value / 2) : 0;
    s.squad.used = [];
    await write(s);
    if (n) fear(n);
    for (const b of s.debts.filter(x => x.amount)) await say(L('Jobs.debt'), `<p>${L('Jobs.debtSession', { c: esc(b.to) })}</p>`);
    await say(L('Ops.session'), `<p>${L(n ? 'Ops.sessionFear' : 'Ops.sessionCalm', { n })}</p>`);
}

/* ------------------------------------------------ esquadrao */
const SPECS = ['clone', 'rebel', 'gungan', 'ewok', 'militia', 'wing'];
registerOp('squad', async ({ use, mark, clear, pc, who }) => {
    const s = state(), q = s.squad;
    if (use && (q.used.includes(pc) || q.value >= q.max)) return;
    if (use) q.used.push(pc);
    const was = q.value;
    q.value = Math.clamp(q.value + (mark ?? 0) - (clear ?? 0), 0, q.max);
    await write(s);
    if (use) await say(`${esc(q.name || L('Squad.title'))}: ${L(use === 'spec' ? `Squad.${q.spec}.spec` : `Squad.${use}.name`)}`, `<p>${L(use === 'spec' ? `Squad.${q.spec}.text` : `Squad.${use}.text`, { n: partyTier() })}</p><p><em>${esc(who)}</em></p>`);
    if (q.value >= q.max && was < q.max) { for (const a of party()) await a.modifyResource([{ key: 'stress', value: 1 }]); await say(L('Squad.broken'), `<p>${L('Squad.brokenText')}</p>`, { dark: true }); }
});
async function order() {
    const pc = await pickPC();
    const r = pc && (await roll(pc, 'presence', { dc: tierDC(partyTier()), title: L('Squad.order') }));
    if (!r) return;
    await say(`${L('Squad.order')}: ${outcome(r)}`, `<p>${L(`Squad.out.${r.key === 'crit' ? 'sh' : r.key}`)}</p>`, { actor: pc });
    const m = { sf: 1, fh: 1, ff: 2 }[r.key];
    if (m) await gm('squad', { mark: m });
}

/* ------------------------------------------------ trabalhos */
async function inspection() {
    const pc = await pickPC();
    if (!pc) return;
    const o = await ask(L('Jobs.inspect'), `<label>${L('Ops.trait')} <select name="t">${['presence', 'finesse', 'knowledge'].map(k => `<option value="${k}">${traitName(k)}: ${L(`Jobs.in.${k}`)}</option>`).join('')}</select></label><label>${L('Ops.dc')} <input type="number" name="d" value="${tierDC(partyTier())}"></label>
        <label><input type="checkbox" name="h"> ${L('Jobs.hidden')}</label><label><input type="checkbox" name="b"> ${L('Jobs.bribe')}</label><label>${L('Jobs.cargo')} <select name="c">${['legal', 'restricted', 'illegal'].map(k => `<option value="${k}">${L(`Jobs.${k}`)}</option>`).join('')}</select></label>`, e => ({ t: e.t.value, d: Number(e.d.value), a: e.h.checked || e.b.checked, h: e.h.checked, c: e.c.value }), L('Ops.roll'));
    const r = o && (await roll(pc, o.t, { dc: o.d, adv: o.a ? 1 : 0, title: L('Jobs.inspect') }));
    if (!r) return;
    if (r.ok) return say(`${L('Jobs.inspect')}: ${outcome(r)}`, `<p>${L(r.fear ? 'Jobs.passFear' : 'Jobs.pass')}</p>`, { actor: pc });
    await say(`${L('Jobs.inspect')}: ${outcome(r)}`, `<p>${L(o.h ? 'Jobs.scan' : `Jobs.found.${o.c}`)}</p>`, { actor: pc, dark: true });
    if (!o.h && o.c === 'illegal') await gm('heat', { n: 1 });
}
async function prepare() {
    const pc = await pickPC();
    if (!pc) return;
    const k = await ask(L('Jobs.prep'), `<select name="t">${TRAITS.map(k => `<option value="${k}">${traitName(k)}: ${L(`Jobs.pr.${k}`)}</option>`).join('')}</select>`, e => e.t.value, L('Ops.roll'));
    const r = k && (await roll(pc, k, { dc: tierDC(partyTier()), title: L('Jobs.prep') }));
    if (r) await say(`${L('Jobs.prep')}: ${outcome(r)}`, `<p>${esc(L(`Jobs.pr.${k}`))}.</p><p>${L(r.ok ? (r.fear ? 'Jobs.prepFear' : 'Jobs.prepOk') : 'Jobs.prepFail')}</p>`, { actor: pc });
}

/* ------------------------------------------------ cristais kyber */
const PROJ = { attune: { dc: 13 }, heal: { dc: 15, n: 4 }, bleed: { n: 3 } };
async function startProject(kind) {
    const pc = await pickPC();
    if (!pc) return;
    const max = PROJ[kind].n ?? (isForceUser(pc) ? 3 : 6);
    await pc.setFlag(MOD, 'project', { kind, value: max, max });
}
async function workProject(pc) {
    const p = pc.getFlag(MOD, 'project');
    if (!p) return;
    let n = 1;
    if (p.kind === 'bleed') { await pc.modifyResource([{ key: 'stress', value: 2 }]); await gain(pc, L('Kyb.bleed')); }
    else {
        if (p.kind === 'heal' && (darkness(pc) || fallen(pc))) return ui.notifications.warn(L('Kyb.noLight'));
        const t = isForceUser(pc) && pc.system.traits[focusTrait(pc)].value > pc.system.traits.instinct.value ? focusTrait(pc) : 'instinct';
        const r = await roll(pc, t, { dc: PROJ[p.kind].dc, title: L(`Kyb.${p.kind}`) });
        if (!r) return;
        n = r.ok ? (r.fear ? 1 : 2) : 0;
        if (!r.ok) await pc.modifyResource([{ key: 'stress', value: 1 }]);
    }
    const v = Math.max(0, p.value - n);
    await say(L(`Kyb.${p.kind}`), `<p>${L('Kyb.left', { a: p.value, b: v })}</p>${v ? '' : `<p class="good">${L(`Kyb.${p.kind}End`)}</p>`}`, { actor: pc });
    if (v) return pc.update({ [`flags.${MOD}.project.value`]: v });
    await pc.unsetFlag(MOD, 'project');
    const sabers = pc.items.filter(i => i.getFlag(MOD, 'attuned'));
    if (p.kind === 'heal') await pc.modifyResource([{ key: 'hope', value: 2 }]);
    if (!sabers.length) return;
    const it = sabers.length === 1 ? sabers[0] : pc.items.get(await ask(L('Kyb.which'), `<select name="i">${sabers.map(i => `<option value="${i.id}">${esc(i.name)}</option>`).join('')}</select>`, e => e.i.value));
    if (!it) return;
    await attune(it, { attune: null, heal: 'white', bleed: 'red' }[p.kind]);
}

/* ------------------------------------------------ tabelas */
const TABLES = { chase: 6, ground: 6, critical: 6, breakdown: 4, misjump: 6, smuggle: 6, bounty: 6, quirk: 10 };
export async function table(t) {
    const r = await new Roll(`1d${TABLES[t]}`).evaluate();
    await show(r, L(`Tab.${t}.name`), null, { body: `<p>${L(`Tab.${t}.${r.total}`)}</p>` });
}
registerAct('table', ({ t }) => table(t));

/* ------------------------------------------------ janela */
const { ApplicationV2 } = foundry.applications.api;
export class OpsApp extends ApplicationV2 {
    static DEFAULT_OPTIONS = { id: 'kh-ops', classes: ['kh-app', 'kh-ops'], position: { width: 680, height: 660 }, window: { title: 'KH.Ops.title', icon: 'fa-solid fa-satellite', resizable: true } };
    tab = 'tracks';
    async _renderHTML() {
        const s = state(), G = game.user.isGM, el = document.createElement('div'), b = (a, t, x = '', cls = '') => `<button type="button" data-do="${a}" ${x} class="${cls}">${t}</button>`;
        const pips = (n, m, cls) => `<span class="kp ${cls}">${Array.from({ length: m }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
        const T = {
            tracks: () => `${G ? `<div class="bar"><select name="kind">${Object.keys(KIND).map(k => `<option value="${k}">${L(`Track.${k}.name`)}</option>`).join('')}</select><select name="sec" hidden>${Object.entries(SEC).map(([k, v]) => `<option value="${k}">${L(`Sec.${k}`)} (${v[0]})</option>`).join('')}</select><input name="title" placeholder="${L('Ops.trackName')}">${b('new', `<i class="fa-solid fa-plus"></i> ${L('Ops.start')}`, '', 'go')}</div>` : ''}
                ${s.tracks.length ? s.tracks.map(t => `<article class="track ${t.a && (!t.bmax || t.b) ? '' : 'over'}" data-id="${t.id}"><header><i class="fa-solid ${KICON[t.kind]}"></i><h3>${esc(t.title)}</h3>${G ? `<label>${L('Ops.dc')} <input type="number" data-f="dc" value="${t.dc}"></label>${b('del', '<i class="fa-solid fa-trash"></i>')}` : `<small>${L('Ops.dc')} ${t.dc}</small>`}</header>
                    <div class="row"><span>${L(`Track.${t.kind}.a`)}</span>${pips(t.a, t.amax, 'a')}<b>${t.a}</b>${G ? b('a-', '−') + b('a+', '+') : ''}</div>${t.bmax ? `<div class="row"><span>${L(`Track.${t.kind}.b`)}</span>${pips(t.b, t.bmax, 'b')}<b>${t.b}</b>${G ? b('b-', '−') + b('b+', '+') : ''}</div>` : ''}
                    <p class="tip">${L(`Track.${t.kind}.tip`)}</p><footer>${b('roll', `<i class="fa-solid fa-dice-d12"></i> ${L('Ops.roll')}`, '', 'go')}${t.kind === 'slice' ? b('time', L('Ops.buyTime')) : ''}${G && t.kind === 'chase' ? b('tab:chase', L('Ops.complication')) : ''}${G && t.kind === 'ground' ? b('tab:ground', L('Ops.complication')) : ''}${G && t.kind === 'hunt' ? b('tab:bounty', L('Ops.complication')) : ''}${['chase', 'jump'].includes(t.kind) && t.a <= 2 && t.a > 0 ? b('tab:misjump', L('Ops.blind')) : ''}</footer></article>`).join('') : `<p class="none">${L('Ops.noTracks')}</p>`}`,
            heat: () => (G || s.heat.on ? `${G ? `<label class="sw"><input type="checkbox" data-h="on" ${s.heat.on ? 'checked' : ''}> ${L('Heat.use')}</label>` : ''}${s.heat.on ? `<div class="heat">${Array.from({ length: 6 }, (_, i) => `<i class="${i < s.heat.value ? 'on' : ''} ${i === 2 ? 'w' : i === 5 ? 'h' : ''}"></i>`).join('')}<b>${s.heat.value}</b></div><p><b>${L(s.heat.value >= 6 ? 'Heat.huntedN' : s.heat.value >= 3 ? 'Heat.wantedN' : 'Heat.coolN')}</b> ${L(s.heat.value >= 6 ? 'Heat.hunted' : s.heat.value >= 3 ? 'Heat.wanted' : 'Heat.cool')}</p>
                ${G ? `<label>${L('Heat.pursuer')} <input data-h="pursuer" value="${esc(s.heat.pursuer)}" placeholder="${L('Heat.pursuerPh')}"></label><div class="grid">${b('heat:1', L('Heat.g1'))}${b('heat:2', L('Heat.g2'))}${b('heat:-1', L('Heat.l1'))}${b('heat:-2', L('Heat.l2'))}</div><label class="sw"><input type="checkbox" data-h="papers" ${s.heat.papers ? 'checked' : ''}> ${L('Heat.papers')}</label>${b('session', `<i class="fa-solid fa-play"></i> ${L('Ops.session')}`, `data-tooltip="${L('Ops.sessionTip')}"`, 'go')}<details><summary>${L('Heat.when')}</summary>${L('Heat.whenText')}</details>` : `<p>${L('Heat.pursuer')}: ${esc(s.heat.pursuer)}</p>`}` : ''}` : `<p class="none">${L('Heat.off')}</p>`),
            squad: () => { const q = s.squad; return G || q.on ? `${G ? `<label class="sw"><input type="checkbox" data-q="on" ${q.on ? 'checked' : ''}> ${L('Squad.use')}</label>` : ''}${q.on ? `${G ? `<div class="bar"><input data-q="name" value="${esc(q.name)}" placeholder="${L('Squad.name')}"><input data-q="leader" value="${esc(q.leader)}" placeholder="${L('Squad.leader')}"><select data-q="spec">${SPECS.map(k => `<option value="${k}" ${k === q.spec ? 'selected' : ''}>${L(`Squad.${k}.name`)}</option>`).join('')}</select><input type="number" data-q="max" value="${q.max}" data-tooltip="${L('Squad.maxTip')}"></div>` : `<h3>${esc(q.name)} <small>${esc(q.leader)}</small></h3>`}<div class="row">${pips(q.max - q.value, q.max, 'a')}<b>${q.max - q.value} / ${q.max}</b>${G ? b('sq+', '−') + b('sq-', '+') : ''}</div><p class="tip">${L('Squad.tip')}</p><div class="grid">${['cover', 'hit', 'lead', 'spec'].map(k => `<button type="button" data-do="call:${k}" data-tooltip="${esc(L(k === 'spec' ? `Squad.${q.spec}.text` : `Squad.${k}.text`, { n: partyTier() }))}">${L(k === 'spec' ? `Squad.${q.spec}.spec` : `Squad.${k}.name`)}</button>`).join('')}</div><div class="grid">${b('order', L('Squad.order'), `data-tooltip="${L('Squad.orderTip')}"`, 'go')}${G ? b('sqrest', L('Squad.short')) + b('sqlong', L('Squad.long')) + b('sqscene', L('Squad.scene')) : ''}</div>` : ''}` : `<p class="none">${L('Squad.off')}</p>`; },
            jump: () => `<p>${L('Jump.intro')}</p>${b('jump', `<i class="fa-solid fa-star"></i> ${L('Jump.title')}`, '', 'go')}<table><tr><th>${L('Jump.route')}</th><th>${L('Ops.dc')}</th><th>${L('Jump.time')}</th></tr><tr><td>${L('Jump.known')}</td><td>11</td><td>${L('Jump.t.hours')}</td></tr><tr><td>${L('Jump.uncharted')}</td><td>14</td><td>${L('Jump.t.day')}</td></tr><tr><td>${L('Jump.dangerous')}</td><td>17</td><td>${L('Jump.t.days')}</td></tr></table><p class="tip">${L('Jump.tip')}</p><div class="grid">${G ? b('quick:jump', L('Track.jump.name')) : ''}${b('tab:misjump', L('Tab.misjump.name'))}</div><details><summary>${L('Jump.vacuum')}</summary><p>${L('Jump.vacuumText')}</p></details>`,
            jobs: () => `<h3>${L('Jobs.smuggling')}</h3><div class="grid">${b('prep', L('Jobs.prep'), `data-tooltip="${L('Jobs.prepTip')}"`)}${b('inspect', L('Jobs.inspect'), `data-tooltip="${L('Jobs.inspectTip')}"`)}${G ? b('tab:smuggle', L('Ops.complication')) : ''}</div>
                <h3>${L('Jobs.bounties')}</h3>${s.bounties.map((x, i) => `<div class="job" data-i="${i}"><b>${esc(x.name)}</b><span>${L('Craft.tier')} ${x.tier} · ${L(`Jobs.terms.${x.terms}`)}</span><span>${esc(x.reward)}</span>${G ? b('hunt', L('Track.hunt.name')) + b('bdel', '<i class="fa-solid fa-trash"></i>') : ''}</div>`).join('') || `<p class="none">${L('Jobs.noBounties')}</p>`}${G ? `<div class="bar"><input name="bn" placeholder="${L('Jobs.target')}"><select name="bt">${[1, 2, 3, 4].map(n => `<option value="${n}">${L('Craft.tier')} ${n}</option>`).join('')}</select><select name="bk">${['alive', 'either', 'dead'].map(k => `<option value="${k}">${L(`Jobs.terms.${k}`)}</option>`).join('')}</select><input name="br" placeholder="${L('Jobs.reward')}">${b('badd', '<i class="fa-solid fa-plus"></i>', '', 'go')}</div>` : ''}
                <h3>${L('Jobs.debts')}</h3>${s.debts.map((x, i) => `<div class="job" data-i="${i}"><b>${esc(x.to)}</b><span>${esc(x.amount)}</span><span>${esc(x.due)}</span>${G ? b('ddel', L('Jobs.paid')) : ''}</div>`).join('') || `<p class="none">${L('Jobs.noDebts')}</p>`}${G ? `<div class="bar"><input name="dt" placeholder="${L('Jobs.creditor')}"><input name="da" placeholder="${L('Jobs.amount')}"><input name="dd" placeholder="${L('Jobs.due')}">${b('dadd', '<i class="fa-solid fa-plus"></i>', '', 'go')}</div>` : ''}`,
            kyber: () => { const l = game.actors.filter(a => a.type === 'character' && a.isOwner && a.getFlag(MOD, 'project')); return `<p>${L('Kyb.intro')}</p>${l.map(a => { const p = a.getFlag(MOD, 'project'); return `<article class="track" data-pc="${a.id}"><header><i class="fa-solid fa-gem"></i><h3>${esc(a.name)}: ${L(`Kyb.${p.kind}`)}</h3>${b('pdel', '<i class="fa-solid fa-trash"></i>')}</header><div class="row">${pips(p.value, p.max, 'a')}<b>${p.value}</b></div><footer>${b('work', `<i class="fa-solid fa-hand-sparkles"></i> ${L('Kyb.work')}`, '', 'go')}</footer></article>`; }).join('')}<div class="grid">${['attune', 'heal', 'bleed'].map(k => b(`proj:${k}`, L(`Kyb.${k}`), `data-tooltip="${esc(L(`Kyb.${k}Tip`))}"`)).join('')}</div><details><summary>${L('Kyb.build')}</summary><p>${L('Kyb.buildText')}</p></details>`; },
            tables: () => `<div class="grid">${Object.keys(TABLES).map(k => b(`tab:${k}`, `<i class="fa-solid fa-dice"></i> ${L(`Tab.${k}.name`)}`)).join('')}</div>`
        };
        const tabs = Object.keys(T).filter(k => G || k !== 'tables');
        el.innerHTML = `<nav>${tabs.map(t => `<button type="button" data-t="${t}" class="${t === this.tab ? 'on' : ''}">${L(`Ops.tab.${t}`)}</button>`).join('')}</nav><div class="ops-body">${T[this.tab]()}</div>`;
        return el;
    }
    _replaceHTML(r, c) { const y = c.querySelector('.ops-body')?.scrollTop ?? 0; c.replaceChildren(...r.childNodes); const b = c.querySelector('.ops-body'); if (b) b.scrollTop = y; }
    _onRender() {
        const el = this.element, v = n => el.querySelector(`[name=${n}]`)?.value.trim() ?? '';
        el.querySelectorAll('[data-t]').forEach(n => n.addEventListener('click', () => { this.tab = n.dataset.t; this.render(); }));
        const kind = el.querySelector('[name=kind]');
        kind?.addEventListener('change', () => (el.querySelector('[name=sec]').hidden = kind.value !== 'slice'));
        el.querySelectorAll('[data-h],[data-q]').forEach(n => n.addEventListener('change', async () => {
            const s = state(), k = n.dataset.h ?? n.dataset.q, o = n.dataset.h ? s.heat : s.squad;
            o[k] = n.type === 'checkbox' ? n.checked : n.type === 'number' ? Number(n.value) : n.value;
            if (k === 'on' && n.dataset.q && n.checked) { s.squad.max = Math.max(1, party().length) + partyTier(); s.squad.value = 0; }
            await write(s); this.render();
        }));
        el.querySelectorAll('[data-f=dc]').forEach(n => n.addEventListener('change', async () => { const s = state(); s.tracks.find(t => t.id === n.closest('[data-id]').dataset.id).dc = Number(n.value); await write(s); }));
        el.querySelectorAll('[data-do]').forEach(n => n.addEventListener('click', () => this.#do(n.dataset.do, n, v)));
    }
    async #do(a, n, v) {
        const s = state(), id = n.closest('[data-id]')?.dataset.id, t = s.tracks.find(x => x.id === id), i = Number(n.closest('[data-i]')?.dataset.i), [k, arg] = a.split(':');
        const put = async () => { await write(s); this.render(); };
        switch (k) {
            case 'new': { const kd = v('kind'); s.tracks.push(newTrack(kd, { title: v('title'), sec: kd === 'slice' ? v('sec') : '' })); return put(); }
            case 'quick': s.tracks.push(newTrack(arg)); this.tab = 'tracks'; return put();
            case 'del': s.tracks = s.tracks.filter(x => x.id !== id); return put();
            case 'a-': case 'a+': case 'b-': case 'b+': { const f = k[0], x = k[1] === '+' ? 1 : -1; t[f] = Math.max(0, t[f] + x); t[`${f}max`] = Math.max(t[`${f}max`], t[f]); return put(); }
            case 'roll': return trackRoll(t);
            case 'time': return buyTime(t);
            case 'tab': return table(arg);
            case 'heat': return addHeat(Number(arg));
            case 'session': return startSession();
            case 'call': { const pc = await pickPC(); if (!pc) return; if (s.squad.used.includes(pc.id)) return ui.notifications.warn(L('Squad.usedUp')); if (s.squad.value >= s.squad.max) return ui.notifications.warn(L('Squad.broken')); return gm('squad', { use: arg, mark: 1, pc: pc.id, who: pc.name }); }
            case 'order': return order();
            case 'sq+': return gm('squad', { mark: 1 });
            case 'sq-': case 'sqrest': return gm('squad', { clear: 1 });
            case 'sqlong': return gm('squad', { clear: 99 });
            case 'sqscene': s.squad.used = []; return put();
            case 'jump': { const { plotJump } = await import('./craft.mjs'); return plotJump(null, null); }
            case 'prep': return prepare();
            case 'inspect': return inspection();
            case 'badd': if (!v('bn')) return; s.bounties.push({ name: v('bn'), tier: Number(v('bt')), terms: v('bk'), reward: v('br') || L(`Jobs.pay.${v('bt')}`) }); return put();
            case 'bdel': s.bounties.splice(i, 1); return put();
            case 'hunt': { const b = s.bounties[i], pro = await confirm(b.name, L('Jobs.pro')); s.tracks.push(newTrack('hunt', { title: b.name, a: pro ? 6 : 4, dc: tierDC(b.tier) })); this.tab = 'tracks'; return put(); }
            case 'dadd': if (!v('dt')) return; s.debts.push({ to: v('dt'), amount: v('da'), due: v('dd') }); return put();
            case 'ddel': s.debts.splice(i, 1); return put();
            case 'proj': await startProject(arg); return this.render();
            case 'work': await workProject(game.actors.get(n.closest('[data-pc]').dataset.pc)); return this.render();
            case 'pdel': await game.actors.get(n.closest('[data-pc]').dataset.pc).unsetFlag(MOD, 'project'); return this.render();
        }
    }
}
let app;
export const openOps = tab => { app ??= new OpsApp(); if (typeof tab === 'string') app.tab = tab; return app.render({ force: true }); };
/** Golpe sem item (abalroar, atropelar): o Mestre aplica o dano com a escala certa. */
registerOp('hit', async ({ uuid, total, scale }) => { const a = await fromUuid(uuid); await (a?.actor ?? a)?.takeDamage({ main: { total, damageTypes: ['physical'] }, resources: {} }, { khScale: scale }); });
