// src/game/kit/sidefight-foes.js — 敌人的特效：预警、出手、死亡。
//   · 预警照 codex 的 spell-indicator：外框回弹弹出 → 底纹朝攻击方向越流越快 → 实心填充由起点推到末端、前缘一道亮弧
//     → 外框越闪越急 → 命中那一下整片白热 + 冲击弧 + 火花
//   · 出手是一道**黑色主体 + 紫色亮边**的月牙（crescent-fang / shadow-glaive：黑不能用加法混合画）
//   · 死亡是黑焰（black-flame-curse）：不透明黑火 + 紫红发光边 + 上飘的黑色火屑 + 抖色黑烟
import { Z } from '../../../engine/pixelcore.js';
import { easeOutBack, easeOutExpo, hash } from './sidefight-vfx.js';

const ADD = { z: 0, lit: false, blend: 'add', gain: 1.3 };
const ALPHA = { z: 0, lit: false, blend: 'alpha', gain: 1 };
const GROUND = { z: Z.SURFACE - 0.02, lit: false, blend: 'alpha', gain: 1 };
const WARN = [0xa8182c, 0xd4243a, 0xff303e, 0xff7a5a, 0xffc49a, 0xfff0e0];   // codex 的 warn 色阶
const DARK = [0x0a0610, 0x140a1a, 0x1e1026, 0x2a1634];
const VIOLET = [0x6a1450, 0xa0206e, 0xd03a8a, 0xff6ab0, 0xffc6e2];

/** 预警：地面上的攻击带 + 头顶弹出的感叹号。k = 预警进度 0..1 */
export function drawTelegraph(r, f, K, t) {
  const k = Math.min(1, f.t / K.windup);
  const pop = easeOutBack(Math.min(1, k / 0.25), 1.8) * (0.7 + 0.3 * Math.min(1, k * 4));
  const range = (K.range + 14) * pop, dir = f.facing, x0 = f.x + dir * 6, y = Math.round(f.y) - 1;
  const blink = (Math.floor(k * (6 + 16 * k)) & 1) ? 1 : 0.5;
  // 底纹：垂直于攻击方向的条纹，由起点向外流，越流越快
  r.fx.style({ z: Z.SURFACE - 0.015, lit: false, blend: 'add', gain: 1.1 });
  const n = Math.max(4, Math.round(range / 5));
  for (let i = 0; i < n; i++) {
    const u = ((i / n) + k * k * 2.4) % 1;
    r.fx.rect(Math.round(x0 + dir * range * u), y - 4, 1, 4, WARN[1], 0.4);
  }
  // 进度填充：实心红带，前缘一道亮弧
  const fill = range * (0.12 + 0.88 * k);
  r.fx.rect(Math.round(Math.min(x0, x0 + dir * fill)), y - 3, Math.round(fill), 3, WARN[2], 0.55);
  r.fx.rect(Math.round(x0 + dir * fill) - 1, y - 5, 2, 5, WARN[4], 0.95);
  // 外框：亮橙红，越闪越急
  r.fx.style(ADD);
  const xa = Math.round(Math.min(x0, x0 + dir * range)), w = Math.round(range);
  r.fx.rect(xa, y - 5, w, 1, WARN[3], blink);
  r.fx.rect(xa, y + 1, w, 1, WARN[3], blink);
  r.fx.rect(Math.round(x0 + dir * range) - 1, y - 5, 2, 7, WARN[4], blink);
  r.fx.glow(f.x, f.y - 3, 18, WARN[2], 0.2 + 0.25 * k);
  // 感叹号：回弹弹出
  const ex = Math.round(f.x) - 1, ey = Math.round(f.y - f.h - 12 - 2 * pop);
  r.fx.rect(ex - 1, ey, 4, 6, 0x05060a, 0.7);
  r.fx.rect(ex, ey, 2, 5, WARN[4], 0.7 + 0.3 * k);
  r.fx.rect(ex, ey + 6, 2, 2, WARN[4], 0.7 + 0.3 * k);
}

