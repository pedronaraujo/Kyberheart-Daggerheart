/** Visual da interface inteira do Foundry. Cada tema e uma paleta; o CSS (kh-theme.css) usa as variaveis geradas aqui. */
import { MOD, get, isKH, path } from './const.mjs';

/** bg fundo, pn painel, ln linha, ink texto, dim texto secundario, ac destaque, a2 segundo destaque, on texto sobre o destaque, art fundo, r raio */
export const THEMES = {
    dark: { bg: '#07090e', pn: '#121824', ln: '#3a465c', ink: '#f3efe6', dim: '#a9b2c2', ac: '#d9a441', a2: '#1f6fc0', on: '#0b0b0d', blade: '#7cc6ff', art: 'outpost' },
    light: { light: 1, bg: '#efeae0', pn: '#fbf9f4', ln: '#c9c0ad', ink: '#1a1c22', dim: '#5d6068', ac: '#a8741a', a2: '#1f6fc0', on: '#ffffff', blade: '#1f6fc0', art: 'ice' },
    jedi: { light: 1, bg: '#e9e1d0', pn: '#f8f3e7', ln: '#c6b48f', ink: '#33261a', dim: '#75624a', ac: '#2f6f9f', a2: '#8a5a2b', on: '#ffffff', blade: '#3aa0ff', art: 'crystal' },
    sith: { bg: '#0a0506', pn: '#1a0c0f', ln: '#54222a', ink: '#f6e9e6', dim: '#c09a98', ac: '#d6202e', a2: '#6a1420', on: '#ffffff', blade: '#ff3b46', art: 'lava' },
    scoundrel: { bg: '#14110e', pn: '#241d17', ln: '#5f4b37', ink: '#f2e6d2', dim: '#bda68a', ac: '#e08a2c', a2: '#2c7a86', on: '#17110a', blade: '#ffb45a', art: 'undercity' },
    wookiee: { bg: '#15100b', pn: '#2a1e14', ln: '#6b4d31', ink: '#f4e8d3', dim: '#c3a583', ac: '#8fb04a', a2: '#8a4f26', on: '#12160a', blade: '#b6d76a', art: 'forest' },
    rebel: { bg: '#101418', pn: '#1d242b', ln: '#4c5a66', ink: '#f3f1ec', dim: '#aeb8bf', ac: '#f0642f', a2: '#3f6f8f', on: '#170a05', blade: '#ff8a5a', art: 'hyperspace' },
    imperial: { bg: '#0c0e10', pn: '#1b1f23', ln: '#4b545c', ink: '#eef1f3', dim: '#a3adb5', ac: '#c9d2d8', a2: '#a3262c', on: '#0c0e10', blade: '#ff4b4b', art: 'fleet' },
    hunter: { bg: '#0b1213', pn: '#172325', ln: '#3e5a5c', ink: '#e9f1ef', dim: '#9fb5b3', ac: '#4fb3a5', a2: '#b5532c', on: '#06100f', blade: '#7fe3d2', art: 'desert' },
    droid: { bg: '#070b0a', pn: '#0f1a17', ln: '#2a5a4a', ink: '#dff7ea', dim: '#8fbfa9', ac: '#4fe39a', a2: '#2b7f9c', on: '#04110b', blade: '#8dffc4', art: 'hyperspace' }
};
export const themeId = () => (isKH() && THEMES[get('theme')] ? get('theme') : 'foundry');
export const theme = () => THEMES[themeId()] ?? null;
/** Fichas claras: pelo tema, ou pela moldura escolhida quando o visual e o padrao do Foundry. */
export const isLight = () => (theme() ? !!theme().light : get('frame') === 'light');
export const themeArt = () => theme()?.art ?? 'outpost';

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => `#${rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;

export function registerTheme(onChange) {
    if (game.settings.settings.has(`${MOD}.theme`)) return;
    game.settings.register(MOD, 'theme', {
        name: 'KH.Theme.name', hint: 'KH.Theme.hint', scope: 'client', config: true, type: String, default: 'dark',
        choices: { foundry: 'KH.Theme.foundry', ...Object.fromEntries(Object.keys(THEMES).map(k => [k, `KH.Theme.${k}`])) },
        onChange: () => { applyTheme(); onChange?.(); }
    });
}

/** O Foundry marca claro e escuro por classe; aqui o tema manda nas duas coisas. */
function scheme(el) {
    const t = theme();
    if (!el?.classList) return;
    if (!t) return;
    const a = t.light ? 'theme-dark' : 'theme-light', b = t.light ? 'theme-light' : 'theme-dark';
    for (const n of [el, ...el.querySelectorAll(`.themed.${a}`)]) if (n.classList.contains(a)) { n.classList.remove(a); n.classList.add(b); n.dataset.khWas ??= a; }
}
export function applyTheme() {
    const id = themeId(), t = theme(), b = document.body, old = [...b.classList].filter(c => c.startsWith('kh-t-'));
    b.classList.remove('kh-ui', 'kh-ui-light', ...old);
    document.getElementById('kh-theme-vars')?.remove();
    for (const n of [b, ...document.querySelectorAll('[data-kh-was]')]) if (n.dataset.khWas) { n.classList.remove('theme-dark', 'theme-light'); n.classList.add(n.dataset.khWas); delete n.dataset.khWas; }
    if (!t) return;
    const route = s => (/^https?:/.test(s) ? s : foundry.utils.getRoute(s)), art = t.art === 'outpost' ? 'assets/art/ui/sheet-cover.webp' : `assets/art/ui/bg-${t.art}.webp`;
    const A = (name, hex, list) => list.map(([s, a]) => `--${name}-${s}:${hex}${a};`).join('');
    const deep = t.light ? mix(t.pn, t.bg, 0.35) : mix(t.bg, t.pn, 0.5);
    const css = `body.kh-ui{--k-bg:${t.bg};--k-bgr:${rgb(t.bg).join(' ')};--k-pn:${t.pn};--k-pnr:${rgb(t.pn).join(' ')};--k-ln:${t.ln};--k-ink:${t.ink};--k-dim:${t.dim};--k-ac:${t.ac};--k-acr:${rgb(t.ac).join(' ')};--k-a2:${t.a2};--k-on:${t.on};--k-blade:${t.blade};--k-ach:${mix(t.ac, t.light ? '#000000' : '#ffffff', 0.18)};--k-pn2:${mix(t.pn, t.light ? t.ln : '#ffffff', t.light ? 0.3 : 0.07)};--k-art:url("${route(path(art))}");--k-gem:url("${route(path('assets/ui/crystal.svg'))}");
        --golden:${t.ac};--golden-secondary:${mix(t.ac, '#000000', 0.15)};--golden-bg:${t.ac}1a;${A('golden', t.ac, [['10', '10'], ['40', '40'], ['60', '60'], ['90', '90']])}
        --dark-blue:${t.light ? mix(t.ac, '#000000', 0.45) : deep};${A('dark-blue', t.light ? mix(t.ac, '#000000', 0.45) : deep, [['10', '10'], ['40', '40'], ['50', '50'], ['60', '60'], ['90', '90'], ['c0', 'c0']])}--semi-transparent-dark-blue:${deep}55;--deep-black:${t.light ? '#1a1c22' : mix(t.bg, '#000000', 0.3)};
        --dark-golden:${mix(t.ac, '#000000', 0.8)};--beige:${t.light ? '#f6f1e6' : t.ink};${A('beige', t.light ? '#f6f1e6' : t.ink, [['15', '15'], ['50', '50'], ['80', '80']])}--chat-blue:${t.ac};${A('chat-blue', t.ac, [['10', '10'], ['40', '40'], ['bg', t.light ? '14' : '14']])}--primary-blue:${t.ac};--secondary-blue:${t.a2}}`;
    const s = document.createElement('style');
    s.id = 'kh-theme-vars';
    s.textContent = css;
    document.head.append(s);
    b.classList.add('kh-ui', `kh-t-${id}`);
    b.classList.toggle('kh-ui-light', !!t.light);
    scheme(b);
}
export function installTheme(on) {
    on('renderApplicationV2', (app, el) => scheme(el instanceof HTMLElement ? el : el?.[0]));
    on('renderChatMessageHTML', (m, el) => scheme(el));
    on('renderApplicationV1', (app, el) => scheme(el?.[0]));
}
