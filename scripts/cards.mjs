/** Cartas cujo efeito nao cabe numa acao comum do sistema. */
import { MOD, L, isKH } from './const.mjs';
import { esc, say, show, ask, target, gm } from './play.mjs';

const slugOf = i => i?.getFlag?.(MOD, 'card');
const inHand = (a, k) => a?.items?.find(i => i.type === 'domainCard' && slugOf(i) === k && !i.system.inVault);
const need = () => { const t = target(); if (!t) ui.notifications.warn(L('Play.noTarget')); return t; };
const tokens = (i, v) => i.update({ 'system.resource.value': Math.max(0, v) });
async function toggle(a, k, changes, name, img) {
    const old = a.effects.filter(e => e.getFlag(MOD, 'cardFx') === k).map(e => e.id);
    if (old.length) return void (await a.deleteEmbeddedDocuments('ActiveEffect', old));
    await a.createEmbeddedDocuments('ActiveEffect', [{ name, img, type: 'base', system: { changes, duration: { type: 'scene', description: '' } }, flags: { [MOD]: { cardFx: k } } }]);
}
export const CARDS = {
    async graze(a, i) { const t = need(); if (!t) return; await gm('mark', { uuid: t.uuid, key: 'stress', value: 1 }); await say(i.name, `<p>${L('Cards.graze', { t: esc(t.name) })}</p>`, { actor: a }); },
    async 'flight-plan'(a, i) {
        const v = i.system.resource.value;
        await tokens(i, v > 0 ? v - 1 : 2);
        await say(i.name, `<p>${L(v > 0 ? 'Cards.planUse' : 'Cards.planSet')}</p>`, { actor: a });
    },
    async 'study-the-target'(a, i) {
        const v = i.system.resource.value, max = Math.max(0, a.system.traits.instinct.value);
        if (v <= 0) { await tokens(i, max); return say(i.name, `<p>${L('Cards.study', { n: max })}</p>`, { actor: a }); }
        const n = Number(await ask(i.name, `<label>${L('Cards.studyAsk')} <input type="number" name="n" min="0" max="${v}" value="1" autofocus></label>`, e => e.n.value));
        if (!n) return;
        const k = Math.clamp(n, 0, v);
        await tokens(i, v - k);
        await say(i.name, `<p>${L('Cards.studyUse', { n: k })}</p>`, { actor: a });
    },
    async 'fire-team'(a, i) { await toggle(a, 'fire-team', [{ key: 'system.rules.dualityRoll.defaultHopeDice', type: 'override', value: 20, priority: null, phase: 'initial' }], i.name, i.img); },
    async bugged(a, i) { const t = need(); if (t) await say(i.name, `<p>${L('Cards.bugged', { t: esc(t.name) })}</p>`, { actor: a }); },
    async 'battle-tested-armor'(a, i) {
        const r = await new Roll(`${a.system.proficiency}d6`).evaluate(), ok = r.dice[0].results.some(x => x.result === 6);
        await show(r, i.name, a, { body: `<p>${L(ok ? 'Cards.armorOk' : 'Cards.armorNo')}</p>` });
    },
    async 'ace-of-aces'(a, i) {
        const ex = Object.entries(a._source.system.experiences ?? {});
        if (!ex.length) return ui.notifications.warn(L('Cards.noExp'));
        const sel = n => `<select name="${n}"><option value="">–</option>${ex.map(([k, e]) => `<option value="${k}">${esc(e.name)} +${e.value}</option>`).join('')}</select>`;
        const o = await ask(i.name, `<p>${L('Cards.ace')}</p>${sel('x')}${sel('y')}`, e => [e.x.value, e.y.value].filter(Boolean));
        if (!o?.length) return;
        const u = new Set(o), b = u.size > 1 ? 2 : 3;
        await a.update(Object.fromEntries([...u].map(k => [`system.experiences.${k}.value`, a._source.system.experiences[k].value + b])));
        await i.update({ 'system.inVault': true });
        await say(i.name, `<p>${L('Cards.aceDone', { n: b })}</p>`, { actor: a });
    }
};
/** Conserto Rapido: +2 no Remendar quando alguem da tripulacao tem a carta. */
export const patchBonus = list => (list.some(a => inHand(a, 'quick-turnaround')) ? 2 : 0);

export function installHooks(on) {
    // reforcos "um por PJ": sem grupo ativo no mundo, o sistema contaria zero
    on('daggerheart.preUseAction', action => {
        if (action.type !== 'summon' || (game.actors.party?.system.partyMembers.length ?? 0) > 0) return;
        const n = Math.max(1, game.actors.filter(a => a.type === 'character' && a.hasPlayerOwner).length);
        for (const s of action.summon) if (/@partySize/.test(s.count)) s.count = s.count.replaceAll('@partySize', String(n));
    });
    on('daggerheart.preUseAction', action => {
        const i = action.item, f = i?.type === 'domainCard' && CARDS[slugOf(i)];
        if (!f || !isKH() || !i.actor) return;
        f(i.actor, i);
        return false;
    });
    // Voz da Razao: +1 de Proficiencia com todo o Estresse marcado
    on('updateActor', async (a, ch) => {
        if (!game.user.isActiveGM || a.type !== 'character' || ch.system?.resources?.stress === undefined) return;
        const s = a.system.resources.stress, i = inHand(a, 'voice-of-reason'), want = !!i && s.max > 0 && s.value >= s.max, has = a.effects.some(e => e.getFlag(MOD, 'cardFx') === 'voice-of-reason');
        if (want !== has) await toggle(a, 'voice-of-reason', [{ key: 'system.proficiency', type: 'add', value: 1, priority: null, phase: 'initial' }], i?.name ?? '', i?.img);
    });
}
