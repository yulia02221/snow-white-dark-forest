// src/shell/shell.js — the game shell: save, chapter flow, and the bridge between the pixel levels (the engine's
// scenes) and everything that is not pixel (story pictures, dialogue, notebook, HUD, menus).
import { createStore } from '../../engine/pixelcore.js';
import { el, wait } from './ui.js';
import { createCutscene } from './cutscene.js';
import { createDialogue } from './dialogue.js';
import { createNotebook } from './notebook.js';
import { createHud } from './hud.js';
import { createMenus } from './menu.js';
import { createAudio } from './audio.js';
import { preload, cachedUrl } from './assets.js';
import { SEQUENCES, CHAPTERS } from '../story/script.js';
import { CAST } from '../story/cast.js';

const FLOW = [
  { id: 'prologue', seq: ['prologue'] },
  { id: 'level1', level: 'level1', pre: 'l1intro', post: 'l1outro' },
  { id: 'level2', level: 'level2', pre: 'l2intro', post: 'l2outro' },
  { id: 'level3', level: 'level3', pre: 'l3intro', post: 'l3outro' },
  { id: 'level4', level: 'level4', pre: 'l4intro', post: 'l4outro' },
  { id: 'level5', level: 'level5', pre: 'l5intro', post: 'l5outro' },
  { id: 'level6', level: 'level6', pre: 'l6intro', post: 'l6outro' },
  { id: 'finale', seq: ['finale'], credits: true },
];

const DEFAULTS = {
  started: false, chapter: 0, unlocked: 0,
  flags: {},            // per level results: l3 ('ok' | 'wrong'), l4 ('berries' | 'poison' | 'refused'), hero (a dwarf id)
  notebook: [],
  settings: { music: 0.6, sfx: 0.8, auto: true, quality: 'auto' },
};

/**
 * @param {any} app the pixelcore app
 * @param {Record<string, (app: any, ctx: any) => any>} levels name → scene factory
 */
