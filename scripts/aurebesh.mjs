/** Tradutor de Aurebesh: o mestre escreve normalmente e envia ao chat, ao journal ou como holograma. */
import { MOD, L, path } from './const.mjs';

const DIGRAPHS = ['AE', 'CH', 'EO', 'KH', 'NG', 'OO', 'SH', 'TH'];
export function toAurebesh(text, combined = false) {
    let s = String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[“”«»]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, '...');
    if (combined) DIGRAPHS.forEach((d, i) => (s = s.replaceAll(d, String.fromCharCode(0xe000 + i))));
    return s;
}
const esc = s => foundry.utils.escapeHTML(s);
/** HTML do texto em Aurebesh; o original fica no atributo data so para o Mestre. */
export const block = (text, { combined = false, color = 'gold' } = {}) => `<div class="kh-aurebesh ${color}">${esc(toAurebesh(text, combined)).replace(/\n/g, '<br>')}</div>`;

const { ApplicationV2, DialogV2 } = foundry.applications.api;
export class AurebeshApp extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
        id: 'kh-aurebesh', classes: ['kh-app', 'kh-aurebesh-app'], position: { width: 620, height: 'auto' },
        window: { title: 'KH.Aurebesh.title', icon: 'fa-solid fa-language', resizable: true },
        actions: { chat: AurebeshApp.#chat, journal: AurebeshApp.#journal, holo: AurebeshApp.#holo, copy: AurebeshApp.#copy }
    };
    state = { text: '', combined: false, reveal: false, color: 'gold' };

    async _renderHTML() {
        const s = this.state, d = document.createElement('div');
        d.innerHTML = `<label>${L('Aurebesh.input')}<textarea name="text" rows="5" placeholder="${L('Aurebesh.placeholder')}">${esc(s.text)}</textarea></label>
        <div class="out kh-aurebesh ${s.color}"></div>
        <div class="opts"><label><input type="checkbox" name="combined" ${s.combined ? 'checked' : ''}> ${L('Aurebesh.combined')}</label>
        <label><input type="checkbox" name="reveal" ${s.reveal ? 'checked' : ''}> ${L('Aurebesh.reveal')}</label>
        <label>${L('Aurebesh.color')} <select name="color">${['gold', 'blue', 'red', 'green', 'white'].map(c => `<option value="${c}" ${c === s.color ? 'selected' : ''}>${L('Aurebesh.' + c)}</option>`).join('')}</select></label></div>
        <footer><button type="button" data-action="holo"><i class="fa-solid fa-tower-broadcast"></i> ${L('Aurebesh.holo')}</button><button type="button" data-action="chat"><i class="fa-solid fa-comment"></i> ${L('Aurebesh.chat')}</button>
        <button type="button" data-action="journal"><i class="fa-solid fa-book"></i> ${L('Aurebesh.journal')}</button><button type="button" data-action="copy"><i class="fa-solid fa-copy"></i> ${L('Aurebesh.copy')}</button></footer>`;
        return d;
    }
    _replaceHTML(result, content) { content.replaceChildren(...result.childNodes); }
    _onRender() {
        const el = this.element, out = el.querySelector('.out');
        const sync = () => {
            const s = this.state;
            s.text = el.querySelector('[name=text]').value;
            s.combined = el.querySelector('[name=combined]').checked;
            s.reveal = el.querySelector('[name=reveal]').checked;
            s.color = el.querySelector('[name=color]').value;
            out.className = `out kh-aurebesh ${s.color}`;
            out.textContent = toAurebesh(s.text, s.combined);
        };
        el.querySelectorAll('textarea,input,select').forEach(i => i.addEventListener('input', sync));
        sync();
    }
    get #ok() {
        if (this.state.text.trim()) return true;
        ui.notifications.warn(L('Aurebesh.empty'));
        return false;
    }
    get #html() {
        const s = this.state;
        return block(s.text, s) + (s.reveal ? `<p class="kh-plain">${esc(s.text).replace(/\n/g, '<br>')}</p>` : '');
    }
    static async #chat() {
        if (!this.#ok) return;
        await ChatMessage.create({ content: `<div class="kh-card">${this.#html}</div>`, flags: { [MOD]: { aurebesh: this.state.text } } });
    }
    static async #journal() {
        if (!this.#ok) return;
        const name = await DialogV2.prompt({
            window: { title: L('Aurebesh.journal') }, rejectClose: false,
            content: `<label>${L('Aurebesh.journalName')} <input name="n" value="${L('Aurebesh.journalDefault')}" autofocus></label>`,
            ok: { callback: (e, b) => b.form.elements.n.value }
        });
        if (!name) return;
        const j = await JournalEntry.create({ name, pages: [{ name, type: 'text', text: { content: this.#html, format: 1 }, flags: { [MOD]: { aurebesh: this.state.text } } }] });
        j.sheet.render(true);
    }
    static #holo() {
        if (!this.#ok) return;
        const data = { type: 'holo', html: this.#html, color: this.state.color };
        game.socket.emit(`module.${MOD}`, data);
        showHolo(data);
    }
    static async #copy() {
        if (!this.#ok) return;
        await game.clipboard.copyPlainText(toAurebesh(this.state.text, this.state.combined));
        ui.notifications.info(L('Aurebesh.copied'));
    }
}

/** Holograma em tela cheia, para todos; fecha no clique ou apos 20 s. */
export function showHolo({ html, color }) {
    document.getElementById('kh-holo')?.remove();
    const d = document.createElement('div');
    d.id = 'kh-holo';
    d.className = color;
    d.innerHTML = `<div class="beam"></div><div class="msg">${foundry.utils.cleanHTML(html)}</div>`;
    d.addEventListener('click', () => d.remove());
    document.body.append(d);
    setTimeout(() => d.remove(), 20000);
}

let app;
export const openAurebesh = () => (app ??= new AurebeshApp()).render({ force: true });
