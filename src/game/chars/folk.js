// src/game/chars/folk.js — the castle folk and the forest visitors: guards, the huntsman, the queen, the prince,
// the three old women of level 4 and the assassin.
import { createBiped, Z } from '../../../engine/pixelcore.js';
import * as C from './palette.js';
import { createActor, hands } from './actor.js';
import { detailParts, drawDetail } from './detail.js';

/** A helmeted guard with a spear held upright. `dark` = the corrupted servant of level 6 (green fire in the eyes). */
export function createGuard(o = {}) {
  const H = 38, hs = 0.3, bw = 1.12, limb = 1.26, r = (hs * H) / 2;
  const sw = 0.17 * H * bw, hipV = (H - 2 * r) * 0.47 + 0.5;
  const dark = !!o.dark;
  const DETAIL = { buckle: C.GOLD, buckleBase: 2, cuff: dark ? C.CROWN_IRON : C.CHAIN, cuffBase: 2, puff: dark ? C.CROWN_IRON : C.STEEL, puffBase: dark ? 2 : 3, shine: dark ? C.CROWN_IRON : C.STEEL, shineBase: dark ? 3 : 4, limb };
  const R = createBiped({
    H, head: hs, build: bw, hem: 0.34, belt: true, folds: 2, limb,
    skin: dark ? C.DARK_SERVANT : C.SKIN_TAN, top: dark ? C.DARK_SERVANT : C.TABARD_RED,
    legs: dark ? C.DARK_SERVANT : C.CHAIN, shoes: dark ? C.CROWN_IRON : C.LEATHER,
    hair: dark ? C.DARK_SERVANT : C.BEARD_BROWN, outline: C.INK, brow: dark ? C.FIRE_GREEN[2] : C.BEARD_BROWN[0],
    face: true, z: Z.ACTOR, name: dark ? 'servant' : 'guard',
    parts: {
      helm: { ramp: dark ? C.CROWN_IRON : C.STEEL, layer: 'head' },
      crest: { ramp: dark ? C.FIRE_GREEN : C.TABARD_RED, layer: 'head' },
      emblem: { ramp: dark ? C.FIRE_GREEN : C.GOLD, base: 2, layer: 'body', flat: true },
      shaft: { ramp: C.WOOD_SHAFT, layer: 'front' },
      tip: { ramp: dark ? C.CROWN_IRON : C.STEEL, layer: 'front' },
      ...detailParts(DETAIL),
    },
    add(fig, J, layer) {
      drawDetail(fig, J, layer, R.dims, DETAIL);
      const f = fig.front, u = J.headU, v = J.headV;
      if (layer === 'body' && f > -0.2) {
        // the device on the tabard
        fig.z(0);
        fig.ellipse(J.chestU + 0.01 * H, J.chestV - 0.045 * H, 1.5, 1.5, fig.part.emblem, 0);
      }
      if (layer === 'head') {
        fig.z(0); fig.solid(0.95);
        fig.ellipse(u - r * 0.05, v + r * 0.6, r * 1.08, r * 0.58, fig.part.helm, 0);
        fig.solid(0);
        if (f > -0.2) fig.capsule(u + r * 0.7, v + r * 0.35, u + r * 0.8, v - r * 0.2, 0.6, 0.5, fig.part.helm);   // the nasal bar
        fig.capsule(u - r * 0.1, v + r * 1.1, u - r * 0.4, v + r * 1.5, r * 0.32, r * 0.2, fig.part.crest);
      }
      if (layer === 'front') {
        const hu = J.handU[0], hv = J.handV[0];
        fig.z(J.sz);
        fig.capsule(hu, hv - 6, hu, hv + 13, 0.6, 0.6, fig.part.shaft);
        fig.capsule(hu, hv + 13, hu, hv + 17, 1.3, 0.3, fig.part.tip);
        fig.z(0);
      }
    },
  });
  const actor = createActor(R, { half: 0.18, seed: 3.1, ...(o.actor || {}) });
  actor.s.fixed.hands = hands(sw * 0.5 + 1.2, hipV + 0.11 * H);
  actor.s.fixed.swing = 0;                       // the spear arm does not swing
  return actor;
}

