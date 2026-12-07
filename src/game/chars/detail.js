// src/game/chars/detail.js — the small parts that turn a mannequin into a person: a collar, cuffs, a belt buckle,
// a highlight on the hair, cheeks, a hem trim. A character declares the ramps it can spare in `parts` (the helper
// builds the table entries) and calls `drawDetail` at the top of its own `add`.
// Sizes come from the rig's `dims`, so the details follow a figure that is scaled up or down.

/**
 * The `parts` entries a character needs for the details it asks for.
 * @param {{ collar?: ArrayLike<number>, collarBase?: number, cuff?: ArrayLike<number>, cuffBase?: number,
 *           buckle?: ArrayLike<number>, buckleBase?: number, shine?: ArrayLike<number>, shineBase?: number,
 *           blush?: ArrayLike<number>, blushBase?: number, trim?: ArrayLike<number>, trimBase?: number,
 *           puff?: ArrayLike<number>, puffBase?: number }} o
 */
export function detailParts(o) {
  const p = {};
  if (o.collar) p.collar = { ramp: o.collar, base: o.collarBase, layer: 'body', flat: true };
  if (o.trim) p.trim = { ramp: o.trim, base: o.trimBase, layer: 'body', flat: true };
  if (o.buckle) p.buckle = { ramp: o.buckle, base: o.buckleBase, layer: 'body', flat: true };
  if (o.shine) p.shine = { ramp: o.shine, base: o.shineBase, layer: 'head', flat: true };
  if (o.blush) p.blush = { ramp: o.blush, base: o.blushBase, layer: 'head', flat: true };
  if (o.puff) p.puff = { ramp: o.puff, base: o.puffBase, layer: 'front' };
  if (o.cuff) p.cuff = { ramp: o.cuff, base: o.cuffBase, layer: 'front', flat: true };
  return p;
}

/**
 * Draw the details of `o` for this layer. Call at the top of a character's `add(fig, J, layer)`.
 * @param {any} fig @param {any} J the joints of this build @param {string} layer
 * @param {{ H: number, sw: number, hw: number, headR: number }} D the rig's dims
 * @param {Parameters<typeof detailParts>[0] & { limb?: number, trimV?: number, buckleV?: number }} o
 */
export function drawDetail(fig, J, layer, D, o) {
  const f = fig.front, back = f < -0.2, H = D.H, P = fig.part;
  const rArm = Math.max(1, 0.046 * H) * (o.limb ?? 1);
  if (layer === 'body') {
    if (o.collar && !back) {
      // a collar: a band round the neck, wider than the neck itself, sitting on the shoulders
      fig.z(0); fig.solid(1.15);
      fig.ellipse(J.neckU - 0.012 * H, J.neckV - 0.012 * H, D.sw * 0.62, 0.036 * H, P.collar, -J.bow);
      fig.solid(0);
    }
    if (o.trim && !back) {
      // a trim along the hem of the garment
      const v = o.trimV ?? 0.06 * H;
      fig.z(0); fig.solid(1.15);
      fig.ellipse(J.hipU, v + 0.02 * H, D.hw * 1.16, 0.022 * H, P.trim, 0);
      fig.solid(0);
    }
    if (o.buckle && !back) {
      fig.z(0);
      fig.ellipse(J.hipU + D.hw * 0.08, o.buckleV ?? J.hipV + 0.05 * H, 1.15, 1.05, P.buckle, 0);
    }
  } else if (layer === 'head') {
    const u = J.headU, v = J.headV, r = J.headR;
    if (o.shine) {
      // a highlight band on the hair, on the side away from the key light
      fig.z(0);
      fig.ellipse(u - r * 0.3, v + r * 0.66, r * 0.46, r * 0.12, P.shine, -0.32);
    }
    if (o.blush && f > 0.25) {
      for (const s of [1, -1]) {
        fig.z(s * r * 0.56);
        fig.ellipse(u + r * 0.44, v - r * 0.3, r * 0.2, r * 0.12, P.blush, 0);
      }
      fig.z(0);
    }
  } else if (layer === 'front') {
    if (o.puff) {
      // a puffed sleeve head over the near shoulder
      fig.z(J.sz);
      fig.ellipse(J.shU[0], J.shV[0] - 0.01 * H, rArm * 1.5, rArm * 1.35, P.puff, 0);
      fig.z(0);
    }
    if (o.cuff) {
      // cuffs: a band at each wrist, drawn over the sleeve and under the hand
      for (let i = 0; i < 2; i++) {
        const hu = J.handU[i], hv = J.handV[i], eu = J.elU[i], ev = J.elV[i];
        fig.z(i ? -J.sz : J.sz);
        fig.ellipse(hu + (eu - hu) * 0.3, hv + (ev - hv) * 0.3, rArm * 1.12, rArm * 0.95, P.cuff, 0);
      }
      fig.z(0);
    }
  }
}
