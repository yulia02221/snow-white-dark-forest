// src/game/kit/sidefight-vfx.js — 横版战斗的特效层：刀光条带、火花、冲击环、尘土、伤害数字、受击闪白、残影。
// 全部画在 r.fx 上。**z 是深度字节**（zToByte(z*255)，片元里 zb < zbyte 就 discard）：
// 刀光 / 火花 / 数字 / 闪白一律 z: 0（永远在最上）；残影 Z.HERO + 0.004（在人身后）；地面尘土 Z.SURFACE - 0.02。
import { Z } from '../../../engine/pixelcore.js';

const ADD = { z: 0, lit: false, blend: 'add', gain: 1.3 };
const ADD_SOFT = { z: 0, lit: false, blend: 'add', gain: 1 };
const ALPHA = { z: 0, lit: false, blend: 'alpha', gain: 1 };
const GROUND = { z: Z.SURFACE - 0.02, lit: false, blend: 'alpha', gain: 1 };
const BEHIND = { z: Z.HERO + 0.004, lit: false, blend: 'alpha', gain: 1 };

// ── 刀光：每 tick 采样刀身外侧（刀根 + 刀角 + 刀长），相邻两次采样之间**按角度细分**，刀尖走的是弧线而不是弦 ──
export function createTrail(n = 24) {
  const rx = new Float32Array(n), ry = new Float32Array(n), ang = new Float32Array(n), len = new Float32Array(n), age = new Float32Array(n).fill(1e9);
  let head = 0;
  return {
    /** 采样：刀光内缘 (x, y)、刀角（弧度，屏幕坐标）、刀光长度（px） */
    push(x, y, a, L) { rx[head] = x; ry[head] = y; ang[head] = a; len[head] = L; age[head] = 0; head = (head + 1) % n; },
    step() { for (let i = 0; i < n; i++) if (age[i] < 1e8) age[i] += 1; },
    clear() { age.fill(1e9); },
    /** col = 由新到旧的颜色；life = 寿命（tick）。内缘随龄向刀尖收缩 → 月牙。 */
    draw(r, col, life) {
      r.fx.style(ADD);
      let newest = -1;
      for (let k = 1; k < n; k++) {
        const i = (head - k + n) % n, j = (head - k - 1 + n) % n;        // i 较新，j 较旧
        if (age[i] >= life || age[j] >= life) continue;
        let da = ang[i] - ang[j];
        while (da > Math.PI) da -= 2 * Math.PI;
        while (da < -Math.PI) da += 2 * Math.PI;
        const sub = Math.min(6, Math.max(1, Math.ceil(Math.abs(da) / 0.3)));
        let px = rx[j], py = ry[j], pa = ang[j], pl = len[j];
        for (let s = 1; s <= sub; s++) {
          const u = s / sub;
          const qx = rx[j] + (rx[i] - rx[j]) * u, qy = ry[j] + (ry[i] - ry[j]) * u;
          const qa = ang[j] + da * u, ql = len[j] + (len[i] - len[j]) * u;
          const t = (age[j] + (age[i] - age[j]) * u) / life;
          const c = col[Math.min(col.length - 1, Math.floor(t * col.length))];
          const s0 = 0.7 * ((age[j] + (age[i] - age[j]) * (u - 1 / sub)) / life), s1 = 0.7 * t;   // 内缘向刀尖收拢
          const ptx = px + Math.cos(pa) * pl, pty = py + Math.sin(pa) * pl, qtx = qx + Math.cos(qa) * ql, qty = qy + Math.sin(qa) * ql;
          r.fx.quad(px + (ptx - px) * s0, py + (pty - py) * s0, ptx, pty, qtx, qty, qx + (qtx - qx) * s1, qy + (qty - qy) * s1, c, 0.9 * (1 - t) * (1 - t));
          px = qx; py = qy; pa = qa; pl = ql;
        }
        if (newest < 0) newest = i;
      }
      if (newest >= 0) {                                              // 最新一段：1 px 纯白的前缘
        const p = (head - 1 + n) % n;
        r.fx.line(rx[p], ry[p], rx[p] + Math.cos(ang[p]) * len[p], ry[p] + Math.sin(ang[p]) * len[p], 1, 0xffffff, 0.9);
      }
    },
  };
}

// ── 火花：带重力的短线粒子 + 命中点的星芒 ─────────────────────────────────────────────────
export function createSparks(max = 96) {
  const p = [];
  return {
    /** dir = 命中方向（单位向量），spread = 扇形半角（弧度） */
    burst(x, y, dx, dy, n, cols, speed = 160, spread = 1.1, grav = 260, life = 0.28) {
      for (let i = 0; i < n && p.length < max; i++) {
        const a = Math.atan2(dy, dx) + (Math.random() * 2 - 1) * spread, s = speed * (0.35 + Math.random() * 0.75);
        p.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: grav, t: 0, life: life * (0.6 + Math.random() * 0.7), c: cols[(Math.random() * cols.length) | 0] });
      }
    },
    step(dt) { for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += q.g * dt; q.vx *= 0.96; if (q.t >= q.life) p.splice(i, 1); } },
    draw(r) {
      r.fx.style(ADD);
      for (const q of p) {
        const k = 1 - q.t / q.life, len = 0.035;
        r.fx.line(q.x, q.y, q.x - q.vx * len, q.y - q.vy * len, 1, q.c, 0.95 * k);
      }
    },
    get n() { return p.length; },
    clear() { p.length = 0; },
  };
}