/** 出手：黑色月牙 + 紫亮边 + 拖尾速度线 + 白热闪 */
export function foeStrikeFx(vfx, f, dir) {
  const y = f.y - f.h * 0.55, x = f.x + dir * 10;
  const R = 15 + f.h * 0.4, a0 = dir > 0 ? -1.3 : Math.PI - 1.3, a1 = dir > 0 ? 1.3 : Math.PI + 1.3;
  vfx.imp.crescent(x, y, R, 6, a0, a1, DARK[1], VIOLET[3], 0.18);
  for (let i = 0; i < 5; i++) {                                  // 沿外缘向后拖的速度线
    const a = a0 + (a1 - a0) * ((i + 0.5) / 5), ox = x + Math.cos(a) * R, oy = y + Math.sin(a) * R;
    vfx.parts.spawn({ kind: 'streak', x: ox, y: oy, vx: -dir * (70 + hash(i, 5) * 60), vy: (hash(i, 6) - 0.5) * 40, size: 1, life: 0.18, col: VIOLET[2], drag: 3 });
  }
  vfx.imp.star(x + dir * R, y, 7, VIOLET[3], 0.15);
  vfx.sparks.burst(x + dir * R * 0.8, y, dir, -0.2, 8, [0xffffff, VIOLET[3], VIOLET[1]], 170, 0.9);
  vfx.rings.add(x, y, 3, 20, 0.22, VIOLET[3], 2, 0.7, 0, true);
  vfx.dust.puff(f.x, f.y, 4);
}

/** 死亡：黑焰包住身体 → 缩小烧尽；黑色火屑上飘；黑烟上升；紫红冲击环 */
export function foeDeathFx(vfx, x, y, h, o = {}) {
  const body = o.body ?? DARK[1], edge = o.edge ?? VIOLET[3];
  const k = Math.max(3, Math.round(h / 7));
  for (let i = 0; i < k; i++) {
    const u = i / (k - 1 || 1);
    vfx.flames.add(x + (hash(i, 201) - 0.5) * h * 0.5, y - u * h * 0.85, 4 + hash(i, 202) * 3, 9 + hash(i, 203) * 9, body, edge, 0.5 + hash(i, 204) * 0.3, { delay: (1 - u) * 0.12, rise: 8 });
  }
  for (let i = 0; i < 10; i++) {
    vfx.parts.spawn({ kind: 'px', x: x + (hash(i, 211) - 0.5) * h * 0.7, y: y - hash(i, 212) * h, vx: (hash(i, 213) - 0.5) * 40, vy: -24 - hash(i, 214) * 40, size: 1 + (hash(i, 215) > 0.7 ? 1 : 0),
      life: 0.6 + hash(i, 216) * 0.5, col: hash(i, 217) > 0.75 ? edge : body, drag: 1.2, sway: 18 });
  }
  vfx.smoke.puff(x, y - h * 0.5, 4, DARK[2], { size: 8, rise: 22, life: 0.9, spread: h * 0.6 });
  vfx.rings.add(x, y - h * 0.5, 3, 22 + h * 0.3, 0.3, edge, 2, 0.7, 0, true);
  vfx.imp.scorch(x, y, 16 + h * 0.4, DARK[0], edge, 1.4);
}

/** 出场：一圈黑焰从地面（或空中）炸开 → 冲击环 → 飞散的黑紫火屑 + 地面焦痕 */
export function foeSpawnFx(vfx, x, y, h, fly = false) {
  const k = Math.max(3, Math.round(h / 8)), by = fly ? y - h * 0.5 : y;
  for (let i = 0; i < k; i++) {
    vfx.flames.add(x + (hash(i, 301) - 0.5) * h * 0.8, by, 4 + hash(i, 302) * 3, 10 + hash(i, 303) * 10 + h * 0.35, DARK[1], VIOLET[2], 0.4 + hash(i, 304) * 0.25, { delay: i * 0.035, rise: 10 });
  }
  vfx.rings.add(x, by - h * 0.4, 2, 14 + h * 0.7, 0.28, VIOLET[3], 2, 0.62, 0, true);
  for (let i = 0; i < 8; i++) {
    vfx.parts.spawn({ kind: 'px', x: x + (hash(i, 311) - 0.5) * h, y: by - hash(i, 312) * h, vx: (hash(i, 313) - 0.5) * 70, vy: -26 - hash(i, 314) * 60, size: 1 + (hash(i, 317) > 0.8 ? 1 : 0),
      life: 0.45 + hash(i, 315) * 0.4, col: hash(i, 316) > 0.55 ? VIOLET[3] : DARK[3], drag: 1.6, sway: 14 });
  }
  if (!fly) { vfx.imp.scorch(x, y, 12 + h * 0.5, DARK[0], VIOLET[2], 1.1); vfx.dust.puff(x, y, 5); }
}

