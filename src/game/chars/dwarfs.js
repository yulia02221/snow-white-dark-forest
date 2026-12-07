// src/game/chars/dwarfs.js — the seven dwarfs: one silhouette each (hat shape, beard, build), all from one builder.
import { createBiped, Z } from '../../../engine/pixelcore.js';
import * as C from './palette.js';
import { createActor } from './actor.js';
import { detailParts, drawDetail } from './detail.js';

/** name = the Chinese name used in the story; hatStyle picks the silhouette. */
export const DWARF_SPECS = {
  doc: { name: '万事通', H: 34, build: 1.25, hat: C.HAT_TEAL, hatStyle: 'pointed', hatLen: 1.15,
    beard: C.BEARD_WHITE, beardLen: 1.95, beardW: 0.8, tunic: C.TUNIC_BROWN, brow: C.BEARD_WHITE[1] },
  grumpy: { name: '爱生气', H: 33, build: 1.42, hat: C.HAT_RED, hatStyle: 'pointed', hatLen: 0.95,
    beard: C.BEARD_BLACK, beardLen: 1.25, beardW: 0.98, tunic: C.TUNIC_SLATE, brow: C.BEARD_BLACK[0] },
  happy: { name: '开心果', H: 33, build: 1.58, hat: C.HAT_ORANGE, hatStyle: 'pointed', hatLen: 1.0,
    beard: C.BEARD_AUBURN, beardLen: 1.45, beardW: 1.05, tunic: C.TUNIC_WHEAT, lift: 2 },
  sleepy: { name: '瞌睡虫', H: 33, build: 1.3, hat: C.HAT_LAVENDER, hatStyle: 'nightcap',
    beard: C.BEARD_GREY, beardLen: 1.85, beardW: 0.8, tunic: C.TUNIC_DUSK },
  bashful: { name: '害羞鬼', H: 32, build: 1.2, hat: C.HAT_GREEN, hatStyle: 'low', hatLen: 0.9,
    beard: C.BEARD_BROWN, beardLen: 1.3, beardW: 0.82, tunic: C.TUNIC_MOSS },
  sneezy: { name: '喷嚏精', H: 33, build: 1.32, hat: C.HAT_MUSTARD, hatStyle: 'pointed', hatLen: 1.05,
    beard: C.BEARD_WHITE, beardLen: 1.25, beardW: 0.86, tunic: C.TUNIC_RUST, nose: C.NOSE_RED },
  dopey: { name: '糊涂蛋', H: 29, build: 1.16, hat: C.HAT_PURPLE, hatStyle: 'floppy',
    beard: null, hair: C.BEARD_BROWN, tunic: C.TUNIC_LILAC, ears: true },
};
export const DWARF_IDS = Object.keys(DWARF_SPECS);

/**
 * @param {keyof typeof DWARF_SPECS} id
 * @param {{ carry?: 'lantern' | 'pick' | null, actor?: object }} [o]
 */
