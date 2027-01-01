/** O lado sombrio: marcadores de Darkness, queda e o chamado do lado sombrio. */
import { MOD, isKH, L } from './const.mjs';

const MAX = 6;
export const darkness = a => a.getFlag(MOD, 'darkness') ?? 0;
export const fallen = a => !!a.getFlag(MOD, 'fallen');
export const isForceUser = a => {
    const d = [...(a.system.class?.value?.system?.domains ?? []), ...(a.system.multiclass?.value?.system?.domains ?? [])];
    return d.includes('kh-force');
};

export async function gain(actor, reason = '') {
    const n = Math.min(MAX, darkness(actor) + 1);
    await actor.setFlag(MOD, 'darkness', n);
    if (fallen(actor)) return say(actor, L('Dark.gain', { n }), reason);
    const roll = await new Roll('1d12').evaluate();
    const fell = roll.total <= n;
    await roll.toMessage({
        speaker: ChatMessage.getSpeaker({ actor }),
        flavor: card(actor, L('Dark.rollTitle', { n }), (reason ? `<em>${reason}</em><br>` : '') + L(fell ? 'Dark.fell' : 'Dark.held', { name: foundry.utils.escapeHTML(actor.name), r: roll.total, n }), fell)
    });
    if (fell) await fall(actor, true);
}

export async function fall(actor, silent = false) {
    await actor.setFlag(MOD, 'fallen', true);
    if (!silent) say(actor, L('Dark.choseFall', { name: foundry.utils.escapeHTML(actor.name) }), '', true);
}

export async function clear(actor) {
    await actor.setFlag(MOD, 'darkness', Math.max(0, darkness(actor) - 1));
    say(actor, L('Dark.clear', { n: darkness(actor) }));
}

export async function redeem(actor) {
    await actor.setFlag(MOD, 'fallen', false);
    say(actor, L('Dark.redeem', { name: foundry.utils.escapeHTML(actor.name) }));
}

const card = (actor, title, body, dark = false) => `<div class="kh-card${dark ? ' dark' : ''}"><h3>${title}</h3><p>${body}</p></div>`;
const say = (actor, title, body = '', dark) => ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: card(actor, title, body, dark) });

/** Chamar o lado sombrio: vantagem no proximo teste de Foco ou ataque com arma da Forca; o marcador vem depois. */
export async function call(actor) {
    if (fallen(actor)) {
        const s = actor.system.resources.stress;
        if (s.value >= s.max) return ui.notifications.warn(L('Dark.noStress'));
    }
    await actor.setFlag(MOD, 'calling', true);
    say(actor, L('Dark.calling'), L('Dark.callingHint'), true);
}

export function installHooks(on) {
    // vantagem
    on('daggerheart.preUseAction', (action, config) => {
        const actor = action.actor;
        if (!actor?.getFlag?.(MOD, 'calling')) return;
        const item = action.item;
        const force = (item?.type === 'domainCard' && item.system.domain === 'kh-force') || item?.getFlag?.(MOD, 'lightsaber') || (action.roll?.type === 'spellcast' && item?.type !== 'weapon');
        if (!force || !config.roll) return;
        config.roll.advantage = 1;
        config.roll.advState = 'advantage';
        config.khDark = true;
        // no atalho com Shift, o sistema 2.15 ignora a vantagem: a janela de rolagem sempre abre
        if (config.dialog) config.dialog.configure = true;
    });
    on('daggerheart.postUseAction', async (action, config) => {
        const actor = action.actor;
        if (!actor || !isKH()) return;
        if (config.khDark || (actor.getFlag(MOD, 'calling') && config.khDark !== undefined)) {
            await actor.unsetFlag(MOD, 'calling');
            if (fallen(actor) && !config.roll?.withFear && !config.evaluated?.withFear) await actor.modifyResource([{ key: 'stress', value: 1 }]);
            await gain(actor, L('Dark.fromCall'));
        } else if (action.item?.getFlag?.(MOD, 'darkness')) await gain(actor, L('Dark.fromCard', { name: action.item.name }));
    });
}

/** Barra de seis marcadores na ficha. */
export function darknessBar(app) {
    const actor = app.document, el = app.element;
    el.querySelector('.kh-dark')?.remove();
    if (!isForceUser(actor) && !darkness(actor) && !fallen(actor)) return;
    const n = darkness(actor), f = fallen(actor), edit = app.isEditable;
    const bar = document.createElement('div');
    bar.className = `kh-dark${f ? ' fallen' : ''}`;
    bar.innerHTML = `<b>${L(f ? 'Dark.fallen' : 'Dark.label')}</b><span class="pips">${Array.from({ length: MAX }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`
        + (edit ? `<button type="button" data-kh="gain" data-tooltip="${L('Dark.gainTip')}"><i class="fa-solid fa-plus"></i></button>
        <button type="button" data-kh="clear" data-tooltip="${L('Dark.clearTip')}"><i class="fa-solid fa-minus"></i></button>
        <button type="button" class="call${actor.getFlag(MOD, 'calling') ? ' on' : ''}" data-kh="call" data-tooltip="${L('Dark.callTip')}"><i class="fa-solid fa-bolt-lightning"></i></button>
        ${f ? `<button type="button" data-kh="redeem" data-tooltip="${L('Dark.redeemTip')}" ${n ? 'disabled' : ''}><i class="fa-solid fa-sun"></i></button>` : `<button type="button" data-kh="fall" data-tooltip="${L('Dark.fallTip')}"><i class="fa-solid fa-moon"></i></button>`}` : '');
    bar.addEventListener('click', async ev => {
        const k = ev.target.closest('[data-kh]')?.dataset.kh;
        if (!k) return;
        ev.preventDefault();
        if (k === 'call' && actor.getFlag(MOD, 'calling')) return actor.unsetFlag(MOD, 'calling');
        if (k === 'fall' && !(await foundry.applications.api.DialogV2.confirm({ window: { title: L('Dark.fallTip') }, content: `<p>${L('Dark.fallAsk')}</p>` }))) return;
        ({ gain, clear, call, redeem, fall })[k](actor);
    });
    el.querySelector('.character-row')?.after(bar);
}