/** 常驻的黑焰余烬：让敌人身上一直"烧"着（暗处也读得出轮廓） */
export function foeAuraFx(vfx, f, n = 0) {
  const x = f.x + (hash(n, 401) - 0.5) * f.w, y = f.y - hash(n, 402) * f.h * 0.85;
  vfx.parts.spawn({ kind: 'px', x, y, vx: (hash(n, 403) - 0.5) * 12, vy: -14 - hash(n, 404) * 20, size: 1, life: 0.45 + hash(n, 405) * 0.35,
    col: hash(n, 406) > 0.5 ? VIOLET[2] : DARK[3], drag: 0.8, sway: 12 });
  if (hash(n, 407) > 0.72) vfx.flames.add(x, y + 2, 2, 4 + hash(n, 408) * 4, DARK[1], VIOLET[1], 0.3, { rise: 8 });
}

/** 女巫 / 恶龙的地面法阵（spell-indicator-circle）：外框回弹弹出、符文转动、进度环由内向外推满 */
export function drawSigil(r, x, y, radius, k, col = VIOLET[3], t = 0, squash = 0.35) {
  const pop = easeOutBack(Math.min(1, k / 0.2), 1.8);
  const R = radius * pop;
  r.fx.style(GROUND);
  r.fx.ellipse(x, y, R, R * squash, DARK[1], 0.45);
  r.fx.style(ADD);
  r.fx.ring(x, y, R, 1.5, col, 0.9, squash);
  r.fx.ring(x, y, R * 0.72, 1, col, 0.45, squash);
  const n = 8;
  for (let i = 0; i < n; i++) {                                    // 符文：沿外圈转，越转越快
    const a = (i / n) * Math.PI * 2 + t * (1 + 4 * k);
    const px = x + Math.cos(a) * R * 0.86, py = y + Math.sin(a) * R * 0.86 * squash;
    r.fx.rect(Math.round(px) - 1, Math.round(py) - 1, 2, 2, col, 0.9);
  }
  const fill = R * k;                                             // 进度：由圆心推到外框，前缘一道亮弧
  if (fill > 1) { r.fx.ring(x, y, fill, 1.5, 0xffffff, 0.9, squash); r.fx.ellipse(x, y, fill, fill * squash, col, 0.22 + 0.2 * k); }
}

/** 咒语落下：黑焰光柱 + 冲击环 + 速度线 + 焦痕 */
export function hexBurstFx(vfx, x, y, col = VIOLET[3], big = 1) {
  for (let i = 0; i < 4; i++) vfx.flames.add(x + (i - 1.5) * 9 * big, y, 5 * big, (18 + i * 6) * big, DARK[1], col, 0.55 + i * 0.08, { delay: i * 0.03, rise: 10 });
  vfx.rings.add(x, y - 12, 4, 44 * big, 0.35, col, 3, 0.5, 0, true);
  vfx.imp.speedLines(x, y - 14, 14, 10, 52 * big, col, 0.2);
  vfx.imp.jet(x, y - 2, 8, col, 20 * big, 0.45);
  vfx.imp.scorch(x, y, 44 * big, DARK[0], col, 1.8);
  vfx.smoke.puff(x, y - 16, 4, DARK[2], { size: 9 * big, rise: 24, life: 0.9 });
}

export { WARN, DARK, VIOLET };
