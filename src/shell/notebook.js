// src/shell/notebook.js — the clue notebook: everything the player has noticed, filed under the person it is about.
// Entries are plain data kept in the save: { id, who, text, source }.
import { el, onKeys, KEYS } from './ui.js';
import { cachedUrl } from './assets.js';
import { CAST } from '../story/cast.js';

export function createNotebook(root, { audio, save, persist }) {
  let node = null, whoBox = null, listBox = null, cur = null, offKeys = null;
  const fresh = new Set();

  const entries = () => save.notebook;
  function byWho() {
    const m = new Map();
    for (const e of entries()) { if (!m.has(e.who)) m.set(e.who, []); m.get(e.who).push(e); }
    return m;
  }
  function render() {
    const m = byWho();
    if (!m.has(cur)) cur = m.keys().next().value || null;
    whoBox.textContent = ''; listBox.textContent = '';
    for (const [who, list] of m) {
      const c = CAST[who] || { name: who, color: '#e6c88f', portrait: null };
      const n = list.filter((e) => fresh.has(e.id)).length;
      const b = el('button', { class: who === cur ? 'on' : '' }, el('i', { style: c.portrait ? `background-image:url("${cachedUrl(c.portrait)}")` : '' }), c.name, el('em', { text: n ? `新 ${n}` : '' }));
      b.addEventListener('click', () => { cur = who; if (audio) audio.ui('ui_move', 0.5); render(); });
      whoBox.append(b);
    }
    if (!cur) { listBox.append(el('div', { class: 'nb-empty', text: '还没有线索。' })); return; }
    const c = CAST[cur] || { name: cur, color: '#e6c88f' };
    listBox.append(el('h3', {}, el('i', { style: `--c:${c.color}` }), c.name));
    for (const e of m.get(cur)) {
      listBox.append(el('p', { class: fresh.has(e.id) ? 'new' : '' }, e.text, e.source ? el('small', { text: e.source }) : null));
      fresh.delete(e.id);
    }
    // the "新" badge of the open page is gone now; refresh the list without the badge
    for (const b of whoBox.children) { const em = b.querySelector('em'); if (em && b.classList.contains('on')) em.textContent = ''; }
  }

  return {
    /** @returns {boolean} true when it was new */
    add(e) {
      if (entries().some((x) => x.id === e.id)) return false;
      entries().push({ id: e.id, who: e.who, text: e.text, source: e.source || '' });
      fresh.add(e.id);
      persist();
      return true;
    },
    has: (id) => entries().some((x) => x.id === id),
    get count() { return entries().length; },
    get fresh() { return fresh.size; },
    get isOpen() { return !!node; },
    open() {
      if (node) return;
      whoBox = el('div', { class: 'nb-who' }); listBox = el('div', { class: 'nb-list' });
      const x = el('button', { class: 'nb-x', text: '关闭  N', onclick: () => this.close() });
      node = el('div', { class: 'nb' }, el('div', { class: 'nb-book' },
        el('div', { class: 'nb-head' }, el('h2', { text: '线索笔记' }), el('span', { text: '观察到的，都记在这里' }), x),
        el('div', { class: 'nb-body' }, whoBox, listBox)));
      node.addEventListener('click', (e) => { if (e.target === node) this.close(); });
      root.append(node);
      render();
      offKeys = onKeys(new Set(['KeyN', 'Tab', ...KEYS.cancel]), () => this.close());
      if (audio) audio.ui('ui_select', 0.5);
    },
    close() {
      if (!node) return;
      offKeys(); node.remove(); node = null;
      if (audio) audio.ui('ui_back', 0.5);
    },
    toggle() { if (node) this.close(); else this.open(); },
  };
}
