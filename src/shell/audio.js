// src/shell/audio.js — music and sound on top of the engine's procedural audio (no audio files).
// Music is data: one step sequencer per chapter, written around a single theme (the "light" motif, D minor) that
// returns in F major for the finale. Layers can be brought in while a track plays (Level 5 adds a layer per shard).
import { createSequencer } from '../../engine/pixelcore.js';

// ── composition helpers (16 steps per bar) ──────────────────────────────────────────────
const bar = (notes) => notes.concat(new Array(16 - notes.length).fill(null));
const pad = (list) => list.flatMap((n) => bar([n]));
const roots = (list) => list.flatMap((n) => bar([n]));
const ARP = {
  Dm: ['D3', 'A3', 'D4', 'A3', 'F3', 'A3', 'D4', 'A3'], Bb: ['Bb2', 'F3', 'Bb3', 'F3', 'D3', 'F3', 'Bb3', 'F3'],
  F: ['F3', 'C4', 'F4', 'C4', 'A3', 'C4', 'F4', 'C4'], C: ['C3', 'G3', 'C4', 'G3', 'E3', 'G3', 'C4', 'G3'],
  Gm: ['G2', 'D3', 'G3', 'D3', 'Bb2', 'D3', 'G3', 'D3'], A: ['A2', 'E3', 'A3', 'E3', 'C#3', 'E3', 'A3', 'E3'],
  DmHi: ['D5', 'A5', 'D6', 'A5', 'F5', 'A5', 'D6', 'A5'], BbHi: ['Bb4', 'F5', 'Bb5', 'F5', 'D5', 'F5', 'Bb5', 'F5'],
  FHi: ['F5', 'C6', 'F6', 'C6', 'A5', 'C6', 'F6', 'C6'], CHi: ['C5', 'G5', 'C6', 'G5', 'E5', 'G5', 'C6', 'G5'],
};
const arp8 = (chords) => chords.flatMap((c) => ARP[c].flatMap((n) => [n, null]));
const up = (list) => list.map((n) => (n ? n.replace(/(\d)/, (d) => String(+d + 1)) : null));

// The theme ("光"): 1 3 5 4 3 | 3 · 1 | 1 3 5 7 6 | 5 · 2   (D minor; the finale turns it into F major)
const THEME_MINOR = [
  bar(['D4', null, null, 'F4', null, null, 'A4', null, null, null, null, null, 'G4', null, 'F4']),
  bar(['F4', null, null, null, null, null, 'D4']),
  bar(['D4', null, null, 'F4', null, null, 'A4', null, null, null, null, null, 'C5', null, 'Bb4']),
  bar(['G4', null, null, null, null, null, null, null, 'E4']),
];
const THEME_MAJOR = [
  bar(['F4', null, null, 'A4', null, null, 'C5', null, null, null, null, null, 'Bb4', null, 'A4']),
  bar(['A4', null, null, null, null, null, 'F4']),
  bar(['Bb4', null, null, 'D5', null, null, 'F5', null, null, null, null, null, 'G5', null, 'F5']),
  bar(['C5', null, null, null, null, null, null, null, 'G4']),
];
const L3_TUNE = [
  bar(['C5', null, null, 'A4', null, null, 'F4', null, null, null, 'A4', null, 'C5']),
  bar(['E5', null, null, 'D5', null, null, 'C5']),
  bar(['D5', null, null, 'F5', null, null, 'A5', null, null, null, 'F5', null, 'D5']),
  bar(['C5']),
];

