// src/shell/hud.js — the in-level interface (DOM, so Chinese text stays crisp): hearts, breath, hunger, shards, the
// chase bar, the boss bar, objective, hints, prompts, toasts, screen tints, and the touch controls.
import { el, clamp } from './ui.js';

const HEART = '<svg viewBox="0 0 24 22"><path d="M12 20.5C4 14.6 1.8 10.6 1.8 7.4 1.8 4.4 4.3 2.6 6.9 2.6c2 0 3.9 1.2 5.1 3 1.2-1.8 3.1-3 5.1-3 2.6 0 5.1 1.8 5.1 4.8 0 3.2-2.2 7.2-10.2 13.1z"/></svg>';

export function createHud(root, { audio, onNote, onPause, input }) {
  let node = null, p = {}, last = {}, cfg = {}, hintTimer = 0, touchNode = null, touchOn = false;

  function build() {
    node = el('div', { class: 'hud' });
    p.vig = el('div', { class: 'hud-vig' }); p.tint = el('div', { class: 'hud-tint' }); p.flash = el('div', { class: 'hud-flash' }); p.black = el('div', { class: 'hud-black' });
    node.append(p.tint, p.vig, p.flash);
    p.tl = el('div', { class: 'hud-tl' }); node.append(p.tl);
    p.tc = el('div', { class: 'hud-tc' }); node.append(p.tc);
    p.tr = el('div', { class: 'hud-tr' },
      el('button', { class: 'hud-btn', html: '<b>N</b>笔记', onclick: (e) => { e.stopPropagation(); onNote(); } }),
      el('button', { class: 'hud-btn', html: '<b>Esc</b>暂停', onclick: (e) => { e.stopPropagation(); onPause(); } }));
    node.append(p.tr);
    p.obj = el('div', { class: 'hud-obj' }); p.hint = el('div', { class: 'hud-hint' }); p.prompt = el('div', { class: 'hud-prompt' });
    p.toast = el('div', { class: 'hud-toast' }); p.big = el('div', { class: 'hud-big' }); p.pips = el('div', { class: 'hud-pips' });
    node.append(p.obj, p.hint, p.prompt, p.toast, p.big, p.pips, p.black);
    root.append(node);
  }

  function touch() {
    if (touchNode) { touchNode.remove(); touchNode = null; }
    const t = cfg.touch;
    if (!t || !touchOn) return;
    touchNode = el('div', { class: 'touch' });
    if (t.stick !== false) {
      const knob = el('i');
      const base = el('div', { class: 'touch-stick' }, knob);
      let id = null;
      const move = (e) => {
        const r = base.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2;
        let dx = (e.clientX - cx) / R, dy = (e.clientY - cy) / R;
        const m = Math.hypot(dx, dy);
        if (m > 1) { dx /= m; dy /= m; }
        knob.style.transform = `translate(${dx * 62}%, ${dy * 62}%)`;
        const dead = 0.28;
        input.script.stick(Math.abs(dx) < dead ? 0 : dx, Math.abs(dy) < dead ? 0 : dy);
      };
      const end = () => { id = null; knob.style.transform = ''; input.script.stick(null); };
      base.addEventListener('pointerdown', (e) => { id = e.pointerId; base.setPointerCapture(id); move(e); e.preventDefault(); });
      base.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
      base.addEventListener('pointerup', end); base.addEventListener('pointercancel', end);
      touchNode.append(base);
    }
    if (t.buttons && t.buttons.length) {
      const box = el('div', { class: 'touch-btns' });
      for (const b of t.buttons) {
        const btn = el('button', { text: b.label });
        const down = (e) => { e.preventDefault(); btn.classList.add('down'); if (b.hold) input.script.hold(b.action); else input.script.tap(b.action, 8); };
        const up = () => { btn.classList.remove('down'); if (b.hold) input.script.release(b.action); };
        btn.addEventListener('pointerdown', down); btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('pointerleave', up);
        box.append(btn);
      }
      touchNode.append(box);
    }
    if (t.swipe) {
      const zone = el('div', { class: 'touch-swipe' });
      let sx = 0, sy = 0, id = null, done = false;
      zone.addEventListener('pointerdown', (e) => { id = e.pointerId; sx = e.clientX; sy = e.clientY; done = false; zone.setPointerCapture(id); });
      zone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== id || done) return;
        const dy = e.clientY - sy, dx = e.clientX - sx;
        if (Math.abs(dy) > 26 && Math.abs(dy) > Math.abs(dx)) { done = true; input.script.tap(dy < 0 ? t.swipe.up : t.swipe.down, 8); }
      });
      zone.addEventListener('pointerup', () => { id = null; });
      touchNode.append(zone);
    }
    node.append(touchNode);
  }

  const api = {
    /** Show the HUD for a level. cfg: { hearts, breath, hunger, shards, chase, boss, pips, touch, objective } */
    begin(c = {}) {
      api.end();
      cfg = c; last = {}; build();
      if (c.hearts) { p.hearts = el('div', { class: 'hud-hearts' }); p.tl.append(p.hearts); for (let i = 0; i < c.hearts; i++) p.hearts.append(el('span', { html: HEART })); }
      if (c.breath) { p.breathFill = el('div', { class: 'fill' }); p.breath = el('div', { class: 'hud-bar' }, el('span', { text: '屏息' }), el('div', { class: 'track' }, p.breathFill)); p.tl.append(p.breath); }
      if (c.lamp) { p.lampFill = el('div', { class: 'fill' }); p.lamp = el('div', { class: 'hud-bar lamp' }, el('span', { text: '提灯' }), el('div', { class: 'track' }, p.lampFill)); p.tl.append(p.lamp); }
      if (c.skill) { p.skillFill = el('div', { class: 'fill' }); p.skill = el('div', { class: 'hud-bar skill' }, el('span', { text: c.skillLabel || '本事' }), el('div', { class: 'track' }, p.skillFill)); p.tl.append(p.skill); }
      if (c.spin) { p.spinFill = el('div', { class: 'fill' }); p.spin = el('div', { class: 'hud-bar spin' }, el('span', { text: '旋风' }), el('div', { class: 'track' }, p.spinFill)); p.tl.append(p.spin); }
      if (c.hunger) { p.hunger = el('div', { class: 'hud-bar' }, el('span', { text: '饥饿' }), el('div', { class: 'hud-segs' })); p.segs = p.hunger.querySelector('.hud-segs'); for (let i = 0; i < c.hunger; i++) p.segs.append(el('i')); p.tl.append(p.hunger); }
      if (c.patience) { p.patience = el('div', { class: 'hud-bar' }, el('span', { text: '耐心' }), el('div', { class: 'hud-segs' })); p.patSegs = p.patience.querySelector('.hud-segs'); for (let i = 0; i < c.patience; i++) p.patSegs.append(el('i')); p.tl.append(p.patience); }
      if (c.shards) { p.shards = el('div', { class: 'hud-bar' }, el('span', { text: '光之碎片' }), el('div', { class: 'hud-shards' })); p.shardBox = p.shards.querySelector('.hud-shards'); for (let i = 0; i < c.shards; i++) p.shardBox.append(el('i')); p.tl.append(p.shards); }
      if (c.chase) { p.gap = el('div', { class: 'gap' }); p.me = el('div', { class: 'me' }); p.foe = el('div', { class: 'foe' }); p.chase = el('div', { class: 'hud-chase' }, p.gap, p.me, p.foe); p.tc.append(el('div', { class: 'hud-cap', text: '追 逐 距 离' }), p.chase); }
      if (c.boss) { p.bossFill = el('div', { class: 'fill' }); p.bossName = el('div', { class: 'name', text: c.boss }); p.boss = el('div', { class: 'hud-boss' }, p.bossName, el('div', { class: 'track' }, p.bossFill, el('div', { class: 'pip', style: 'left:30%' }), el('div', { class: 'pip', style: 'left:70%' }))); p.tc.append(p.boss); }
      if (c.objective) api.objective(c.objective);
      touch();
      // show touch controls from the first real touch
      if (cfg.touch && !touchOn) {
        const once = () => { touchOn = true; window.removeEventListener('touchstart', once, true); touch(); };
        window.addEventListener('touchstart', once, true);
      }
    },
    end() { if (node) { node.remove(); node = null; p = {}; } clearTimeout(hintTimer); },
    get active() { return !!node; },

    /** Update values: { hearts, breath 0..1, hunger, shards, chase 0..1, boss 0..1, pips, pipsOn } */
    set(v) {
      if (!node) return;
      for (const k in v) {
        const x = v[k];
        if (last[k] === x) continue;
        const prev = last[k]; last[k] = x;
        if (k === 'hearts' && p.hearts) [...p.hearts.children].forEach((s, i) => { s.classList.toggle('on', i < x); if (prev !== undefined && i === x - 1 + 1 && x < prev) s.classList.add('pop'); });
        else if (k === 'breath' && p.breathFill) { p.breathFill.style.transform = `scaleX(${clamp(x, 0, 1).toFixed(3)})`; p.breath.classList.toggle('low', x < 0.3); }
        else if (k === 'lamp' && p.lampFill) { p.lampFill.style.transform = `scaleX(${clamp(x, 0, 1).toFixed(3)})`; p.lamp.classList.toggle('full', x >= 1); p.lamp.classList.toggle('on', x < 0); }
        else if (k === 'skill' && p.skillFill) { p.skillFill.style.transform = `scaleX(${clamp(x, 0, 1).toFixed(3)})`; p.skill.classList.toggle('full', x >= 1); }
        else if (k === 'spin' && p.spinFill) { p.spinFill.style.transform = `scaleX(${clamp(x, 0, 1).toFixed(3)})`; p.spin.classList.toggle('full', x >= 1); }
        else if (k === 'hunger' && p.segs) [...p.segs.children].forEach((s, i) => { s.classList.toggle('on', i < x); if (prev !== undefined && i === x && x < prev) s.classList.add('lost'); });
        else if (k === 'patience' && p.patSegs) [...p.patSegs.children].forEach((s, i) => { s.classList.toggle('on', i < x); if (prev !== undefined && i === x && x < prev) s.classList.add('lost'); });
        else if (k === 'shards' && p.shardBox) [...p.shardBox.children].forEach((s, i) => { s.classList.toggle('on', i < x); if (prev !== undefined && i === x - 1 && x > prev) s.classList.add('pop'); });
        else if (k === 'chase' && p.chase) {
          const me = 10, foe = me + 90 * clamp(x, 0, 1);
          p.me.style.left = `${me}%`; p.foe.style.left = `${foe}%`; p.gap.style.left = `${me}%`; p.gap.style.width = `${foe - me}%`;
          p.chase.classList.toggle('danger', x < 0.25);
        } else if (k === 'boss' && p.bossFill) p.bossFill.style.transform = `scaleX(${clamp(x, 0, 1).toFixed(4)})`;
        else if (k === 'pips' && p.pips) { p.pips.textContent = ''; for (let i = 0; i < v.pipsTotal; i++) p.pips.append(el('i', { class: i < x ? 'on' : '' })); }
      }
    },
    objective(text) { if (!node) return; p.obj.textContent = text || ''; p.obj.classList.toggle('on', !!text); },
    /** 换 BOSS 名字（变身时用） */
    bossName(text) { if (p.bossName) p.bossName.textContent = text; },
    /** A tutorial box; `html` may use <b> for keys. seconds = 0 keeps it until cleared. */
    hint(html, seconds = 6) {
      if (!node) return;
      clearTimeout(hintTimer);
      if (!html) { p.hint.classList.remove('on'); return; }
      p.hint.innerHTML = html; p.hint.classList.add('on');
      if (seconds > 0) hintTimer = setTimeout(() => p.hint.classList.remove('on'), seconds * 1000);
    },
    /** "E 躲进木箱" near the bottom; null hides it. */
    prompt(text, key) {
      if (!node) return;
      if (!text) { p.prompt.classList.remove('on'); return; }
      p.prompt.textContent = '';
      if (key) p.prompt.append(el('kbd', { text: key }));
      p.prompt.append(text);
      p.prompt.classList.add('on');
    },
    toast(text) { if (!node) return; p.toast.textContent = text; p.toast.classList.remove('on'); void p.toast.offsetWidth; p.toast.classList.add('on'); },
    big(text, bad) { if (!node) return; p.big.textContent = text; p.big.classList.toggle('bad', !!bad); p.big.classList.remove('on'); void p.big.offsetWidth; p.big.classList.add('on'); },
    /** Darkness pressing in from the edges: 0 = none, 1 = almost blind. */
    vignette(v) { if (node) p.vig.style.setProperty('--v', clamp(v, 0, 1).toFixed(3)); },
    tint(color, alpha) { if (!node) return; p.tint.style.setProperty('--tint', color || 'transparent'); p.tint.style.setProperty('--tint-a', String(alpha || 0)); },
    flash() { if (!node) return; p.flash.classList.remove('go'); void p.flash.offsetWidth; p.flash.classList.add('go'); },
    black(on) { if (node) p.black.classList.toggle('on', !!on); },
  };
  return api;
}
