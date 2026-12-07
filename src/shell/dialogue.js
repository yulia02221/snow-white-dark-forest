// src/shell/dialogue.js — illustrated dialogue inside a level (never pixel): portraits left and right, a text box, choices.
//   await dlg.say([{ who: 'doc', text: '…' }, { text: '旁白' }], { choices: [{ label, value }] })  → chosen value | null
// A line may carry `portrait` (an image id, overriding the cast default), `side` ('l' | 'r'), `extra: { img, cap }`
// (a picture card above the box, e.g. the food a visitor offers) and `sfx`.
import { el, rafLoop, Typewriter, onKeys, KEYS } from './ui.js';
import { image } from './assets.js';
import { CAST } from '../story/cast.js';

export function createDialogue(root, { audio }) {
  let node = null, row = null, pL = null, pR = null, box = null, nameEl = null, textEl = null, choicesEl = null, nextEl = null, extraEl = null;
  let tw = null, loop = null, offKeys = null;
  let resolveAdv = null, resolveChoice = null, choices = null, sel = 0, choiceBtns = [], skipped = false, sides = { l: null, r: null }, lastSide = 'l', open = false;

  function build() {
    pL = el('div', { class: 'dlg-p l' }); pR = el('div', { class: 'dlg-p r' });
    row = el('div', { class: 'dlg-row' }, pL, pR);
    nameEl = el('div', { class: 'dlg-name' }); textEl = el('div', { class: 'dlg-text' });
    choicesEl = el('div', { class: 'dlg-choices' }); nextEl = el('div', { class: 'dlg-next', text: '▼' });
    box = el('div', { class: 'dlg-box' }, nameEl, textEl, choicesEl, nextEl);
    node = el('div', { class: 'dlg' }, row, box);
    root.append(node);
    tw = new Typewriter(textEl, { cps: 34, onDone: () => { nextEl.style.display = choices ? 'none' : ''; } });
    loop = rafLoop((dt) => tw.update(dt));
    loop.start();
    box.addEventListener('click', () => advance());
    offKeys = onKeys(new Set([...KEYS.advance, ...KEYS.cancel, ...KEYS.up, ...KEYS.down, ...KEYS.digits]), onKey);
    open = true;
  }
  function destroy() {
    if (!node) return;
    loop.stop(); offKeys(); node.remove(); node = null; open = false;
    resolveAdv = null; resolveChoice = null; choices = null; choiceBtns = [];
  }

  function onKey(code) {
    if (choices) {
      if (KEYS.digits.has(code)) { const i = +code.replace(/\D/g, '') - 1; if (choiceBtns[i]) pick(i); }
      else if (KEYS.up.has(code)) move(-1);
      else if (KEYS.down.has(code)) move(1);
      else if (KEYS.confirm.has(code)) pick(sel);
      else if (KEYS.cancel.has(code)) { const r = resolveChoice; resolveChoice = null; choices = null; if (r) r(null); }
      return;
    }
    if (KEYS.cancel.has(code)) { skipped = true; tw.finish(); const r = resolveAdv; resolveAdv = null; if (r) r(); return; }
    advance();
  }
  function advance() {
    if (choices || !resolveAdv) return;
    if (!tw.done) { tw.finish(); return; }
    const r = resolveAdv; resolveAdv = null; r();
  }
  function move(d) { sel = (sel + d + choices.length) % choices.length; choiceBtns.forEach((b, i) => b.classList.toggle('sel', i === sel)); if (audio) audio.ui('ui_move', 0.5); }
  function pick(i) {
    if (!choices || !resolveChoice) return;
    const r = resolveChoice, v = choices[i].value;
    resolveChoice = null; choices = null;
    if (audio) audio.ui('ui_select', 0.6);
    r(v);
  }

  function setPortraits(line, opts) {
    const who = line.who;
    if (!who) { pL.classList.remove('on'); pR.classList.remove('on'); return; }
    let side = line.side || (opts.sides && opts.sides[who]);
    if (!side) side = sides.l === who ? 'l' : sides.r === who ? 'r' : (!sides.l ? 'l' : !sides.r ? 'r' : (lastSide === 'l' ? 'r' : 'l'));
    sides[side] = who; lastSide = side;
    const c = CAST[who] || {};
    const pid = line.portrait === null ? null : (line.portrait || c.portrait);
    const p = side === 'l' ? pL : pR, other = side === 'l' ? pR : pL;
    p.textContent = '';
    if (pid) p.append(image(pid));
    p.classList.add('on'); other.classList.remove('on');
  }

  function setLine(line, opts) {
    const c = line.who ? CAST[line.who] : null;
    nameEl.textContent = '';
    if (c) { nameEl.append(el('i', { style: `--c:${line.color || c.color}` }), line.name || c.name); nameEl.style.display = 'flex'; } else nameEl.style.display = 'none';
    textEl.classList.toggle('narr', !c);
    nextEl.style.display = 'none';
    setPortraits(line, opts);
    if ('extra' in line) {
      if (extraEl) { extraEl.remove(); extraEl = null; }
      if (line.extra) {
        extraEl = el('div', { class: 'dlg-extra' }, image(line.extra.img), line.extra.cap ? el('div', { class: 'cap', text: line.extra.cap }) : null);
        row.append(extraEl);
      }
    }
    tw.start(line.text);
    if (line.sfx && audio) audio.sfx(line.sfx);
  }

  function ask(list) {
    choices = list; sel = 0; choiceBtns = [];
    choicesEl.textContent = '';
    list.forEach((c, i) => {
      const b = el('button', { class: i === 0 ? 'sel' : '' }, el('b', { text: String(i + 1) }), c.label);
      b.addEventListener('mouseenter', () => { if (sel !== i) { sel = i; choiceBtns.forEach((x, k) => x.classList.toggle('sel', k === i)); } });
      b.addEventListener('click', (e) => { e.stopPropagation(); pick(i); });
      choiceBtns.push(b); choicesEl.append(b);
    });
    nextEl.style.display = 'none';
    return new Promise((r) => { resolveChoice = r; });
  }

  return {
    get open() { return open; },
    /**
     * @param {Array<any>} lines
     * @param {{ choices?: Array<{label: string, value: any}>, sides?: Record<string, 'l'|'r'> }} [opts]
     * @returns {Promise<any>} the chosen value, or null
     */
    async say(lines, opts = {}) {
      if (open) destroy();
      skipped = false; sides = { l: null, r: null }; lastSide = 'l';
      build();
      let result = null;
      for (let i = 0; i < lines.length && !skipped; i++) {
        setLine(lines[i], opts);
        await new Promise((r) => { resolveAdv = r; });
        if (!skipped && opts.choices && i === lines.length - 1) result = await ask(opts.choices);
      }
      destroy();
      return result;
    },
  };
}