/** The huntsman: green hood, fur collar, brown beard. */
export function createHunter(o = {}) {
  const H = 39, hs = 0.29, bw = 1.26, limb = 1.26, r = (hs * H) / 2;
  const sw = 0.17 * H * bw;
  const DETAIL = { buckle: C.GOLD, buckleBase: 2, cuff: C.HUNT_GREEN, cuffBase: 3, shine: C.HUNT_GREEN, shineBase: 4, limb };
  const R = createBiped({
    H, head: hs, build: bw, hem: 0.36, belt: true, folds: 2, limb,
    skin: C.SKIN_TAN, top: C.HUNT_GREEN, legs: C.LEATHER, shoes: C.BOOT, hair: C.BEARD_BROWN,
    outline: C.INK, brow: C.BEARD_BROWN[0], face: true, z: Z.ACTOR, name: 'hunter',
    parts: {
      hood: { ramp: C.HUNT_GREEN, layer: 'head' },
      beard: { ramp: C.BEARD_BROWN, layer: 'head' },
      fur: { ramp: C.FUR, layer: 'body' },
      knife: { ramp: C.STEEL, layer: 'front' },
      grip: { ramp: C.LEATHER, layer: 'front' },
      ...detailParts(DETAIL),
    },
    add(fig, J, layer) {
      drawDetail(fig, J, layer, R.dims, DETAIL);
      const f = fig.front, u = J.headU, v = J.headV;
      if (layer === 'body') {
        fig.z(0); fig.solid(1.15 * bw);
        fig.ellipse(J.chestU, J.chestV + 0.015 * H, sw * 1.12, 0.075 * H, fig.part.fur, -J.bow);
        fig.solid(0);
      }
      if (layer === 'head') {
        if (f > -0.2) fig.capsule(u + r * 0.2, v - r * 0.95, u + r * 0.12, v - r * 1.45, r * 0.82, r * 0.5, fig.part.beard);
        fig.z(0); fig.solid(0.95);
        if (f < -0.25) fig.ellipse(u, v + r * 0.05, r * 1.1, r * 1.02, fig.part.hood, 0);          // from behind the hood is the whole head
        else fig.ellipse(u - r * 0.06, v + r * 0.74, r * 1.1, r * 0.55, fig.part.hood, 0);
        fig.solid(0);
        if (Math.abs(f) < 0.8) fig.capsule(u - r * 0.82, v + r * 0.5, u - r * 0.88, v - r * 0.6, r * 0.42, r * 0.3, fig.part.hood);
        if (f > -0.25) for (const s of [1, -1]) { fig.z(s * r * 0.98); fig.capsule(u - r * 0.1, v + r * 0.45, u - r * 0.05, v - r * 0.55, r * 0.3, r * 0.22, fig.part.hood); }
        fig.z(0);
      }
      if (layer === 'front') {
        // the hunting knife at the belt
        const hu = J.hipU + sw * 0.55, hv = J.hipV + 0.06 * H;
        fig.z(J.sz);
        fig.capsule(hu, hv + 1.5, hu - 0.6, hv - 2.6, 0.8, 0.5, fig.part.knife);
        fig.capsule(hu + 0.2, hv + 1.6, hu, hv + 3, 0.8, 0.8, fig.part.grip);
        fig.z(0);
      }
    },
  });
  return createActor(R, { half: 0.18, seed: 5.3, ...(o.actor || {}) });
}

