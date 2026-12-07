// src/shell/cutscene.js — the illustrated story between levels: a picture that drifts slowly, an atmosphere layer
// (fx.js), and subtitles that write themselves. Click / Enter / Space / → advances; Esc (or the button) skips.
import { el, rafLoop, Typewriter, onKeys, KEYS, wait, lerp } from './ui.js';
import { imageUrl, preload, cachedUrl } from './assets.js';
import { createFx } from './fx.js';
import { CAST } from '../story/cast.js';

const CAM = {
  in: { s0: 1.0, s1: 1.11, x0: 0, x1: 0, y0: 0, y1: 0 },
  out: { s0: 1.13, s1: 1.0, x0: 0, x1: 0, y0: 0, y1: 0 },
  left: { s0: 1.09, s1: 1.09, x0: 0.036, x1: -0.036, y0: 0, y1: 0 },
  right: { s0: 1.09, s1: 1.09, x0: -0.036, x1: 0.036, y0: 0, y1: 0 },
  up: { s0: 1.09, s1: 1.09, x0: 0, x1: 0, y0: 0.03, y1: -0.03 },
  down: { s0: 1.09, s1: 1.09, x0: 0, x1: 0, y0: -0.03, y1: 0.03 },
  still: { s0: 1.03, s1: 1.065, x0: 0, x1: 0, y0: 0, y1: 0 },
};

export function createCutscene(root, { audio }) {
  let node = null, imgA = null, imgB = null, grade = null, flashEl = null, card = null, sub = null, whoEl = null, txtEl = null, moreEl = null;
  let fx = null, loop = null, tw = null, offKeys = null;
  let cur = 'a', camEl = null, camDef = CAM.still, beatT = 0, beatDur = 10;
  let resolveNext = null, autoTimer = 0, autoOn = true, skipped = false, active = false;

  const beatTime = (beat) => Math.max(9, beat.lines.reduce((a, l) => a + Math.max(2.4, 1.3 + l.text.length * 0.17), 0) + (beat.hold || 0));

  function build() {
    imgA = el('div', { class: 'cs-img on' }); imgB = el('div', { class: 'cs-img' });
    grade = el('div', { class: 'cs-grade vignette grain' });
    const canvas = el('canvas', { class: 'cs-fx' });
    flashEl = el('div', { class: 'cs-flash' });
    card = el('div', { class: 'cs-card' });
    whoEl = el('span', { class: 'who' }); txtEl = el('span', { class: 'txt' }); moreEl = el('span', { class: 'more', text: '▼' });
    sub = el('div', { class: 'cs-sub' }, whoEl, el('div', {}, txtEl, moreEl));
    const skip = el('button', { class: 'cs-skip', text: '››', onclick: (e) => { e.stopPropagation(); skipAll(); } });
    node = el('div', { class: 'cs' },
      el('div', { class: 'cs-box' }, imgA, imgB, grade, canvas, flashEl, el('div', { class: 'cs-top' }), el('div', { class: 'cs-scrim' }), card, sub, skip));
    node.addEventListener('click', () => advance());
    root.append(node);
    fx = createFx(canvas);
    camEl = imgA; camDef = CAM.still; beatT = 0; beatDur = 10;
    tw = new Typewriter(txtEl, { cps: 30, onDone: () => { moreEl.style.display = ''; } });
    loop = rafLoop(frame);
    offKeys = onKeys(new Set([...KEYS.advance, 'Escape']), (code) => { if (code === 'Escape') skipAll(); else advance(); });
    active = true;
  }

  function frame(dt) {
    beatT += dt;
    const k = Math.min(1, beatT / beatDur);
    const s = lerp(camDef.s0, camDef.s1, k), x = lerp(camDef.x0, camDef.x1, k), y = lerp(camDef.y0, camDef.y1, k);
    camEl.style.transform = `scale(${s.toFixed(4)}) translate(${(x * 100).toFixed(3)}%, ${(y * 100).toFixed(3)}%)`;
    tw.update(dt);
    fx.update(dt); fx.draw();
    const f = fx.flash;
    flashEl.style.opacity = f > 0.01 ? (f * 0.55).toFixed(3) : '0';
    if (autoOn && tw.done && resolveNext) { autoTimer -= dt; if (autoTimer <= 0) advance(); }
  }

  function advance() {
    if (!resolveNext) return;
    if (!tw.done) { tw.finish(); return; }
    const r = resolveNext; resolveNext = null; r();
  }
  function skipAll() {
    if (!active) return;
    skipped = true;
    if (tw) tw.finish();
    const r = resolveNext; resolveNext = null;
    if (r) r();
  }
  const until = (seconds) => new Promise((r) => { resolveNext = r; autoTimer = seconds; });

  function setBeat(beat, first) {
    const next = first ? imgA : (cur === 'a' ? imgB : imgA), prev = first ? null : (cur === 'a' ? imgA : imgB);
    next.style.backgroundImage = `url("${cachedUrl(beat.img)}")`;
    camDef = CAM[beat.cam] || CAM.still; beatT = 0; beatDur = beatTime(beat); camEl = next;
    next.style.transform = `scale(${camDef.s0}) translate(${camDef.x0 * 100}%, ${camDef.y0 * 100}%)`;
    next.classList.add('on');
    if (prev) prev.classList.remove('on');
    if (!first) cur = cur === 'a' ? 'b' : 'a';
    grade.className = `cs-grade grain ${(beat.grade || ['vignette']).join(' ')}`;
    fx.set(beat.fx || []);
  }

  function setLine(line) {
    const c = line.who ? CAST[line.who] : null;
    sub.classList.toggle('narr', !c);
    whoEl.textContent = c ? c.name : '';
    whoEl.style.display = c ? '' : 'none';
    if (c) whoEl.style.color = c.color;
    moreEl.style.display = 'none';
    tw.start(line.text);
    if (line.sfx && audio) audio.sfx(line.sfx);
  }

  function showCard(c) {
    card.textContent = '';
    card.append(el('div', { class: 'no', text: c.no }), el('div', { class: 'nm', text: c.name }), el('div', { class: 'rule' }), el('div', { class: 'en', text: c.en || '' }));
    card.classList.add('on');
  }

  async function finish() {
    loop.stop(); offKeys();
    node.style.transition = 'opacity 0.9s ease'; node.style.opacity = '0';
    await wait(skipped ? 250 : 950);
    node.remove(); node = null; active = false; fx = null;
  }

  return {
    get active() { return active; },
    skip: skipAll,
    /** @param {any} seq a sequence from story/script.js @param {{ auto?: boolean }} [o] */
    async play(seq, o = {}) {
      skipped = false; autoOn = o.auto !== false; cur = 'a';
      build(); loop.start();
      await preload(seq.beats.map((b) => b.img));
      if (seq.card) {
        showCard(seq.card);
        await until(3.2);
        if (skipped) return finish();
        card.classList.remove('on');
        await until(0.9);
      }
      let first = true;
      for (const beat of seq.beats) {
        if (skipped) break;
        setBeat(beat, first); first = false;
        for (const line of beat.lines) {
          if (skipped) break;
          setLine(line);
          await until(Math.max(2.4, 1.3 + line.text.length * 0.17));
        }
        if (!skipped && beat.hold) await until(beat.hold);
      }
      await finish();
    },
  };
}