// ── 冲击环：扩张的椭圆环 + 中心星芒 ────────────────────────────────────────────────────────
export function createRings(max = 16) {
  const p = [];
  return {
    add(x, y, r0, r1, life, col, w = 2, squash = 0.62, star = 0) { if (p.length < max) p.push({ x, y, r0, r1, life, t: 0, col, w, squash, star }); },
    step(dt) { for (let i = p.length - 1; i >= 0; i--) { p[i].t += dt; if (p[i].t >= p[i].life) p.splice(i, 1); } },
    draw(r) {
      for (const q of p) {
        const k = q.t / q.life, e = 1 - (1 - k) * (1 - k), rad = q.r0 + (q.r1 - q.r0) * e;
        r.fx.style(ADD);
        r.fx.ring(q.x, q.y, rad, q.w, q.col, (1 - k) * 0.9, q.squash);
        if (q.star > 0 && k < 0.5) r.fx.star(q.x, q.y, q.star * (1 - k * 2), 0xffffff, 1, 2);
      }
    },
    clear() { p.length = 0; },
  };
}

// ── 尘土：贴地的小方块 ────────────────────────────────────────────────────────────────────
export function createDust(max = 64) {
  const p = [];
  return {
    puff(x, y, n, warm = false) {
      for (let i = 0; i < n && p.length < max; i++) p.push({ x: x + (Math.random() * 8 - 4), y: y - Math.random() * 2, vx: Math.random() * 40 - 30, vy: -8 - Math.random() * 22, t: 0, life: 0.25 + Math.random() * 0.2, warm });
    },
    step(dt) { for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 60 * dt; if (q.t >= q.life) p.splice(i, 1); } },
    draw(r) {
      for (const q of p) {
        const k = 1 - q.t / q.life;
        r.fx.style(q.warm ? ADD_SOFT : GROUND);
        r.fx.rect(Math.round(q.x), Math.round(q.y), 2, 2, q.warm ? 0xfff8c0 : 0x8a9aa8, q.warm ? k : 0.45 * k);
      }
    },
    clear() { p.length = 0; },
  };
}

// ── 伤害数字：自带 3×5 点阵，上抛 + 放大 + 渐隐；暴击金色 2 倍 ───────────────────────────────
const FONT = ['###,#.#,#.#,#.#,###', '.#.,##.,.#.,.#.,###', '###,..#,###,#..,###', '###,..#,###,..#,###', '#.#,#.#,###,..#,..#',
  '###,#..,###,..#,###', '###,#..,###,#.#,###', '###,..#,..#,..#,..#', '###,#.#,###,#.#,###', '###,#.#,###,..#,###'];
export function createNumbers(max = 12) {
  const p = [];
  return {
    add(x, y, n, crit = false) { if (p.length < max) p.push({ x, y, vy: -46, n: Math.max(0, Math.round(n)), crit, t: 0, life: crit ? 0.8 : 0.6 }); },
    step(dt) { for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; q.t += dt; q.y += q.vy * dt; q.vy *= 0.9; if (q.t >= q.life) p.splice(i, 1); } },
    draw(r) {
      for (const q of p) {
        const k = q.t / q.life, s = (q.crit ? 2 : 1) * (q.t < 0.08 ? 1.5 : 1), col = q.crit ? 0xffd060 : 0xffffff;
        const str = String(q.n), w = str.length * 4 * s;
        let x = Math.round(q.x - w / 2);
        const y = Math.round(q.y);
        r.fx.style(ALPHA);
        for (const ch of str) {
          const rows = FONT[+ch].split(',');
          for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (rows[j][i] === '#') {
            r.fx.rect(x + i * s, y + j * s, s, s, 0x05060a, 0.8 * (1 - k));          // 墨色衬底
            r.fx.rect(x + i * s, y + j * s, s, s, col, 1 - k * k);
          }
          x += 4 * s;
        }
      }
    },
    clear() { p.length = 0; },
  };
}

// ── 受击闪白：把剪影层的显示列表用白色盖一遍（轮廓不动）────────────────────────────────────
export function drawFlash(r, list, x, y, a) {
  if (a <= 0.02) return;
  r.fx.style(ALPHA);
  for (let i = 0; i < list.nSil; i++) r.fx.rect(x + list.rx[i], y + list.ry[i], list.rw[i], list.rh[i], 0xffffff, a);
}

// ── 残影（冲刺）：引擎的 createAfterimages 画在人的身后 ───────────────────────────────────
export function drawGhosts(r, ghosts, ramp, alpha = 0.42) {
  r.fx.style(BEHIND);
  ghosts.draw(r.fx, ramp, alpha);
}

// ── 一整套特效的容器 ──────────────────────────────────────────────────────────────────────
export function createVfx() {
  const trail = createTrail(), sparks = createSparks(), rings = createRings(), dust = createDust(), numbers = createNumbers();
  return {
    trail, sparks, rings, dust, numbers,
    step(dt) { trail.step(); sparks.step(dt); rings.step(dt); dust.step(dt); numbers.step(dt); },
    /** 顿帧期间：粒子照常（慢一点）走，刀光冻住 */
    stepFx(dt) { sparks.step(dt); rings.step(dt); dust.step(dt); numbers.step(dt); },
    /** 刀光由关卡按当前招式的颜色画：vfx.trail.draw(r, move.trail.col, move.trail.life) */
    draw(r) { sparks.draw(r); rings.draw(r); dust.draw(r); numbers.draw(r); },
    clear() { trail.clear(); sparks.clear(); rings.clear(); dust.clear(); numbers.clear(); },
  };
}