export function createShell(app, levels) {
  const canvas = document.getElementById('view');
  const frame = document.getElementById('frame'), storyRoot = document.getElementById('story'), titleRoot = document.getElementById('title'), fadeEl = document.getElementById('fade');
  const stage = document.getElementById('stage');
  const loading = el('div', { class: 'load' }, el('div', { class: 't', text: '暗林冒险' }), el('div', { class: 'b' }, el('i')));
  stage.append(loading);

  const store = createStore({ key: 'snowwhite.save', version: 1, defaults: DEFAULTS });
  store.load();
  const save = store.data;
  const persist = () => { store.save(); };
  const audio = createAudio(app, save.settings);
  const cutscene = createCutscene(storyRoot, { audio });
  const dlg = createDialogue(frame, { audio });
  const notebook = createNotebook(frame, { audio, save, persist });
  const hud = createHud(frame, { audio, input: app.input, onNote: () => notebook.toggle(), onPause: () => openPause() });

  let running = false, inLevel = false, paused = false, blocked = 0, failing = false, finishing = false, levelCtx = null, lastKey = '';

  const applySettings = () => {
    audio.setVolumes(save.settings);
    const q = save.settings.quality, r = app.renderer;
    if (r && r.setAutoQuality) { if (q === 'auto') r.setAutoQuality(true); else { r.setAutoQuality(false); r.setQuality(q); } }
  };
  const setHero = (id) => { save.flags.hero = id; CAST.prince.portrait = `pt-prince-${id}`; persist(); };
  if (save.flags.hero) CAST.prince.portrait = `pt-prince-${save.flags.hero}`;

  const fade = (on, ms = 700) => { fadeEl.style.transitionDuration = `${ms}ms`; fadeEl.classList.toggle('on', on); return wait(ms + 30); };

  // ── the frame: the DOM layers that sit on the pixel picture follow the engine's letterboxed frame exactly
  function syncFrame() {
    const r = app.renderer;
    if (!r || !r.layout) return;
    const L = r.layout, rect = canvas.getBoundingClientRect();
    if (!rect.width || !canvas.width) return;
    const k = rect.width / canvas.width;
    const x = rect.left + L.x * k, y = rect.top + L.y * k, w = app.width * L.scale * k, h = app.height * L.scale * k;
    const key = `${x.toFixed(2)}|${y.toFixed(2)}|${w.toFixed(2)}|${h.toFixed(2)}`;
    if (key === lastKey) return;
    lastKey = key;
    // the DOM interface is sized in "u": 1 u = 1/170 of the pixel frame's height in a level (text stays readable next
    // to 24 px figures), 1/150 of the 16:9 story stage's height in cutscenes and on the title screen
    frame.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;--u:${h / 170}px`;
    const su = Math.max(window.innerHeight, window.innerWidth * 9 / 16) / 150;
    storyRoot.style.setProperty('--u', `${su}px`); titleRoot.style.setProperty('--u', `${su}px`);
  }

  // ── menus
  const menus = createMenus(titleRoot, { audio, save, persist, actions: {
    start: (i, fresh) => startFrom(i, fresh),
    resume: () => resume(),
    restart: () => { menus.clear(); paused = false; blocked = 0; if (levelCtx) levelCtx.restart(); },
    /** Skip the level: hand the story a neutral "skipped" result and move on. */
    skip: () => {
      menus.clear(); paused = false; blocked = 0;
      if (!levelCtx) return;
      const r = { skipped: true };
      if (levelCtx.level === 'level5') r.hero = save.flags.hero || 'doc';
      levelCtx.complete(r);
    },
    /** Back to the previous chapter: leave the level, then start the chapter before the current one again. */
    back: async () => {
      menus.clear();
      const k = Math.max(0, save.chapter - 1);
      await toTitle();
      startFrom(k, false);
    },
    notebook: () => { menus.clear(); paused = false; blocked = 0; notebook.open(); },
    quit: () => { menus.clear(); toTitle(); },
    applySettings,
  } });

  function openPause() {
    if (!inLevel || paused || dlg.open || failing || finishing) return;
    paused = true; blocked++;
    audio.ui('ui_back', 0.5);
    menus.pause();
  }
  function resume() { if (!paused) return; paused = false; blocked = Math.max(0, blocked - 1); menus.clear(); audio.ui('ui_select', 0.5); }

  window.addEventListener('keydown', (e) => {
    if (e.repeat || !inLevel || cutscene.active) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (dlg.open) return;                     // Esc closes a dialogue
      if (menus.open) return;                   // the menu handles its own Esc
      e.preventDefault(); openPause();
    } else if (e.code === 'KeyN' || e.code === 'Tab') {
      if (dlg.open || menus.open) return;
      e.preventDefault(); notebook.toggle();
    }
  });

  // ── levels
  /** What a level gets: the app, the HUD, dialogue, the notebook, sound, and complete / fail / restart. */
  function makeCtx(name, resolve) {
    const ctx = {
      app, save, level: name, hud, dlg, note: notebook, audio,
      get blocked() { return blocked > 0; },
      say: (lines, o) => { blocked++; return dlg.say(lines, o).finally(() => { blocked = Math.max(0, blocked - 1); }); },
      objective: (t) => hud.objective(t),
      hint: (h, s) => hud.hint(h, s),
      prompt: (t, k) => hud.prompt(t, k),
      toast: (t) => hud.toast(t),
      big: (t, bad) => hud.big(t, bad),
      /** File a clue; tells the player when it is new. */
      clue: (entry) => {
        const isNew = notebook.add(entry);
        if (isNew) { hud.toast('笔记已更新'); audio.chime('clue'); }
        return isNew;
      },
      sfx: (id, o) => audio.sfx(id, o),
      ui: (id, g) => audio.ui(id, g),
      tone: (voice, n, o) => audio.note(voice, n, o),
      music: (id, o) => audio.music(id, o),
      layer: (k, on) => audio.layer(k, on),
      ambience: (id, g) => audio.ambience(id, g),
      setHero,
      flag: (k, v) => { save.flags[k] = v; persist(); },
      /** The level is won: hand the result to the story and move on. */
      complete: (result) => {
        if (finishing) return;
        finishing = true; blocked++;
        hud.end(); audio.ambience(null); notebook.close();
        app.switchTo('idle', null, { out: 22, hold: 2, in: 1 }).then(() => {
          inLevel = false; finishing = false; blocked = 0; levelCtx = null;
          resolve(result);
        });
      },
      /** The level is lost: say why, fade, start the level again. */
      fail: async (text, o = {}) => {
        if (failing || finishing) return;
        failing = true; blocked++;
        if (text) hud.big(text, true);
        audio.sfx(o.sfx || 'death');
        await wait(o.after ?? 1700);
        await fade(true, 600);
        blocked = 0; failing = false;
        spawn(name, resolve);
        await wait(400);
        fade(false, 700);
      },
      restart: () => ctx.fail(null, { after: 0, sfx: 'ui_back' }),
    };
    return ctx;
  }

  function spawn(name, resolve, instant) {
    levelCtx = makeCtx(name, resolve);
    inLevel = true; paused = false;
    window.__dev = { ctx: levelCtx, save };          // debugging / automated playthrough handle
    if (instant) app.replace(name, { ctx: levelCtx }); else app.switchTo(name, { ctx: levelCtx }, { out: 1, hold: 2, in: 18 });
  }

  // ── flow
  async function playSeq(id) {
    const seq = SEQUENCES[id](save);
    if (seq.music) audio.music(seq.music, { fadeOut: 1.4 });
    await cutscene.play(seq, { auto: save.settings.auto });
  }

  async function startFrom(i, fresh) {
    if (running) return;
    running = true;
    if (fresh) { const s = save.settings; store.reset(); save.settings = s; save.started = true; persist(); }
    menus.clear();
    for (let k = i; k < FLOW.length; k++) {
      save.chapter = k; save.started = true; persist();
      const ch = FLOW[k];
      if (ch.seq) for (const id of ch.seq) await playSeq(id);
      if (ch.level) {
        await playSeq(ch.pre);
        const result = await new Promise((resolve) => { spawn(ch.level, resolve); fade(false, 500); });
        if (result !== undefined && result !== null) {
          save.flags[ch.id] = result;
          // the story branches read short flags; derive them from what the level returned
          if (ch.id === 'level3') save.flags.l3 = result.wrong ? 'wrong' : 'ok';
          if (ch.id === 'level4') {
            const acc = result.accepted || [], order = result.order || [], w = result.witches;
            const isWitch = (i) => (w ? w.includes(order[i]) : order[i] !== 'granny');
            const ateWitch = acc.some((v, i) => v && isWitch(i));
            const ateReal = acc.some((v, i) => v && !isWitch(i));
            save.flags.l4 = ateWitch ? 'poison' : ateReal ? 'berries' : 'refused';
            save.flags.l4exposed = (result.exposed || []).length;
            save.flags.l4perfect = !!result.perfect;
          }
          if (ch.id === 'level5' && result.hero) setHero(result.hero);
        }
        await playSeq(ch.post);
      }
      save.unlocked = Math.max(save.unlocked, k + 1); persist();
      // the credits bring their own black backdrop (the fade layer sits above the title layer and would hide them)
      if (ch.credits) { audio.music('credits', { fadeIn: 2 }); menus.credits(); break; }
    }
    if (!menus.open) await toTitle();
    running = false;
  }

  async function toTitle() {
    inLevel = false; paused = false; blocked = 0; failing = false; finishing = false; levelCtx = null; running = false;
    notebook.close(); dlg.say && hud.end(); audio.ambience(null); cutscene.skip();
    await fade(true, 500);
    await app.switchTo('idle', null, { out: 2, hold: 1, in: 1 });
    audio.music('title', { fadeIn: 2.2 });
    menus.title();
    fade(false, 900);
  }

  /** The scene factory to register for a level (the shell pauses its update while a dialogue or menu is open). */
  function scene(name) {
    return (a, data) => {
      const ctx = (data && data.ctx) || makeCtx(name, () => {});
      const scene = levels[name](a, ctx);
      const update = scene.update;
      // The key that closed a dialogue (Enter / E) is also the level's "interact": skip the ticks right after a
      // dialogue so that press cannot leak into the level and trigger an interaction the player did not mean.
      let settle = 0;
      scene.update = (dt, app2) => {
        if (blocked > 0) { settle = 2; return; }
        if (settle > 0) { settle--; return; }
        if (update) update.call(scene, dt, app2);
      };
      return scene;
    };
  }

  /** A scene that draws nothing: what the engine shows behind the story pictures and the menus. */
  function idleScene() {
    return {
      enter(a) { a.setLayers([]); },
      render() {},
    };
  }

  return {
    scene, idleScene,
    /** once per fixed tick */
    tick() { syncFrame(); audio.update(); store.tick(); },
    async boot() {
      syncFrame(); applySettings();
      await preload(['title']);
      loading.classList.add('off'); setTimeout(() => loading.remove(), 700);
      audio.music('title', { fadeIn: 2.5 });
      menus.title();
      window.addEventListener('resize', syncFrame);
      // development: index.html?level=level3 jumps straight into a level (add &hero=doc for the chosen dwarf,
      // &flags=a:1,b:2 for save flags, &mute=1 to silence it)
      const q = new URLSearchParams(location.search);
      const lv = q.get('level');
      if (lv && levels[lv]) {
        if (q.get('hero')) save.flags.hero = q.get('hero');
        if (q.get('flags')) for (const kv of q.get('flags').split(',')) { const [k, v] = kv.split(':'); save.flags[k] = v === undefined ? true : (v === 'true' ? true : v === 'false' ? false : v); }
        if (q.get('mute')) { save.settings.mute = true; applySettings(); }
        persist();
        menus.clear(); audio.music(null);
        spawn(lv, () => {}, true);
        fade(false, 300);
        window.__dev = { ctx: levelCtx, save };
      }
    },
    get save() { return save; },
  };
}