/** The queen: tall, gaunt, floor-length violet gown, high collar, a crown of iron spikes. */
export function createQueen(o = {}) {
  const H = 44, hs = 0.27, bw = 0.92, limb = 1.1, r = (hs * H) / 2;
  const sw = 0.17 * H * bw, hw = 0.14 * H * bw;
  const HAIR_L = 0.34 * H;
  const US = new Float64Array(8), VS = new Float64Array(8);
  const DETAIL = { cuff: C.GOWN_VIOLET, cuffBase: 4, trim: C.GOWN_VIOLET, trimBase: 1, shine: C.HAIR_BLACK, shineBase: 3, limb };
  const R = createBiped({
    H, head: hs, build: bw, hem: 0.03, folds: 3, sleeve: 'long', limb,
    skin: C.SKIN_PALE, top: C.GOWN_VIOLET, legs: C.GOWN_VIOLET, shoes: C.GOWN_VIOLET,
    hair: C.HAIR_BLACK, outline: C.INK, brow: C.HAIR_BLACK[0], face: true, z: Z.ACTOR, name: 'queen',
    parts: {
      crown: { ramp: C.CROWN_IRON, layer: 'head' }, collar: { ramp: C.GOWN_VIOLET, layer: 'body' },
      skirt: { ramp: C.GOWN_VIOLET, layer: 'body' }, brooch: { ramp: C.GOLD, base: 2, layer: 'body', flat: true },
      ...detailParts(DETAIL),
    },
    add(fig, J, layer) {
      drawDetail(fig, J, layer, R.dims, DETAIL);
      const u = J.headU, v = J.headV, f = fig.front, side = 1 - Math.abs(f);
      if (layer === 'back' && f >= 0.5) {
        fig.z(0);
        fig.capsule(u, v - r * 0.2, u, v - r * 0.3 - HAIR_L, r * 1.0, r * 0.8, fig.part.hair);
      }
      if (layer === 'body') {
        // the bell of the gown: from the waist flaring to the floor
        fig.z(0); fig.solid(1.15 * bw);
        US[0] = J.hipU - hw * 0.95; VS[0] = J.hipV + 0.06 * H;
        US[1] = J.hipU + hw * 0.95; VS[1] = J.hipV + 0.06 * H;
        US[2] = J.hipU + (hw + 0.13 * H) * (1.15 - 0.4 * side); VS[2] = 0.04 * H;
        US[3] = J.hipU - (hw + 0.15 * H) * (1.2 - 0.4 * side); VS[3] = 0.02 * H;
        fig.poly(US, VS, 4, fig.part.skirt);
        fig.solid(0);
        for (const s of [1, -1]) {
          fig.z(s * r * 0.92);
          fig.capsule(J.chestU - r * 0.3, J.chestV + 0.03 * H, J.headU - r * 0.6, J.headV + r * 0.8, r * 0.36, r * 0.1, fig.part.collar);
        }
        fig.z(0);
        if (f > -0.2) fig.ellipse(J.chestU + 0.01 * H, J.chestV - 0.02 * H, 1.4, 1.4, fig.part.brooch, 0);
      }
      if (layer === 'head') {
        fig.z(0);
        if (f < 0.5) {
          const cu = -0.6 * r * side, rr = 0.62 * r + 0.34 * r * (1 - side);
          fig.capsule(u + cu, v + r * 0.05, u + cu - 0.15 * r * side, v - r * 0.3 - HAIR_L, rr, rr * 0.68, fig.part.hair);
        }
        fig.solid(0.95);
        fig.ellipse(u, v + r * 0.84, r * 0.98, r * 0.2, fig.part.crown, 0);
        fig.solid(0);
        fig.capsule(u, v + r * 0.95, u, v + r * 1.9, r * 0.3, r * 0.08, fig.part.crown);
        for (const s of [1, -1]) { fig.z(s * r * 0.58); fig.capsule(u, v + r * 0.9, u, v + r * 1.6, r * 0.28, r * 0.08, fig.part.crown); }
        fig.z(0);
      }
    },
  });
  const actor = createActor(R, { half: 0.16, seed: 7.7, ...(o.actor || {}) });
  actor.s.fixed.swing = 0.15;
  return actor;
}

