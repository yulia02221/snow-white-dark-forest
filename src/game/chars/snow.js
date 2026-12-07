// src/game/chars/snow.js — Snow White for the top-down levels: ivory dress, midnight-blue bodice, grey-blue cloak,
// raven hair with the crimson ribbon. H = 32 (about a sixth of the frame) so the face keeps its eye-white and mouth.
import { createBiped, Z } from '../../../engine/pixelcore.js';
import * as C from './palette.js';
import { createActor } from './actor.js';
import { detailParts, drawDetail } from './detail.js';

/** @param {{ H?: number, actor?: object }} [o] */
export function createSnow(o = {}) {
  const H = o.H ?? 32, hs = 0.34, bw = 0.96, limb = 1.14;
  const hr = (hs * H) / 2;
  const hipV0 = (H - 2 * hr) * 0.47 + 0.5, shV0 = H - 2 * hr - 0.01 * H;
  const hemV = Math.max(0.5, 0.06 * H), waistV = Math.max(hipV0 + 0.04 * H, hemV + 0.02 * H);
  const sw = 0.17 * H * bw, hw = 0.14 * H * bw, flare = Math.max(0, hipV0 - hemV) * 0.28;
  const US = new Float64Array(8), VS = new Float64Array(8);
  const CLOAK_HEM = 0.2 * H, HAIR_L = 0.3 * H;
  // the small parts: a white collar and cuffs, puffed sleeve heads, a blue band at the hem, the shine on the hair, cheeks
  const DETAIL = {
    collar: C.IVORY, collarBase: 5, cuff: C.IVORY, cuffBase: 5, puff: C.IVORY, puffBase: 4,
    trim: C.BODICE, trimBase: 3, shine: C.HAIR_BLACK, shineBase: 3, blush: C.RIBBON_RED, blushBase: 4, limb,
  };

  const R = createBiped({
    H, head: hs, build: bw, hem: 0.06, folds: 3, sleeve: 'long', limb,
    skin: C.SKIN_FAIR, top: C.IVORY, legs: C.SHOE_DARK, shoes: C.SHOE_DARK,
    hair: C.HAIR_BLACK, outline: C.INK, face: true, name: 'snow', z: Z.HERO,
    parts: {
      bodice: { ramp: C.BODICE, layer: 'body' },
      cloak: { ramp: C.CLOAK_BLUE, layer: 'back' },
      ribbon: { ramp: C.RIBBON_RED, layer: 'head' },
      ...detailParts(DETAIL),
    },
    add(fig, J, layer) {
      drawDetail(fig, J, layer, R.dims, DETAIL);
      const f = fig.front, back = f < -0.2, side = 1 - Math.abs(f);
      const u = J.headU, v = J.headV, r = J.headR;
      if (layer === 'back' && f >= 0.5) {
        // the long hair seen from the front: behind the body, so it frames the neck without touching the face
        fig.z(0);
        fig.capsule(u, v - r * 0.2, u, v - r * 0.3 - HAIR_L, r * 1.0, r * 0.8, fig.part.hair);
      }
      if ((layer === 'back' && !back) || (layer === 'body' && back)) {
        // the cloak: behind the body from the front, over the back from behind, trailing a little to the rear in profile
        const cu = -0.5 * sw * side, sv = shV0 - 0.01 * H;
        fig.z(0); fig.solid(1.15 * bw);
        US[0] = cu - sw * 1.3; VS[0] = sv;
        US[1] = cu + sw * 1.2; VS[1] = sv;
        US[2] = cu + (hw + flare + 0.08 * H) * (1.2 - 0.35 * side); VS[2] = CLOAK_HEM + 0.02 * H;
        US[3] = cu - (hw + flare + 0.1 * H) * (1.25 - 0.35 * side); VS[3] = CLOAK_HEM;
        fig.poly(US, VS, 4, fig.part.cloak);
        fig.solid(0);
      }
      if (layer === 'body' && !back) {
        // the bodice: round shoulders and chest down to the waist, the same mass as the torso under it
        fig.z(0); fig.solid(1.15 * bw);
        fig.ellipse(J.chestU, J.chestV, sw * 1.02, 0.1 * H, fig.part.bodice, -J.bow);
        US[0] = J.chestU - sw * 0.95; VS[0] = J.chestV + 0.02 * H;
        US[1] = J.chestU + sw * 0.8; VS[1] = J.chestV + 0.02 * H;
        US[2] = J.hipU + hw * 1.02; VS[2] = J.hipV + 0.05 * H;
        US[3] = J.hipU - hw * 1.05; VS[3] = J.hipV + 0.05 * H;
        fig.poly(US, VS, 4, fig.part.bodice);
        fig.solid(0);
      }
      if (layer === 'head') {
        fig.z(0);
        if (f < 0.5) {
          // the long hair over the back of the head, down the back (profile) or the whole back (from behind)
          const cu = -0.6 * r * side, rr = 0.62 * r + 0.34 * r * (1 - side);
          fig.capsule(u + cu, v + r * 0.05, u + cu - 0.15 * r * side, v - r * 0.3 - HAIR_L, rr, rr * 0.68, fig.part.hair);
        }
        if (f < 0.55) {
          // the bow at the back of the crown
          const bu = u - r * 0.62, bv = v + r * 0.5;
          fig.ellipse(bu - r * 0.34 * (1 - side), bv + r * 0.16, r * 0.4, r * 0.3, fig.part.ribbon, 0.5);
          fig.ellipse(bu + r * 0.34 * (1 - side), bv + r * 0.16, r * 0.4, r * 0.3, fig.part.ribbon, -0.5);
          fig.ellipse(bu, bv, r * 0.2, r * 0.2, fig.part.ribbon);
        } else {
          // seen from the front the bow sits on top of the crown
          for (const s of [1, -1]) { fig.z(s * r * 0.38); fig.ellipse(u - r * 0.1, v + r * 0.98, r * 0.36, r * 0.26, fig.part.ribbon, s * 0.4); }
          fig.z(0);
          fig.ellipse(u - r * 0.1, v + r * 0.95, r * 0.18, r * 0.18, fig.part.ribbon);
        }
      }
    },
  });
  return createActor(R, { half: 0.17, stance: 0.62, ...(o.actor || {}) });
}
