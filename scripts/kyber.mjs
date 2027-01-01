/** Cristais kyber: atributo sintonizado, cor e uso do sabre. */
import { MOD, L } from './const.mjs';

const TRAITS = ['agility', 'strength', 'finesse', 'instinct', 'presence', 'knowledge'];
const COLORS = { blue: '#4aa8ff', green: '#4fe07a', yellow: '#ffd94a', purple: '#b06bff', red: '#ff3b3b', white: '#f2f6ff' };
const focusTrait = a => a.system.class?.subclass?.system?.spellcastingTrait ?? a.items.find(i => i.type === 'subclass')?.system.spellcastingTrait;
const traitLabel = t => game.i18n.localize(`DAGGERHEART.CONFIG.Traits.${t}.name`);

export async function attune(item, color) {
    const actor = item.actor, cur = item.system.attack.roll.trait;
    const res = await foundry.applications.api.DialogV2.prompt({
        window: { title: L('Kyber.title') }, classes: ['kh-app'], rejectClose: false,
        content: `<p>${L('Kyber.hint')}</p><label>${L('Kyber.trait')} <select name="t">${TRAITS.map(t => `<option value="${t}" ${t === cur ? 'selected' : ''}>${traitLabel(t)}${actor && t === focusTrait(actor) ? ` (${L('Kyber.focus')})` : ''}</option>`).join('')}</select></label>
        <label>${L('Kyber.color')} <select name="c"><option value="random">${L('Kyber.random')}</option>${Object.keys(COLORS).map(c => `<option value="${c}" ${c === (color ?? item.getFlag(MOD, 'crystal')) ? 'selected' : ''}>${L('Kyber.' + c)}</option>`).join('')}</select></label>`,
        ok: { label: L('Kyber.ok'), callback: (e, b) => ({ t: b.form.elements.t.value, c: b.form.elements.c.value }) }
    });
    if (!res) return;
    let c = res.c;
    if (c === 'random') {
        const r = await new Roll('1d6').evaluate();
        c = ['blue', 'blue', 'green', 'green', 'yellow', 'purple'][r.total - 1];
        await r.toMessage({ flavor: L('Kyber.reveal', { color: L('Kyber.' + c) }), speaker: ChatMessage.getSpeaker({ actor }) });
    }
    await item.update({ 'system.attack.roll.trait': res.t, [`flags.${MOD}.crystal`]: c, [`flags.${MOD}.tuned`]: true });
    ui.notifications.info(L('Kyber.done', { item: item.name, trait: traitLabel(res.t), color: L('Kyber.' + c) }));
}

export function installHooks(on) {
    on('daggerheart.preUseAction', action => {
        if (action.item?.getFlag?.(MOD, 'attuneAction') !== action.id) return;
        attune(action.item);
        return false;
    });
    // um sabre novo usa o atributo de Foco ate alguem sintonizar outro
    on('preCreateItem', item => {
        const t = item.parent?.type === 'character' && item.getFlag(MOD, 'attuned') && !item.getFlag(MOD, 'tuned') && focusTrait(item.parent);
        if (t) item.updateSource({ 'system.attack.roll.trait': t });
    });
    on('createItem', async (item, opts, userId) => {
        if (item.type !== 'subclass' || item.parent?.type !== 'character' || userId !== game.user.id) return;
        const t = item.system.spellcastingTrait;
        const ups = item.parent.items.filter(i => i.getFlag(MOD, 'attuned') && !i.getFlag(MOD, 'tuned') && i.system.attack.roll.trait !== t).map(i => ({ _id: i.id, 'system.attack.roll.trait': t }));
        if (t && ups.length) await item.parent.updateEmbeddedDocuments('Item', ups);
    });
}