/** The prince: white cloak, navy tunic, the sash and hair of the dwarf he was. */
const PRINCE_LOOK = {
  doc: { hair: C.BEARD_WHITE, sash: C.HAT_TEAL }, grumpy: { hair: C.HAIR_BLACK, sash: C.HAT_RED },
  happy: { hair: C.BEARD_AUBURN, sash: C.HAT_ORANGE }, sleepy: { hair: C.BEARD_GREY, sash: C.HAT_LAVENDER },
  bashful: { hair: C.BEARD_BROWN, sash: C.HAT_GREEN }, sneezy: { hair: C.BEARD_WHITE, sash: C.HAT_MUSTARD },
  dopey: { hair: C.BEARD_BROWN, sash: C.HAT_PURPLE },
};
export function createPrince(dwarfId = 'doc', o = {}) {
  const look = PRINCE_LOOK[dwarfId] ?? PRINCE_LOOK.doc;
  const H = 40, hs = 0.28, bw = 1.04, limb = 1.15, r = (hs * H) / 2;
  const hipV = (H - 2 * r) * 0.47 + 0.5, shV = H - 2 * r - 0.01 * H;
  const hemV = Math.max(0.5, 0.34 * H), waistV = Math.max(hipV + 0.04 * H, hemV + 0.02 * H);
  const sw = 0.17 * H * bw, hw = 0.14 * H * bw, flare = Math.max(0, hipV - hemV) * 0.28;
  const US = new Float64Array(8), VS = new Float64Array(8);
  const DETAIL = { collar: C.CLOAK_WHITE, collarBase: 4, cuff: C.TUNIC_NAVY, cuffBase: 4, buckle: C.GOLD, buckleBase: 2, shine: look.hair, shineBase: 3, limb };
  const R = createBiped({
    H, head: hs, build: bw, hem: 0.34, belt: true, folds: 2, limb,
    skin: C.SKIN_FAIR, top: C.TUNIC_NAVY, legs: C.TROUSER, shoes: C.BOOT, hair: look.hair, hairLen: 0.06,
    outline: C.INK, face: true, z: Z.HERO, name: 'prince',
    parts: {
      cloak: { ramp: C.CLOAK_WHITE, layer: 'back' }, sash: { ramp: look.sash, layer: 'body' },
      blade: { ramp: C.STEEL, layer: 'front' }, guard: { ramp: C.GOLD, layer: 'front' }, lamp: { ramp: C.GOLD, layer: 'front' },
      ...detailParts(DETAIL),
    },
    add(fig, J, layer) {
      drawDetail(fig, J, layer, R.dims, DETAIL);
      const f = fig.front, back = f < -0.2, side = 1 - Math.abs(f);
      if ((layer === 'back' && !back) || (layer === 'body' && back)) {
        const cu = -0.5 * sw * side, sv = shV - 0.01 * H;
        fig.z(0); fig.solid(1.15 * bw);
        US[0] = cu - sw * 1.25; VS[0] = sv;
        US[1] = cu + sw * 1.15; VS[1] = sv;
        US[2] = cu + (hw + 0.1 * H) * (1.2 - 0.35 * side); VS[2] = 0.2 * H;
        US[3] = cu - (hw + 0.12 * H) * (1.25 - 0.35 * side); VS[3] = 0.17 * H;
        fig.poly(US, VS, 4, fig.part.cloak);
        fig.solid(0);
      }
      if (layer === 'body' && !back) {
        // the sash: a band at the waist
        fig.z(0); fig.solid(1.15 * bw);
        US[0] = J.hipU - hw * 1.08; VS[0] = J.hipV + 0.1 * H;
        US[1] = J.hipU + hw * 1.05; VS[1] = J.hipV + 0.1 * H;
        US[2] = J.hipU + hw * 1.08; VS[2] = J.hipV + 0.03 * H;
        US[3] = J.hipU - hw * 1.1; VS[3] = J.hipV + 0.03 * H;
        fig.poly(US, VS, 4, fig.part.sash);
        fig.solid(0);
      }
      if (layer === 'front') {
        // the sword in the near hand, the miner's lantern at the far hip
        const hu = J.handU[0], hv = J.handV[0];
        fig.z(J.sz);
        fig.capsule(hu + 0.4, hv + 1, hu + 2.2, hv - 7, 0.75, 0.45, fig.part.blade);
        fig.capsule(hu - 1.2, hv + 0.6, hu + 1.6, hv + 1.4, 0.7, 0.7, fig.part.guard);
        fig.z(0);
        fig.z(-J.sz);
        fig.capsule(J.hipU - hw * 0.5, J.hipV + 0.02 * H, J.hipU - hw * 0.5, J.hipV - 0.06 * H, 1.2, 1.4, fig.part.lamp);
        fig.z(0);
      }
    },
  });
  const actor = createActor(R, { half: 0.19, seed: 9.1, ...(o.actor || {}) });
  actor.s.fixed.hands = hands(sw * 0.5 + 1.4, hipV + 0.06 * H);
  actor.s.fixed.swing = 0;
  actor.id = dwarfId;
  return actor;
}

