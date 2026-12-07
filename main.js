// main.js — 白雪公主与七个小矮人：暗林冒险
// One pixelcore app (the pixel levels) under one DOM shell (story pictures, dialogue, notebook, HUD, menus).
import { createApp, createInput } from './engine/pixelcore.js';
import { createShell } from './src/shell/shell.js';
import { LEVELS } from './src/game/levels/index.js';

const canvas = document.getElementById('view');
const FRAME = { width: 480, height: 270 };

// One input map for the whole game: the three verbs that never change (move, interact, notebook) plus what a level adds.
const INPUT = createInput({
  actions: ['left', 'right', 'up', 'down', 'confirm', 'cancel', 'pause', 'interact', 'peek', 'jump', 'slide', 'attack', 'skill', 'special', 'probe', 'note', 'map'],
  keys: {
    ArrowLeft: ['left'], KeyA: ['left'], ArrowRight: ['right'], KeyD: ['right'],
    ArrowUp: ['up'], KeyW: ['up'], ArrowDown: ['down'], KeyS: ['down'],
    Enter: ['confirm', 'interact'], NumpadEnter: ['confirm', 'interact'], Space: ['confirm', 'jump'],
    KeyZ: ['confirm', 'attack'], KeyJ: ['attack'], KeyX: ['cancel', 'skill'], KeyK: ['skill'],
    KeyE: ['interact'], KeyQ: ['peek'], ShiftLeft: ['slide'], ShiftRight: ['slide'],
    KeyL: ['special'], KeyC: ['special'], KeyF: ['probe'],
    Escape: ['pause', 'cancel'], Backspace: ['cancel'], KeyP: ['pause'], KeyN: ['note'], Tab: ['note'], KeyM: ['map'],
  },
  padButtons: {
    0: ['confirm', 'jump'], 1: ['cancel', 'slide'], 2: ['attack'], 3: ['skill'], 4: ['peek'], 5: ['peek'],
    9: ['pause'], 12: ['up'], 13: ['down'], 14: ['left'], 15: ['right'],
  },
});

let shell = null;
// the scene behind the story pictures and the menus: nothing (the DOM layers cover the canvas)
const idleScene = () => ({ enter(a) { a.setLayers([]); }, render() {} });
const scenes = { idle: idleScene };
for (const name of Object.keys(LEVELS)) scenes[name] = (app, data) => shell.scene(name)(app, data);

const app = await createApp({
  canvas, ...FRAME, seed: 20261205,
  scenes, initial: 'idle', input: INPUT,
  audio: { manifest: {}, storageKey: 'snowwhite.audio' },
  onTick: () => { if (shell) shell.tick(); },
});
shell = createShell(app, LEVELS);
window.__game = { app, shell };          // debugging handle for the browser
app.start();
await shell.boot();
canvas.focus();
