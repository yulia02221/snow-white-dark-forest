// src/shell/ui.js — tiny DOM helpers shared by the shell layers.

/** Create an element. `attrs`: class, style (string), text, html, on* handlers, data-*, anything else as an attribute. */
export function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  if (attrs) {
    for (const k in attrs) {
      const v = attrs[k];
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'style') n.style.cssText = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const kid of kids.flat()) {
    if (kid === null || kid === undefined || kid === false) continue;
    n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return n;
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/** A frame loop that only runs while `active`; calls fn(dt seconds). */
export function rafLoop(fn) {
  let on = false, last = 0, id = 0;
  const tick = (now) => {
    if (!on) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    last = now;
    fn(dt);
    id = requestAnimationFrame(tick);
  };
  return {
    start() { if (!on) { on = true; last = 0; id = requestAnimationFrame(tick); } },
    stop() { on = false; cancelAnimationFrame(id); },
    get running() { return on; },
  };
}

/**
 * Typewriter for one text node: reveals characters at `cps`, keeps a caret, and reports when finished.
 * `skip()` shows everything at once.
 */
export class Typewriter {
  /** @param {HTMLElement} node @param {{ cps?: number, onDone?: () => void }} [o] */
  constructor(node, o = {}) {
    this.node = node; this.cps = o.cps ?? 30; this.onDone = o.onDone;
    this.txt = document.createTextNode(''); this.cur = el('span', { class: 'cur' });
    node.textContent = ''; node.append(this.txt, this.cur);
    this.full = ''; this.shown = 0; this.acc = 0; this.done = true;
  }
  start(text) { this.full = text; this.shown = 0; this.acc = 0; this.done = false; this.txt.nodeValue = ''; this.cur.style.display = ''; }
  /** @param {number} dt seconds */
  update(dt) {
    if (this.done) return;
    this.acc += dt * this.cps;
    const n = Math.min(this.full.length, Math.floor(this.acc));
    if (n !== this.shown) { this.shown = n; this.txt.nodeValue = this.full.slice(0, n); }
    if (this.shown >= this.full.length) this.finish();
  }
  finish() {
    if (this.done) return;
    this.done = true; this.shown = this.full.length; this.txt.nodeValue = this.full; this.cur.style.display = 'none';
    if (this.onDone) this.onDone();
  }
  get length() { return this.full.length; }
}

/** Bind a keydown handler on window; returns the unbind. `keys` = Set of KeyboardEvent.code values. */
export function onKeys(keys, fn) {
  const h = (e) => {
    if (e.repeat && !e.allowRepeat) { if (keys.has(e.code)) e.preventDefault(); return; }
    if (!keys.has(e.code)) return;
    e.preventDefault();
    fn(e.code, e);
  };
  window.addEventListener('keydown', h);
  return () => window.removeEventListener('keydown', h);
}

export const KEYS = {
  confirm: new Set(['Enter', 'Space', 'NumpadEnter']),
  advance: new Set(['Enter', 'Space', 'NumpadEnter', 'ArrowRight', 'KeyD']),
  cancel: new Set(['Escape', 'Backspace']),
  pause: new Set(['Escape', 'KeyP']),
  up: new Set(['ArrowUp', 'KeyW']), down: new Set(['ArrowDown', 'KeyS']),
  left: new Set(['ArrowLeft', 'KeyA']), right: new Set(['ArrowRight', 'KeyD']),
  digits: new Set(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Numpad5', 'Numpad6', 'Numpad7', 'Numpad8', 'Numpad9']),
};

/** A simple selectable list (keyboard + pointer). items: [{ label, sub, disabled, action }] */
export function menuList(items, { onPick, onBack, cls = 'mn-menu', auto = true } = {}) {
  const box = el('div', { class: cls });
  let sel = Math.max(0, items.findIndex((i) => !i.disabled));
  const btns = items.map((it, i) => {
    const b = el('button', { class: i === sel ? 'sel' : '', disabled: it.disabled },
      it.label, it.sub ? el('small', { text: it.sub }) : null);
    b.addEventListener('mouseenter', () => { if (!it.disabled) select(i); });
    b.addEventListener('click', (e) => { e.stopPropagation(); if (!it.disabled) { select(i); pick(); } });
    box.append(b);
    return b;
  });
  function select(i) { sel = i; btns.forEach((b, k) => b.classList.toggle('sel', k === i)); }
  function move(d) {
    let i = sel;
    for (let n = 0; n < items.length; n++) { i = (i + d + items.length) % items.length; if (!items[i].disabled) break; }
    select(i);
  }
  function pick() { const it = items[sel]; if (it && !it.disabled && onPick) onPick(it, sel); }
  const unbind = auto ? onKeys(new Set([...KEYS.up, ...KEYS.down, ...KEYS.confirm, ...(onBack ? KEYS.cancel : [])]), (code) => {
    if (KEYS.up.has(code)) move(-1); else if (KEYS.down.has(code)) move(1); else if (onBack && KEYS.cancel.has(code)) onBack(); else pick();
  }) : () => {};
  return { box, move, pick, select, dispose: unbind, get index() { return sel; } };
}

/** Escape HTML special chars for the few places that build markup from data. */
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