export const TRACKS = {
  title: { bpm: 66, tracks: [
    { voice: 'pad', steps: pad(['D3', 'Bb2', 'F3', 'C3']), len: 16, gain: 0.3 },
    { voice: 'bowed', steps: roots(['D2', 'Bb1', 'F2', 'C2']), len: 16, gain: 0.26 },
    { voice: 'bell', steps: THEME_MINOR.flat(), len: 4, gain: 0.4 },
    { voice: 'pluck', steps: arp8(['Dm', 'Bb', 'F', 'C']), len: 2, gain: 0.15 },
  ] },
  prologue: { bpm: 56, tracks: [
    { voice: 'pad', steps: pad(['D2', 'D2', 'A2', 'A2']), len: 16, gain: 0.32 },
    { voice: 'bowed', steps: roots(['D2', 'D2', 'F2', 'E2']), len: 14, gain: 0.2 },
    { voice: 'bell', steps: [bar(['A5']), bar([]), bar(['F5', null, null, null, null, null, null, null, null, null, null, null, null, null, null, null]), bar(['E5', null, null, null, null, null, null, null, null, null, null, null, 'D5'])].flat(), len: 8, gain: 0.26 },
    { voice: 'kick', steps: 'x..x............', gain: 0.5 },
  ] },
  // Level 1 — the maze: low strings, an irregular pulse
  l1: { bpm: 88, tracks: [
    { voice: 'bowed', steps: 'x.x.x.x.x.x.x.x.', notes: ['D2', 'D2', 'F2', 'D2', 'E2', 'D2', 'F2', 'E2'], len: 2, gain: 0.28 },
    { voice: 'pad', steps: pad(['D3', 'D3', 'G2', 'A2']), len: 16, gain: 0.24 },
    { voice: 'kick', steps: 'x..x....x.......', gain: 0.55 },
    { voice: 'snare', steps: '....x.......x.x.', gain: 0.22 },
    { voice: 'pluck', steps: 'x..x..x.x..x..x.x..x..x.x..x..x.', notes: ['A4', 'D5', 'C5', 'A4', 'F4', 'A4', 'E5', 'D5', 'A4', 'D5', 'C5', 'Bb4', 'A4', 'F4', 'E4', 'D4'], len: 2, gain: 0.2 },
    { voice: 'hat', steps: '..x...x...x...x.', gain: 0.1 },
  ] },
  // Level 1 — chased: the same pulse, driven
  l1chase: { bpm: 132, tracks: [
    { voice: 'bowed', steps: 'x.x.x.x.x.x.x.x.', notes: ['D2', 'D2', 'F2', 'D2', 'A2', 'D2', 'F2', 'E2'], len: 2, gain: 0.28 },
    { voice: 'kick', steps: 'x...x...x...x.x.', gain: 0.6 },
    { voice: 'snare', steps: '....x.......x...', gain: 0.36 },
    { voice: 'hat', steps: 'x.x.x.x.x.x.x.x.', gain: 0.16 },
    { voice: 'pluck', steps: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.', notes: ['D5', 'F5', 'A5', 'G5', 'F5', 'E5', 'D5', 'C5', 'D5', 'F5', 'A5', 'C6', 'Bb5', 'A5', 'G5', 'E5'], len: 2, gain: 0.22 },
  ] },
  // Level 2 — the run
  l2: { bpm: 148, tracks: [
    { voice: 'kick', steps: 'x...x...x...x...', gain: 0.6 },
    { voice: 'snare', steps: '....x.......x...', gain: 0.38 },
    { voice: 'hat', steps: 'x.x.x.x.x.x.x.xX', gain: 0.18 },
    { voice: 'bass', steps: 'x.x.x.x.x.x.x.x.', notes: ['D2', 'D2', 'F2', 'D2', 'A2', 'D2', 'F2', 'E2'], len: 2, gain: 0.46 },
    { voice: 'pluck', steps: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.', notes: ['D5', 'F5', 'A5', 'G5', 'F5', 'E5', 'D5', 'C5', 'D5', 'F5', 'A5', 'C6', 'Bb5', 'A5', 'G5', 'E5'], len: 2, gain: 0.24 },
    { voice: 'pad', steps: pad(['D3', 'Bb2']), len: 16, gain: 0.2 },
  ] },
  // Level 3 — the cabin, morning
  l3: { bpm: 100, tracks: [
    { voice: 'pluck', steps: arp8(['F', 'C', 'Dm', 'Bb']), len: 2, gain: 0.28 },
    { voice: 'bass', steps: roots(['F2', 'C2', 'D2', 'Bb1']), len: 8, gain: 0.28 },
    { voice: 'lead', steps: L3_TUNE.flat(), len: 3, gain: 0.2 },
    { voice: 'hat', steps: 'x...x...x...x...', gain: 0.08 },
  ] },
  // Level 3 — evening, someone is lying
  l3b: { bpm: 84, tracks: [
    { voice: 'pad', steps: pad(['D3', 'D3', 'Bb2', 'A2']), len: 16, gain: 0.26 },
    { voice: 'pluck', steps: 'x.....x...x.....x.....x...x...x.', notes: ['D4', 'F4', 'E4', 'A4', 'D4', 'F4', 'E4', 'C#4'], len: 3, gain: 0.18 },
    { voice: 'kick', steps: 'x.....x.........', gain: 0.4 },
    { voice: 'bowed', steps: roots(['D2', 'D2', 'Bb1', 'A1']), len: 16, gain: 0.18 },
  ] },
  // Level 4 — three knocks: almost nothing, a heart, a wind
  l4: { bpm: 54, tracks: [
    { voice: 'kick', steps: 'x..x............', gain: 0.55 },
    { voice: 'pad', steps: pad(['D2', 'D2', 'D2', 'D2']), len: 16, gain: 0.18 },
    { voice: 'bowed', steps: [bar(['E3', null, 'F3']), bar([]), bar([]), bar([])].flat(), len: 20, gain: 0.14 },
    { voice: 'bell', steps: [bar([]), bar(['A5']), bar([]), bar(['Bb5'])].flat(), len: 8, gain: 0.1 },
  ] },
  // Level 5 — the trial: one layer per shard (indices below)
  l5: { bpm: 104, tracks: [
    { voice: 'pad', steps: pad(['D3', 'Bb2', 'F3', 'C3']), len: 16, gain: 0.28 },
    { voice: 'bass', steps: roots(['D2', 'Bb1', 'F2', 'C2']), len: 8, gain: 0.28 },
    { voice: 'pluck', steps: arp8(['Dm', 'Bb', 'F', 'C']), len: 2, gain: 0.2, mute: true },          // 2: shard 1
    { voice: 'bowed', steps: up(THEME_MINOR.flat()), len: 3, gain: 0.24, mute: true },               // 3: shard 2
    { voice: 'kick', steps: 'x...x...x...x...', gain: 0.5, mute: true },                              // 4: shard 3
    { voice: 'snare', steps: '....x.......x...', gain: 0.28, mute: true },                            // 5
    { voice: 'hat', steps: '..x...x...x...x.', gain: 0.12, mute: true },                              // 6
    { voice: 'bell', steps: arp8(['DmHi', 'BbHi', 'FHi', 'CHi']), len: 2, gain: 0.08, mute: true },   // 7: shard 4
  ] },
  // Level 6 — the castle
  l6: { bpm: 132, tracks: [
    { voice: 'kick', steps: 'x..x..x.x...x...', gain: 0.6 },
    { voice: 'snare', steps: '....x.......x..x', gain: 0.4 },
    { voice: 'hat', steps: 'x.x.x.x.x.x.x.x.', gain: 0.18 },
    { voice: 'bass', steps: 'x.xxx.xxx.xxx.xx', notes: ['D2', 'D2', 'D2', 'F2', 'D2', 'D2', 'A2', 'D2', 'Bb1', 'Bb1', 'Bb1', 'D2', 'G1', 'G1', 'A1', 'A1'], len: 1, gain: 0.44 },
    { voice: 'bowed', steps: pad(['D3', 'Bb2', 'G2', 'A2']), len: 16, gain: 0.28 },
    { voice: 'pluck', steps: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.', notes: ['D5', 'F5', 'A5', 'G5', 'F5', 'E5', 'D5', 'C5', 'D5', 'F5', 'A5', 'C6', 'Bb5', 'A5', 'G5', 'E5'], len: 2, gain: 0.24 },
    { voice: 'organ', steps: pad(['D4', 'Bb3', 'G3', 'A3']), len: 16, gain: 0.1 },
  ] },
  // Level 6 — the rooftop: the whole orchestra
  boss: { bpm: 144, tracks: [
    { voice: 'kick', steps: 'x..x..x.x..x..x.', gain: 0.64 },
    { voice: 'snare', steps: '....x.......x.xx', gain: 0.42 },
    { voice: 'hat', steps: 'xxxxxxxxxxxxxxxx', gain: 0.12 },
    { voice: 'bass', steps: 'xxxxxxxxxxxxxxxx', notes: ['D2', 'D2', 'D3', 'D2', 'F2', 'D2', 'A2', 'D2', 'Bb1', 'Bb1', 'Bb2', 'Bb1', 'G1', 'G1', 'A1', 'C#2'], len: 1, gain: 0.42 },
    { voice: 'bowed', steps: pad(['D3', 'Bb2', 'G2', 'A2']), len: 16, gain: 0.3 },
    { voice: 'organ', steps: pad(['D4', 'Bb3', 'G3', 'A3']), len: 16, gain: 0.12 },
    { voice: 'pluck', steps: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.', notes: ['D5', 'F5', 'A5', 'G5', 'F5', 'E5', 'D5', 'C5', 'D5', 'F5', 'A5', 'C6', 'Bb5', 'A5', 'G5', 'E5'], len: 2, gain: 0.22 },
    { voice: 'bell', steps: [bar(['D6', null, null, null, null, null, 'A5']), bar(['Bb5', null, null, null, null, null, 'F5']), bar(['G5', null, null, null, null, null, 'Bb5']), bar(['A5', null, null, null, null, null, 'C#6'])].flat(), len: 4, gain: 0.12 },
  ] },
  // Finale — the theme in major: one flute, one guitar
  finale: { bpm: 76, tracks: [
    { voice: 'lead', steps: THEME_MAJOR.flat(), len: 4, gain: 0.26 },
    { voice: 'pluck', steps: arp8(['F', 'Dm', 'Bb', 'C']), len: 2, gain: 0.22 },
    { voice: 'bass', steps: roots(['F2', 'D2', 'Bb1', 'C2']), len: 12, gain: 0.24 },
    { voice: 'pad', steps: pad(['F3', 'D3', 'Bb2', 'C3']), len: 16, gain: 0.18 },
  ] },
};
TRACKS.credits = TRACKS.finale;

/**
 * @param {any} app the pixelcore app (app.audio) @param {{ music: number, sfx: number }} volumes 0..1
 */
export function createAudio(app, volumes) {
  const A = app.audio;
  const vol = { music: volumes.music, sfx: volumes.sfx, ui: volumes.sfx };
  const fade = { v: 0, target: 0, rate: 1 };
  let seq = null, cur = null, pending = null, amb = null;
  const now = () => app.loop.frame / 60;
  const apply = () => { A.setVolume('music', fade.v * vol.music); A.setVolume('sfx', vol.sfx); A.setVolume('ui', vol.ui); };
  apply();

  function start(id, o) {
    cur = id; pending = null;
    const def = TRACKS[id];
    seq = def ? createSequencer({ bpm: def.bpm, stepsPerBeat: 4, start: now() + 0.06, tracks: def.tracks.map((t) => ({ ...t })) }) : null;
    fade.target = def ? 1 : 0;
    fade.rate = 1 / Math.max(0.05, o.fadeIn ?? 1.6);
    if (o.layers) for (const k in o.layers) if (seq) seq.mute(+k, !o.layers[k]);
  }

  return {
    /** Cross-fade to a track (null = silence). */
    music(id, o = {}) {
      if (id === cur && !o.restart) return;
      if (!seq || !cur) { start(id, o); return; }
      pending = { id, o };
      fade.target = 0; fade.rate = 1 / Math.max(0.05, o.fadeOut ?? 1.2);
    },
    /** Bring a layer of the running track in or out (Level 5). */
    layer(k, on) { if (seq) seq.mute(k, !on); },
    get track() { return cur; },
    /** A looping ambience bed ('wind', 'rain', 'fire', 'water', 'hum'...). */
    ambience(id, gain = 0.5) {
      if (amb) { amb.stop(0.8); amb = null; }
      if (id) amb = A.loop(id, { gain });
    },
    sfx(id, o) { return A.play(id, o); },
    ui(id, gain) { return A.ui(id, gain); },
    note(voice, n, o) { return A.note(voice, n, o); },
    /** A heartbeat (two low drums); `rate` 1 = calm, 1.6 = frightened. */
    beat(rate = 1, gain = 0.6) {
      A.note('kick', 0, { gain, len: 0.22 });
      A.note('kick', 0, { gain: gain * 0.7, len: 0.2, delay: 0.16 / rate });
    },
    /** A rising chime (shards, clues). */
    chime(kind = 'clue') {
      const seqs = { clue: ['A5', 'D6'], shard: ['D5', 'A5', 'D6', 'F#6'], good: ['F5', 'A5', 'C6'], bad: ['D5', 'C#5', 'Bb4'], shard5: ['D5', 'F#5', 'A5', 'D6', 'F#6', 'A6'] };
      (seqs[kind] || seqs.clue).forEach((n, i) => A.note('bell', n, { gain: 0.32, delay: i * 0.11, len: 0.6 }));
    },
    setVolumes(v) { vol.music = v.music; vol.sfx = v.sfx; vol.ui = v.sfx; apply(); },
    /** once per fixed tick */
    update() {
      if (fade.v !== fade.target) {
        const d = fade.rate / 60;
        fade.v = fade.v < fade.target ? Math.min(fade.target, fade.v + d) : Math.max(fade.target, fade.v - d);
        apply();
        if (fade.v === 0 && pending) start(pending.id, pending.o);
      }
      if (seq) seq.update(now(), A);
    },
  };
}