export function createDwarf(id, o = {}) {
  const sp = DWARF_SPECS[id];
  if (!sp) throw new Error(`unknown dwarf ${id}`);
  const H = sp.H, hs = 0.36, bw = sp.build, limb = 1.3;
  const hr = (hs * H) / 2, r = hr, hw = 0.14 * H * bw;
  const carry = o.carry ?? null;
  const DETAIL = { buckle: C.GOLD, buckleBase: 2, cuff: sp.tunic, cuffBase: 3, limb };
  const R = createBiped({
    H, head: hs, build: bw, hem: 0.3, belt: false, folds: 2, limb,
    skin: C.SKIN_ROSY, top: sp.tunic, legs: C.TROUSER, shoes: C.BOOT,
    hair: sp.beard ?? sp.hair, outline: C.INK, brow: sp.brow, face: { lift: sp.lift ?? 1 },
    z: Z.ACTOR, name: id,
    parts: {
      hat: { ramp: sp.hat, layer: 'head' },
      band: { ramp: sp.hat, base: 4, layer: 'head', flat: true },
      beard: { ramp: sp.beard ?? sp.hair, layer: 'head' },
      nose: { ramp: sp.nose ?? C.SKIN_ROSY, layer: 'head' },
      pom: { ramp: C.BEARD_WHITE, layer: 'head' },
      belt: { ramp: C.LEATHER, layer: 'body' },
      button: { ramp: C.GOLD, layer: 'body', flat: true },
      strand: { ramp: sp.beard ?? sp.hair ?? C.BEARD_WHITE, base: 3, layer: 'head', flat: true },
      hanky: { ramp: C.HANDKERCHIEF, layer: 'front' },
      lamp: { ramp: C.GOLD, layer: 'front' },
      tool: { ramp: C.WOOD_SHAFT, layer: 'front' },
      iron: { ramp: C.STEEL, layer: 'front' },
      ...detailParts(DETAIL),
    },
    add(fig, J, layer) {
      drawDetail(fig, J, layer, R.dims, DETAIL);
      const f = fig.front;
      if (layer === 'body') {
        // the belt: a leather band at the waist (the engine's own belt is two steps darker and eats the tunic colour)
        fig.z(0); fig.solid(1.15 * bw);
        fig.capsule(J.hipU - hw * 1.05, J.hipV + 0.05 * H, J.hipU + hw * 1.02, J.hipV + 0.05 * H, 0.75, 0.75, fig.part.belt);
        fig.solid(0);
        // 两粒铜扣：让前襟有东西可看
        if (f > -0.2) {
          fig.z(0);
          fig.ellipse(J.chestU + 0.02 * H, J.chestV - 0.07 * H, 0.9, 0.9, fig.part.button, 0);
          fig.ellipse(J.chestU + 0.02 * H, J.chestV - 0.15 * H, 0.9, 0.9, fig.part.button, 0);
        }
      }
      if (layer === 'head') {
        const u = J.headU, v = J.headV;
        // ears (Dopey): the near one shows in profile, both stick out from the front
        if (sp.ears) {
          for (const s of [1, -1]) { fig.z(s * r * 0.98); fig.ellipse(u - r * 0.05, v - r * 0.05, r * 0.3, r * 0.42, fig.part.nose, 0); }
        }
        // the beard: its top edge sits just under the eye line, and it is not drawn from behind
        if (sp.beard && f > -0.2) {
          fig.z(0);
          const top = v - r * (sp.beardW + 0.42);
          const bot = Math.min(top - r * 0.5, v - r * sp.beardLen);
          fig.capsule(u + r * 0.18, top, u + r * 0.08, bot, r * sp.beardW, r * sp.beardW * 0.55, fig.part.beard);
          // 胡子里的两缕亮丝：远看是"毛"，近看有走向
          fig.capsule(u + r * 0.34, top - 1, u + r * 0.26, bot + 1.5, 0.55, 0.4, fig.part.strand);
          fig.capsule(u - r * 0.02, top - 1.5, u - r * 0.06, bot + 2.5, 0.55, 0.4, fig.part.strand);
        }
        // the nose: a dot between the eyes from the front, a bump in profile
        if (f > -0.2) {
          fig.z(0);
          fig.capsule(u + r * 0.6, v - r * 0.1, u + r * 0.84, v - r * 0.15, r * 0.3, r * 0.26, fig.part.nose);
        }
        // the hat: a dome over the crown whose lower edge stays above the eyes, then its tip
        fig.z(0); fig.solid(0.95);
        fig.ellipse(u - r * 0.04, v + r * 0.85, r * 1.04, r * 0.5, fig.part.hat, 0);
        fig.solid(0);
        fig.ellipse(u - r * 0.04, v + r * 0.46, r * 1.08, r * 0.13, fig.part.band, 0);           // a lighter band round the brim
        if (sp.hatStyle === 'low') fig.ellipse(u - r * 0.04, v + r * 0.44, r * 1.42, r * 0.16, fig.part.hat, 0);   // the wide brim
        const L = sp.hatLen ?? 1;
        if (sp.hatStyle === 'pointed' || sp.hatStyle === 'low') {
          fig.capsule(u - r * 0.1, v + r * 0.95, u - r * 0.62, v + r * (0.95 + 0.72 * L), r * 0.7, r * 0.36, fig.part.hat);
          fig.capsule(u - r * 0.62, v + r * (0.95 + 0.72 * L), u - r * 1.15, v + r * (1.0 + 0.82 * L), r * 0.36, r * 0.14, fig.part.hat);
        } else if (sp.hatStyle === 'nightcap') {
          // the tail droops down the back in profile and to one side from the front
          fig.z(-0.72 * r * Math.abs(f));
          fig.capsule(u - r * 0.15, v + r * 0.95, u - r * 0.85, v + r * 1.5, r * 0.66, r * 0.44, fig.part.hat);
          fig.capsule(u - r * 0.85, v + r * 1.5, u - r * 1.45, v + r * 0.72, r * 0.44, r * 0.28, fig.part.hat);
          fig.ellipse(u - r * 1.5, v + r * 0.5, r * 0.34, r * 0.34, fig.part.pom, 0);
          fig.z(0);
        } else if (sp.hatStyle === 'floppy') {
          fig.capsule(u - r * 0.05, v + r * 0.95, u - r * 0.35, v + r * 1.45, r * 0.82, r * 0.6, fig.part.hat);
          fig.capsule(u - r * 0.35, v + r * 1.45, u + r * 0.55, v + r * 1.5, r * 0.6, r * 0.24, fig.part.hat);
        }
      }
      if (layer === 'front') {
        const hu = J.handU[0], hv = J.handV[0];
        if (id === 'sneezy' && f > -0.2) {
          // the handkerchief held to the nose
          fig.z(J.sz);
          fig.capsule(hu, hv, J.headU + r * 0.7, J.headV - r * 0.35, r * 0.34, r * 0.42, fig.part.hanky);
          fig.z(0);
        }
        if (carry === 'lantern') {
          fig.z(J.sz);
          fig.capsule(hu, hv - 0.4, hu, hv - 2.2, 1.2, 1.4, fig.part.lamp);
          fig.capsule(hu, hv + 0.2, hu, hv - 0.2, 0.6, 0.6, fig.part.iron);
          fig.z(0);
        } else if (carry === 'pick') {
          fig.z(J.sz);
          fig.capsule(hu - 0.6, hv - 3, hu + 0.6, hv + 5, 0.7, 0.7, fig.part.tool);
          fig.capsule(hu - 3, hv + 5, hu + 3.4, hv + 5.4, 0.9, 0.7, fig.part.iron);
          fig.z(0);
        }
      }
    },
  });
  const actor = createActor(R, { half: 0.2, stance: 0.64, seed: id.length * 1.7, ...(o.actor || {}) });
  actor.id = id; actor.spec = sp;
  return actor;
}
