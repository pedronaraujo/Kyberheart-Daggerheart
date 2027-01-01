/** Pecas comuns das fichas de nave, dos droides e do painel de operacoes: rolagens, cartoes e acoes pelo Mestre. */
import { MOD, L } from './const.mjs';

export const TRAITS = ['agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge'];
export const esc = s => foundry.utils.escapeHTML(String(s ?? ''));
export const traitName = t => game.i18n.localize(`DAGGERHEART.CONFIG.Traits.${t}.name`);
export const tierDC = t => ({ 1: 11, 2: 14, 3: 17, 4: 20 })[t] ?? 11;
export const party = () => game.actors.filter(a => a.type === 'character' && a.hasPlayerOwner);
export const partyTier = () => Math.max(1, ...party().map(a => a.system.tier ?? 1));
export const focusTrait = a => a.items.find(i => i.type === 'subclass')?.system.spellcastingTrait ?? 'instinct';
export const fear = n => n > 0 && ui.resources?.updateFear?.(ui.resources.currentFear + n);

export const say = (title, body = '', { actor, dark, buttons = [], flags = {} } = {}) => ChatMessage.create({
    speaker: actor ? ChatMessage.getSpeaker({ actor }) : { alias: 'Kyberheart' },
    content: `<div class="kh-card${dark ? ' dark' : ''}"><h3>${title}</h3>${body ? `<div class="body">${body}</div>` : ''}${buttons.length ? `<div class="kh-btns">${buttons.map(b => `<button type="button" data-kh-act="${b.act}" data-kh-arg='${esc(JSON.stringify(b.arg ?? {}))}'>${b.label}</button>`).join('')}</div>` : ''}</div>`,
    flags: { [MOD]: flags }
});

/** Operacoes que so o Mestre pode gravar; o jogador pede por socket e o Mestre ativo executa. */
const OPS = {
    async status({ uuid, status, active = true }) { const a = await fromUuid(uuid); await (a?.actor ?? a)?.toggleStatusEffect(status, { active }); },
    async craft({ uuid, changes, evasive }) {
        const a = await fromUuid(uuid);
        if (!a?.getFlag(MOD, 'craft')) return;
        const ok = Object.fromEntries(Object.entries(changes ?? {}).filter(([k]) => k.startsWith('system.resources.') || k.startsWith(`flags.${MOD}.craft`)));
        if (Object.keys(ok).length) await a.update(ok);
        if (evasive !== undefined) await setEvasive(a, evasive);
    },
    async mark({ uuid, key, value }) { const a = await fromUuid(uuid); await (a?.actor ?? a)?.modifyResource([{ key, value }]); }
};
export const registerOp = (k, f) => (OPS[k] = f);
export async function gm(op, data) {
    if (game.user.isGM) return OPS[op](data);
    if (!game.users.activeGM) return ui.notifications.warn(L('Play.noGM'));
    game.socket.emit(`module.${MOD}`, { type: 'op', op, data, user: game.user.id });
}
export const onSocketOp = d => { if (game.user.isActiveGM && OPS[d.op]) OPS[d.op]({ ...d.data, _user: d.user }); };

export async function setEvasive(craft, bonus) {
    const old = craft.effects.filter(e => e.getFlag(MOD, 'evasive')).map(e => e.id);
    if (old.length) await craft.deleteEmbeddedDocuments('ActiveEffect', old);
    if (bonus) await craft.createEmbeddedDocuments('ActiveEffect', [{
        name: L('Act.evasive.name'), img: 'icons/svg/wing.svg', type: 'base',
        system: { changes: [{ key: 'system.difficulty', type: 'add', value: bonus, priority: null, phase: 'initial' }], duration: { type: 'scene', description: '' } }, flags: { [MOD]: { evasive: true } }
    }]);
}

/** Quem age: o personagem do posto, o do jogador ou um escolhido pelo Mestre. */
export async function pickPC(uuid) {
    const crew = uuid ? await fromUuid(uuid) : null;
    if (crew?.isOwner && crew.type === 'character') return crew;
    if (!game.user.isGM && game.user.character) return game.user.character;
    const ctl = canvas.tokens?.controlled.find(t => t.actor?.type === 'character')?.actor;
    if (ctl) return ctl;
    const list = (game.user.isGM ? game.actors.filter(a => a.type === 'character') : game.actors.filter(a => a.type === 'character' && a.isOwner));
    if (!list.length) { ui.notifications.warn(L('Play.noPC')); return null; }
    if (list.length === 1) return list[0];
    const id = await foundry.applications.api.DialogV2.prompt({
        window: { title: L('Play.who') }, classes: ['kh-app'], rejectClose: false,
        content: `<select name="a" autofocus>${list.map(a => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select>`,
        ok: { label: L('Play.ok'), callback: (e, b) => b.form.elements.a.value }
    });
    return id ? game.actors.get(id) : null;
}
export const target = () => [...game.user.targets][0]?.actor ?? null;

/** Rolagem de dualidade do personagem. Devolve null se cancelada. */
export async function roll(pc, trait, { dc = null, adv = 0, title = '', reaction = false } = {}) {
    const cfg = await pc.rollTrait(trait, { headerTitle: title || traitName(trait), title, actionType: reaction ? 'reaction' : 'action', roll: { type: 'trait', trait, difficulty: dc, advantage: adv } });
    const r = cfg?.evaluated;
    if (!r || r.total === undefined) return null;
    const ok = r.isCritical || dc === null || r.total >= dc;
    return { total: r.total, crit: !!r.isCritical, hope: !!r.withHope || !!r.isCritical, fear: !!r.withFear && !r.isCritical, ok, key: r.isCritical ? 'crit' : `${ok ? 's' : 'f'}${r.withFear ? 'f' : 'h'}` };
}
/** Tabela de contagens dinamicas: quanto anda o progresso e a consequencia. */
export const ADVANCE = { crit: [3, 0], sh: [2, 0], sf: [1, 1], fh: [0, 2], ff: [0, 3] };
export const outcome = r => L(`Play.out.${r.key}`);

/** Gasta Esperanca do personagem. */
export async function payHope(pc, n = 1) {
    if (pc.system.resources.hope.value < n) { ui.notifications.warn(L('Play.noHope')); return false; }
    await pc.modifyResource([{ key: 'hope', value: -n }]);
    return true;
}
export async function show(r, flavor, actor, { body = '', ...extra } = {}) {
    if (game.dice3d) await game.dice3d.showForRoll(r, game.user, true);
    await say(flavor, `<p class="kh-roll"><span>${esc(r.formula)}</span><b>${r.total}</b></p>${body}`, { actor, ...extra });
    return r.total;
}
export const d = async (f, flavor, actor) => show(await new Roll(f).evaluate(), flavor, actor);

const ACTS = {};
export const registerAct = (k, f) => (ACTS[k] = f);
export function installCards(on) {
    on('renderChatMessageHTML', (msg, el) => {
        for (const b of el.querySelectorAll('[data-kh-act]')) b.addEventListener('click', async ev => {
            ev.preventDefault();
            b.disabled = true;
            try { await ACTS[b.dataset.khAct]?.(JSON.parse(b.dataset.khArg || '{}'), msg); } finally { b.disabled = false; }
        });
    });
}
export const confirm = (title, text) => foundry.applications.api.DialogV2.confirm({ window: { title }, classes: ['kh-app'], content: `<p>${text}</p>` });
export const ask = (title, content, get, ok = L('Play.ok')) => foundry.applications.api.DialogV2.prompt({ window: { title }, classes: ['kh-app'], rejectClose: false, content, ok: { label: ok, callback: (e, b) => get(b.form.elements) } });