/** The three visitors of level 4: 'granny' (the real berry granny), 'silk' and 'apple' (the two witches). */
export function createGranny(kind = 'granny', o = {}) {
  const spec = {
    granny: { H: 32, build: 1.45, hem: 0.1, top: C.SHAWL_PATCH, over: C.APRON, hair: C.BEARD_WHITE, shawl: false },
    silk: { H: 34, build: 1.05, hem: 0.06, top: C.SILK_MAUVE, over: null, hair: C.BEARD_WHITE, shawl: true },
    apple: { H: 30, build: 1.15, hem: 0.12, top: C.RAG_GREY, over: null, hair: C.BEARD_GREY, hood: true },
  }[kind];
  const H = spec.H, hs = 0.34, bw = spec.build, limb = 1.22, r = (hs * H) / 2;
  const sw = 0.17 * H * bw, hipV = (H - 2 * r) * 0.47 + 0.5;
  const DETAIL = { cuff: spec.top, cuffBase: 3, shine: spec.hair, shineBase: 3, limb };
  const R = createBiped({
    H, head: hs, build: bw, hem: spec.hem, folds: 2, sleeve: 'long', limb,
    skin: C.SKIN_ROSY, top: spec.top, legs: C.TROUSER, shoes: C.BOOT, hair: spec.hair,
    over: spec.over ?? undefined, overSpan: [0.62, 0.2],
    outline: C.INK, face: true, z: Z.ACTOR, name: kind,
    parts: {
      bun: { ramp: spec.hair, layer: 'head' }, hood: { ramp: spec.top, layer: 'head' },
      shawl: { ramp: C.APRON, layer: 'body' }, stick: { ramp: C.WOOD_SHAFT, layer: 'front' },
      basket: { ramp: C.LEATHER, layer: 'front' }, fruit: { ramp: kind === 'granny' ? C.BERRY : kind === 'silk' ? C.PASTRY : C.APPLE_SKIN, layer: 'front' },
      ...detailParts(DETAIL),
    },
    add(fig, J, layer) {
      drawDetail(fig, J, layer, R.dims, DETAIL);
      const f = fig.front, u = J.headU, v = J.headV;
      if (layer === 'body' && spec.shawl) {
        fig.z(0); fig.solid(1.15 * bw);
        fig.ellipse(J.chestU, J.chestV + 0.01 * H, sw * 1.15, 0.08 * H, fig.part.shawl, -J.bow);
        fig.solid(0);
      }
      if (layer === 'head') {
        if (spec.hood) {
          fig.z(0); fig.solid(0.95);
          if (f < -0.25) fig.ellipse(u, v + r * 0.05, r * 1.1, r * 1.02, fig.part.hood, 0);
          else fig.ellipse(u - r * 0.06, v + r * 0.74, r * 1.1, r * 0.55, fig.part.hood, 0);
          fig.solid(0);
          if (f > -0.25) for (const s of [1, -1]) { fig.z(s * r * 0.98); fig.capsule(u - r * 0.1, v + r * 0.45, u - r * 0.05, v - r * 0.6, r * 0.3, r * 0.22, fig.part.hood); }
          fig.z(0);
        } else if (f < 0.6) {
          // the bun at the back of the head
          fig.z(0);
          fig.ellipse(u - r * 0.85, v + r * 0.45, r * 0.5, r * 0.46, fig.part.bun, 0);
        }
      }
      if (layer === 'front') {
        const hu = J.handU[0], hv = J.handV[0];
        fig.z(J.sz);
        if (kind === 'apple') {
          fig.capsule(hu + 1.5, hv + 2, hu + 2.5, hv - 9, 0.6, 0.6, fig.part.stick);                       // the stick
          fig.capsule(hu - 1.5, hv + 2.5, hu - 1.5, hv - 1.5, 2.2, 2.6, fig.part.basket);                   // the basket
          fig.ellipse(hu - 1.5, hv + 2.8, 1.9, 1.1, fig.part.fruit, 0);
        } else if (kind === 'granny') {
          fig.capsule(hu - 1, hv + 2, hu - 1, hv - 2, 2.2, 2.6, fig.part.basket);
          fig.ellipse(hu - 1, hv + 2.4, 1.9, 1.1, fig.part.fruit, 0);
        } else {
          fig.capsule(hu - 0.5, hv + 2.4, hu - 0.5, hv + 0.6, 2.0, 2.2, fig.part.fruit);                    // the tray of pastries
          fig.capsule(hu - 2.4, hv + 0.2, hu + 1.4, hv + 0.2, 0.6, 0.6, fig.part.basket);
        }
        fig.z(0);
      }
    },
  });
  const actor = createActor(R, { half: 0.14, seed: 2.2, ...(o.actor || {}) });
  actor.s.fixed.hands = hands(sw * 0.5 + 1.5, hipV + 0.08 * H);
  actor.s.fixed.swing = 0;
  if (kind === 'apple') { actor.s.fixed.bow = 0.28; actor.s.fixed.nod = 0.15; }
  actor.kind = kind;
  return actor;
}

