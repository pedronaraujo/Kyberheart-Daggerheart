/** Cinco classes tem sugestoes diferentes para uma das subclasses: a criacao de personagem passa a respeitar a escolhida. */
import { MOD } from './const.mjs';

export function applyGuide(setup) {
    const cls = setup?.class, base = cls?._source?.system?.characterGuide, now = cls?.system?.characterGuide;
    if (!base || !now || !cls.flags?.[MOD]?.class) return;
    const g = setup.subclass?.flags?.[MOD]?.guide;
    Object.assign(now.suggestedTraits, base.suggestedTraits, g?.traits ?? {});
    now.suggestedPrimaryWeapon = g?.weapon ?? base.suggestedPrimaryWeapon;
    now.suggestedArmor = g?.armor ?? base.suggestedArmor;
}
export function installGuide() {
    const proto = game.system.api.applications.characterCreation?.CharacterCreation?.prototype;
    if (!proto?._prepareContext) return console.warn(`${MOD} | criacao de personagem nao encontrada`);
    const original = proto.__khContext ?? proto._prepareContext;
    proto.__khContext = original;
    proto._prepareContext = function (...a) { applyGuide(this.setup); return original.apply(this, a); };
}
