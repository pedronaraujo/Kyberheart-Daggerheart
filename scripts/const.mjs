export const MOD = 'kyberheart-daggerheart';
export const BASE = { url: `modules/${MOD}` };
export const path = p => `${BASE.url}/${p}`;
export const DOMAINS = {
    blade: '#a12a2a', command: '#5e6748', force: '#2a5cc8', gunplay: '#b9531a', hunt: '#2a8440',
    influence: '#6f3fb0', navigation: '#946400', shadow: '#3d4152', shield: '#12707f', tech: '#7a4b26'
};
export const get = k => game.settings.get(MOD, k);
export const isKH = () => get('mode') === 'kyberheart';
export const L = (k, d) => d ? game.i18n.format(`KH.${k}`, d) : game.i18n.localize(`KH.${k}`);
/** Idioma dos compendios: portugues quando o Foundry esta em portugues, ingles no resto. */
export const packLang = () => (game.i18n.lang?.startsWith('pt') ? 'pt' : 'en');