/** The hooded assassin of level 2 (top-down version; the runner level dresses its own side-view rig). */
export function createAssassin(o = {}) {
  const H = 37, hs = 0.28, bw = 1.08, limb = 1.16, r = (hs * H) / 2;
  const sw = 0.17 * H * bw, hipV = (H - 2 * r) * 0.47 + 0.5;
  const DETAIL = { buckle: C.STEEL, buckleBase: 2, cuff: C.NIGHT_BLACK, cuffBase: 3, limb };
  const R = createBiped({
    H, head: hs, build: bw, hem: 0.36, belt: true, folds: 2, limb,
    skin: C.SKIN_TAN, top: C.NIGHT_BLACK, legs: C.NIGHT_BLACK, shoes: C.LEATHER, hair: C.NIGHT_BLACK,
    outline: C.INK, brow: C.NIGHT_BLACK[0], face: true, z: Z.ACTOR, name: 'assassin',
    parts: {
      hood: { ramp: C.NIGHT_BLACK, layer: 'head' }, bow: { ramp: C.WOOD_SHAFT, layer: 'front' },
      iron: { ramp: C.STEEL, layer: 'front' },
      ...detailParts(DETAIL),
    },
    add(fig, J, layer) {
      drawDetail(fig, J, layer, R.dims, DETAIL);
      const f = fig.front, u = J.headU, v = J.headV;
      if (layer === 'head') {
        fig.z(0); fig.solid(0.95);
        if (f < -0.25) fig.ellipse(u, v + r * 0.05, r * 1.1, r * 1.02, fig.part.hood, 0);
        else fig.ellipse(u - r * 0.06, v + r * 0.76, r * 1.1, r * 0.52, fig.part.hood, 0);
        fig.solid(0);
        if (f > -0.25) for (const s of [1, -1]) { fig.z(s * r * 0.98); fig.capsule(u - r * 0.1, v + r * 0.45, u - r * 0.05, v - r * 0.5, r * 0.3, r * 0.22, fig.part.hood); }
        fig.z(0);
      }
      if (layer === 'front') {
        // the crossbow held across the body
        const hu = J.handU[0], hv = J.handV[0];
        fig.z(J.sz);
        fig.capsule(hu - 2, hv, hu + 5, hv + 0.6, 0.7, 0.6, fig.part.bow);
        fig.capsule(hu + 4, hv - 3, hu + 4.6, hv + 3.6, 0.6, 0.6, fig.part.iron);
        fig.z(0);
      }
    },
  });
  const actor = createActor(R, { half: 0.2, seed: 4.4, ...(o.actor || {}) });
  actor.s.fixed.hands = hands(sw * 0.5 + 1.5, hipV + 0.1 * H);
  actor.s.fixed.swing = 0;
  return actor;
}
