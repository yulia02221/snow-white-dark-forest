// src/game/kit/sideworld.js — 横版场景的公共骨架：六层视差、一次烘焙、调色板登记。
// 各关只写自己的 paint（sky / far / mid / near / play / front）与色阶。
import { bakeScene, Z, PARALLAX, buildPalette, registerPalette } from '../../../engine/pixelcore.js';

export const VIEW_W = 480, VIEW_H = 270;

/** sky → far → mid → near → play（受光、角色站在这一层）→ front（压在镜头前的暗影） */
export const LAYERS = [
  { name: 'sky', z: Z.SKY, parallax: PARALLAX.SKY },
  { name: 'far', z: Z.BG3, parallax: PARALLAX.BG3 },
  { name: 'mid', z: Z.BG2, parallax: PARALLAX.BG2 },
  { name: 'near', z: Z.BG1, parallax: PARALLAX.BG1 },
  { name: 'play', z: Z.SURFACE, parallax: 1, finish: true },
  { name: 'front', z: 0.2, parallax: 1.1 },
];

/**
 * 烘焙一整张横版场景。
 * @param {{ seed: number, size: [number, number], grid?: any, layers?: any[], stages: any[], data?: any }} o
 */
export function bakeSide(o) {
  return bakeScene({ seed: o.seed, view: [VIEW_W, VIEW_H], size: o.size, grid: o.grid, layers: o.layers ?? LAYERS, stages: o.stages, data: o.data ?? {} });
}

/** 登记一张调色板（256 色上限：色阶 + 单色）。 */
export function sidePalette(name, ramps, colors = []) {
  registerPalette(name, buildPalette({ ramps, colors }));
}
