// src/game/kit/sidefight-vfx.js — 横版战斗的特效层。
// 规则取自 pixel-vfx-codex（pixel-plays 的渲染法 + 00GameDevs 的时序），落到我们自己的 r.fx 上：
//   · 硬色阶：白芯 → 亮色 → 主色 → 暗边，四级分明，不用柔光糊成一片（weapon-smear / echo-blade）
//   · 消散靠"断裂"而不是"变淡"：亮芯先退 → 剩残影 → 断成碎段 → 只剩单粒像素
//   · 命中头两帧最大最亮；环用 easeOutExpo 急扩后变细；粒子先快后慢（阻力）再受重力
//   · 少量大而清楚的形状 + 十几粒位置准确的粒子（240×150 下一粒火花只有 1–2 px）
//   · 地面留痕（焦痕 / 冰霜 / 裂痕）让招式有重量
// **z 是深度字节**（zToByte(z*255)，片元里 zb < zbyte 就 discard）：刀光 / 火花 / 数字 / 闪白一律 z: 0；
// 残影 Z.HERO + 0.004（在人身后）；地面痕迹 Z.SURFACE - 0.02（会被角色挡住）。
import { Z } from '../../../engine/pixelcore.js';

const ADD = { z: 0, lit: false, blend: 'add', gain: 1.3 };
const TRAIL = { z: 0, lit: false, blend: 'add', gain: 1.0 };
const ADD_SOFT = { z: 0, lit: false, blend: 'add', gain: 1 };
const ALPHA = { z: 0, lit: false, blend: 'alpha', gain: 1 };
const GROUND = { z: Z.SURFACE - 0.02, lit: false, blend: 'alpha', gain: 1 };
const BEHIND = { z: Z.HERO + 0.004, lit: false, blend: 'alpha', gain: 1 };
const TAU = Math.PI * 2;

export const hash = (i, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const easeOutExpo = (u) => (u >= 1 ? 1 : 1 - Math.pow(2, -10 * Math.max(0, u)));
export const easeOutCubic = (u) => 1 - Math.pow(1 - c01(u), 3);
export const easeInCubic = (u) => { const k = c01(u); return k * k * k; };
export const easeOutBack = (u, s = 1.7) => { const k = c01(u) - 1; return 1 + (s + 1) * k * k * k + s * k * k; };

// ── 刀光：每 tick 采样刀身外侧（刀根 + 刀角 + 刀长），相邻两次采样之间按角度细分，刀尖走弧线 ──────
// 画法（codex 的 weapon-smear / echo-blade）：
//   · 四级硬色阶：白芯（只在最新的一段）→ 亮色 → 主色 → 暗边（内缘）
//   · 刀面里 4 条平行于刀尖轨迹的细线
//   · 刃口一条 1 px 锯齿闪线，每两帧换一次形状
//   · 越旧越淡 (1 − age)^1.35；旧段按固定哈希"断掉"，最旧的只剩单粒像素
export function createTrail(n = 24) {
  const rx = new Float32Array(n), ry = new Float32Array(n), ang = new Float32Array(n), len = new Float32Array(n), age = new Float32Array(n).fill(1e9);
  let head = 0, frame = 0;
  // [v0, v1, 色阶下标]：v = 0 内缘（刀根一侧）→ 1 刀尖
  const TIERS = [[0, 0.3, 3], [0.3, 0.62, 2], [0.62, 0.9, 1], [0.9, 1, 0]];
  return {
    /** 采样：刀光内缘 (x, y)、刀角（弧度，屏幕坐标）、刀光长度（px） */
    push(x, y, a, L) { rx[head] = x; ry[head] = y; ang[head] = a; len[head] = L; age[head] = 0; head = (head + 1) % n; },
    step() { for (let i = 0; i < n; i++) if (age[i] < 1e8) age[i] += 1; },
    clear() { age.fill(1e9); },
    /** col = [白芯, 亮色, 主色, 暗边]；life = 寿命（tick）。 */
    draw(r, col, life, o = {}) {
      frame++;
      const zigSeed = frame >> 1, lines = o.lines ?? 4, gain = o.gain ?? 1;
      r.fx.style(TRAIL);
      let newest = -1;
      for (let k = 1; k < n; k++) {
        const i = (head - k + n) % n, j = (head - k - 1 + n) % n;        // i 较新，j 较旧
        if (age[i] >= life || age[j] >= life) continue;
        let da = ang[i] - ang[j];
        while (da > Math.PI) da -= 2 * Math.PI;
        while (da < -Math.PI) da += 2 * Math.PI;
        const sub = Math.min(6, Math.max(1, Math.ceil(Math.abs(da) / 0.3)));
        let px = rx[j], py = ry[j], pa = ang[j], pl = len[j], pt = age[j] / life;
        for (let s = 1; s <= sub; s++) {
          const u = s / sub;
          const qx = rx[j] + (rx[i] - rx[j]) * u, qy = ry[j] + (ry[i] - ry[j]) * u;
          const qa = ang[j] + da * u, ql = len[j] + (len[i] - len[j]) * u;
          const qt = (age[j] + (age[i] - age[j]) * u) / life;
          const id = k * 8 + s;
          const fade = Math.pow(1 - qt, 1.35), headLift = qt < 0.28 ? 1.25 : 1;
          // 内缘随龄向刀尖收缩 → 月牙
          const p0 = 0.7 * pt, q0 = 0.7 * qt;
          const cpx = Math.cos(pa), cpy = Math.sin(pa), cqx = Math.cos(qa), cqy = Math.sin(qa);
          if (qt > 0.84) {                                               // 最旧：只剩刀尖轨迹上的单粒像素
            if (hash(id, 7) < 0.55) r.fx.rect(Math.round(qx + cqx * ql * q0), Math.round(qy + cqy * ql * q0), 1, 1, col[2], 0.8 * fade);
            px = qx; py = qy; pa = qa; pl = ql; pt = qt;
            continue;
          }
          for (let b = 0; b < TIERS.length; b++) {
            const T = TIERS[b];
            if (b === 3 && qt > 0.5) continue;                           // 白芯最先退
            if (qt > 0.5 && hash(id, 11 + b * 13) < (qt - 0.5) / 0.34 * 0.85) continue;   // 断裂：按固定哈希整段掉
            const a0 = p0 + (1 - p0) * T[0], a1 = p0 + (1 - p0) * T[1], b0 = q0 + (1 - q0) * T[0], b1 = q0 + (1 - q0) * T[1];
            const alpha = Math.min(1, [0.42, 0.6, 0.78, 1][b] * fade * headLift * gain);
            r.fx.quad(px + cpx * pl * a0, py + cpy * pl * a0, px + cpx * pl * a1, py + cpy * pl * a1,
              qx + cqx * ql * b1, qy + cqy * ql * b1, qx + cqx * ql * b0, qy + cqy * ql * b0, col[T[2]], alpha);
          }
          if (qt < 0.7) {                                                // 刀面里的细线
            for (let l = 0; l < lines; l++) {
              const v = p0 + (1 - p0) * (0.14 + l * 0.105), w = q0 + (1 - q0) * (0.14 + l * 0.105);
              r.fx.line(px + cpx * pl * v, py + cpy * pl * v, qx + cqx * ql * w, qy + cqy * ql * w, 1, col[1], 0.22 * fade);
            }
          }
          if (qt < 0.55) {                                               // 刃口锯齿闪线（每两帧换形）
            const z0 = (hash(id - 1, zigSeed) - 0.5) * 2, z1 = (hash(id, zigSeed) - 0.5) * 2;
            const e0 = p0 + (1 - p0) * (0.96 + 0.05 * z0), e1 = q0 + (1 - q0) * (0.96 + 0.05 * z1);
            r.fx.line(px + cpx * pl * e0, py + cpy * pl * e0, qx + cqx * ql * e1, qy + cqy * ql * e1, 1, col[0], 0.95 * fade);
          }
          px = qx; py = qy; pa = qa; pl = ql; pt = qt;
        }
        if (newest < 0) newest = i;
      }
      if (newest >= 0) {                                                 // 最新一段：1 px 纯白的前缘
        const p = (head - 1 + n) % n;
        r.fx.line(rx[p], ry[p], rx[p] + Math.cos(ang[p]) * len[p], ry[p] + Math.sin(ang[p]) * len[p], 1, 0xffffff, 0.9);
      }
    },
  };
}

// ── 火花：带阻力与重力的短线粒子（先快后慢）────────────────────────────────────────────────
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
    step(dt) { for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += q.g * dt; q.vx *= Math.pow(0.02, dt); q.vy *= Math.pow(0.12, dt); if (q.t >= q.life) p.splice(i, 1); } },
    draw(r) {
      r.fx.style(ADD);
      for (const q of p) {
        const k = 1 - q.t / q.life, len = 0.04;
        r.fx.line(q.x, q.y, q.x - q.vx * len, q.y - q.vy * len, 1, q.c, 0.95 * k);
        if (k > 0.6) r.fx.rect(Math.round(q.x), Math.round(q.y), 1, 1, 0xffffff, k);
      }
    },
    get n() { return p.length; },
    clear() { p.length = 0; },
  };
}

// ── 冲击环：easeOutExpo 急扩、越扩越细；可带第二道慢环与中心星芒 ───────────────────────────
export function createRings(max = 24) {
  const p = [];
  return {
    add(x, y, r0, r1, life, col, w = 2, squash = 0.62, star = 0, second = false) { if (p.length < max) p.push({ x, y, r0, r1, life, t: 0, col, w, squash, star, second }); },
    step(dt) { for (let i = p.length - 1; i >= 0; i--) { p[i].t += dt; if (p[i].t >= p[i].life) p.splice(i, 1); } },
    draw(r) {
      for (const q of p) {
        const k = q.t / q.life, e = easeOutExpo(k), rad = q.r0 + (q.r1 - q.r0) * e, a = Math.pow(1 - k, 1.3);
        r.fx.style(ADD);
        r.fx.ring(q.x, q.y, rad, q.w * Math.pow(1 - k, 1.2) + 0.4, q.col, 0.95 * a, q.squash);
        if (q.second) r.fx.ring(q.x, q.y, q.r0 + (q.r1 - q.r0) * easeOutCubic(k), q.w * 0.55, q.col, 0.45 * a, q.squash);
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
export function drawFlash(r, list, x, y, a, col = 0xffffff) {
  if (a <= 0.02 || !list) return;
  r.fx.style(ALPHA);
  for (let i = 0; i < list.nSil; i++) r.fx.rect(x + list.rx[i], y + list.ry[i], list.rw[i], list.rh[i], col, a);
}

// ── 残影（冲刺）：引擎的 createAfterimages 画在人的身后 ───────────────────────────────────
export function drawGhosts(r, ghosts, ramp, alpha = 0.42) {
  r.fx.style(BEHIND);
  ghosts.draw(r.fx, ramp, alpha);
}

// ── 命中包（impact）：codex 的 Impact / Aftermath 模块 ──────────────────────────────────────
//   marks    斩痕：沿刀面方向的白线，0.06 秒拉满 → 变细消失（shadow-glaive）
//   lines    集中线：以命中点为心的放射线，每帧换一组（anime 的 focus lines）
//   jets     尘柱：由中心斜向上的渐细线，0.08 秒冲到全长（shockwave）
//   debris   碎石：阻力减速 + 重力落地弹一下
//   slivers  碎片：月牙碎块带着光边飞出去，自转渐慢
//   stars    四角星：回弹弹出后 0.15 秒内缩小
//   glyphs   符文：三条硬边笔画（白芯 40% / 金 / 暗金）
//   scorches 地面留痕：焦痕 / 冰霜 / 裂痕，慢慢淡出
export function createImpacts() {
  const marks = [], lines = [], jets = [], debris = [], slivers = [], stars = [], glyphs = [], scorches = [], crescents = [];
  return {
    marks, lines, jets, debris, slivers, stars, glyphs, scorches, crescents,
    mark(x, y, ang, len, col = 0xffffff, life = 0.2) { marks.push({ x, y, ang, len, col, life, t: 0 }); },
    /** 月牙：黑色不透明主体 + 发光外缘（crescent-fang）。a0..a1 = 弧度范围，thick = 中段最厚处 */
    crescent(x, y, R, thick, a0, a1, body, edge, life = 0.16) { crescents.push({ x, y, R, thick, a0, a1, body, edge, life, t: 0 }); },
    speedLines(x, y, n, r0, r1, col, life = 0.2, w = 1) { lines.push({ x, y, n, r0, r1, col, life, w, t: 0 }); },
    jet(x, y, n, col, len = 16, life = 0.45, spread = 2.2) { jets.push({ x, y, n, col, len, life, spread, t: 0 }); },
    peb(x, y, n, cols, speed = 130, grav = 340, life = 0.8, floor = y + 14) {
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (hash(i, 3) - 0.5) * 2.6, s = speed * (0.4 + 0.8 * hash(i, 4));
        debris.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: grav, t: 0, life: life * (0.7 + 0.5 * hash(i, 5)), c: cols[i % cols.length], s: hash(i, 6) > 0.5 ? 2 : 1, floor, bounced: false });
      }
    },
    sliver(x, y, ang, n, col, speed = 210, life = 0.42) {
      for (let i = 0; i < n; i++) {
        const a = ang + (hash(i, 21) - 0.5) * 1.3, s = speed * (0.45 + 0.75 * hash(i, 22));
        slivers.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 300, t: 0, life: life * (0.7 + 0.6 * hash(i, 23)), c: col, len: 4 + 5 * hash(i, 24), rot: a, spin: (hash(i, 25) - 0.5) * 22 });
      }
    },
    star(x, y, r, col = 0xffffff, life = 0.16) { stars.push({ x, y, r, col, life, t: 0 }); },
    glyph(x, y, size, col, which = 0, life = 0.5) { glyphs.push({ x, y, size, col, which, life, t: 0 }); },
    scorch(x, y, w, col = 0x140e12, crack = 0xff7a32, life = 1.6) { scorches.push({ x, y, w, col, crack, life, t: 0 }); },
    step(dt) {
      for (const L of [marks, lines, jets, stars, glyphs, scorches, crescents]) for (let i = L.length - 1; i >= 0; i--) { L[i].t += dt; if (L[i].t >= L[i].life) L.splice(i, 1); }
      for (let i = debris.length - 1; i >= 0; i--) {
        const q = debris[i]; q.t += dt; q.vx *= Math.pow(0.05, dt); q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt;
        if (q.y > q.floor && q.vy > 0) { if (!q.bounced) { q.bounced = true; q.vy = -q.vy * 0.42; q.vx *= 0.6; q.y = q.floor; } else { q.vy = 0; q.vx *= 0.5; q.y = q.floor; } }
        if (q.t >= q.life) debris.splice(i, 1);
      }
      for (let i = slivers.length - 1; i >= 0; i--) {
        const q = slivers[i]; q.t += dt; q.vx *= Math.pow(0.03, dt); q.vy = q.vy * Math.pow(0.05, dt) + q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.spin * dt; q.spin *= Math.pow(0.1, dt);
        if (q.t >= q.life) slivers.splice(i, 1);
      }
    },
    draw(r) {
      // 地面留痕（先画：会被角色挡住）
      for (const q of scorches) {
        const k = q.t / q.life, a = 1 - k * k;
        r.fx.style(GROUND);
        r.fx.ellipse(q.x, q.y, q.w * (0.5 + 0.06 * easeOutCubic(k)), 2.2, q.col, 0.75 * a);
        if (q.crack) {                                          // 余烬裂纹：亮一下就冷却
          const heat = Math.pow(1 - Math.min(1, q.t / (q.life * 0.5)), 2);
          r.fx.style(ADD_SOFT);
          for (let i = 0; i < 5; i++) {
            const ox = (hash(i, 31) - 0.5) * q.w * 0.8, oy = (hash(i, 32) - 0.5) * 2;
            r.fx.rect(Math.round(q.x + ox), Math.round(q.y + oy), 2, 1, q.crack, 0.85 * heat);
          }
        }
      }
      r.fx.style(ADD);
      for (const q of crescents) {                               // 月牙：先画不透明黑主体，再画发光外缘
        const u = q.t / q.life, e = easeOutExpo(Math.min(1, u / 0.35)), R = q.R * (0.6 + 0.4 * e), th = q.thick * (1 - 0.7 * u), n = 10;
        r.fx.style(ALPHA);
        for (let i = 0; i < n; i++) {
          const u0 = i / n, u1 = (i + 1) / n, aa = q.a0 + (q.a1 - q.a0) * u0, ab = q.a0 + (q.a1 - q.a0) * u1;
          const w0 = th * Math.sin(Math.PI * u0), w1 = th * Math.sin(Math.PI * u1);
          r.fx.quad(q.x + Math.cos(aa) * R, q.y + Math.sin(aa) * R, q.x + Math.cos(ab) * R, q.y + Math.sin(ab) * R,
            q.x + Math.cos(ab) * (R - w1), q.y + Math.sin(ab) * (R - w1), q.x + Math.cos(aa) * (R - w0), q.y + Math.sin(aa) * (R - w0), q.body, 1 - u * u);
        }
        r.fx.style(ADD);
        for (let i = 0; i < n; i++) {
          const aa = q.a0 + (q.a1 - q.a0) * (i / n), ab = q.a0 + (q.a1 - q.a0) * ((i + 1) / n);
          r.fx.line(q.x + Math.cos(aa) * R, q.y + Math.sin(aa) * R, q.x + Math.cos(ab) * R, q.y + Math.sin(ab) * R, 1.5, q.edge, 1 - u);
        }
        const am = (q.a0 + q.a1) / 2;
        r.fx.glow(q.x + Math.cos(am) * R, q.y + Math.sin(am) * R, R * 0.7, q.edge, 0.4 * (1 - u));
      }
      for (const q of marks) {                                  // 斩痕
        const u = q.t / q.life, grow = easeOutExpo(Math.min(1, q.t / 0.06)), h = (q.len / 2) * grow, w = 1.7 * Math.pow(1 - u, 0.7);
        const cx = Math.cos(q.ang), cy = Math.sin(q.ang);
        r.fx.band(q.x - cx * h, q.y - cy * h, q.x + cx * h, q.y + cy * h, w * 2.2, w * 2.2, q.col, 0.28 * (1 - u));
        r.fx.band(q.x - cx * h, q.y - cy * h, q.x + cx * h, q.y + cy * h, w, 0.2, 0xffffff, 1 - u * u);
      }
      for (const q of lines) {                                  // 集中线：每帧换一组
        const u = q.t / q.life, seed = Math.floor(q.t * 30) + 1, a = 1 - u;
        for (let k = 0; k < q.n; k++) {
          const ang = hash(k, seed) * TAU, r0 = q.r0 * (1 + hash(k, seed + 1) * 0.6), r1 = q.r1 * (0.55 + 0.45 * hash(k, seed + 2));
          const cx = Math.cos(ang), cy = Math.sin(ang);
          r.fx.band(q.x + cx * r0, q.y + cy * r0, q.x + cx * r1, q.y + cy * r1, 0.4, q.w * 1.6, q.col, 0.9 * a);
        }
      }
      for (const q of jets) {                                   // 尘柱
        const u = q.t / q.life, e = easeOutExpo(Math.min(1, q.t / 0.08)), drift = u * 5;
        for (let k = 0; k < q.n; k++) {
          const ang = -Math.PI / 2 + (q.n > 1 ? k / (q.n - 1) - 0.5 : 0) * q.spread + (hash(k, 41) - 0.5) * 0.3;
          const L = q.len * (0.55 + 0.8 * hash(k, 42)) * e, cx = Math.cos(ang), cy = Math.sin(ang);
          r.fx.band(q.x + cx * drift, q.y + cy * drift, q.x + cx * (drift + L), q.y + cy * (drift + L), 2.4 * (1 - u), 0.3, q.col, 0.85 * (1 - u));
        }
      }
      for (const q of debris) {                                 // 碎石
        const k = 1 - q.t / q.life;
        r.fx.rect(Math.round(q.x), Math.round(q.y), q.s, q.s, q.c, k > 0.25 ? 1 : k * 4);
      }
      for (const q of slivers) {                                // 碎片：亮芯先退，剩暗色残影
        const u = q.t / q.life, cx = Math.cos(q.rot), cy = Math.sin(q.rot), L = q.len * (1 - 0.5 * u);
        r.fx.line(q.x - cx * L, q.y - cy * L, q.x + cx * L, q.y + cy * L, 1, q.c, 0.9 * (1 - u));
        if (u < 0.45) r.fx.rect(Math.round(q.x + cx * L), Math.round(q.y + cy * L), 1, 1, 0xffffff, 1 - u * 2);
      }
      for (const q of stars) {                                  // 四角星：回弹弹出 → 缩小
        const u = q.t / q.life, s = q.r * easeOutBack(Math.min(1, u / 0.35), 2.2) * Math.pow(1 - u, 0.6);
        r.fx.star(q.x, q.y, Math.max(1, s), q.col, 1, 2);
        r.fx.glow(q.x, q.y, s * 1.4, q.col, 0.28 * (1 - u));
      }
      for (const q of glyphs) {                                 // 符文：三级硬边
        const u = q.t / q.life, s = q.size * easeOutBack(Math.min(1, u / 0.3), 1.6) * (1 - 0.25 * u), a = 1 - u * u;
        const G = GLYPHS[q.which % GLYPHS.length];
        for (const pass of [[2.6, 0.3], [1.6, 0.7], [1, 1]]) {
          for (const sg of G) r.fx.line(q.x + sg[0] * s, q.y + sg[1] * s, q.x + sg[2] * s, q.y + sg[3] * s, pass[0], pass[1] === 1 ? 0xffffff : q.col, pass[1] * a * (pass[1] === 1 ? 1 - u : 1));
        }
      }
    },
    clear() { marks.length = lines.length = jets.length = debris.length = slivers.length = stars.length = glyphs.length = scorches.length = crescents.length = 0; },
    get n() { return marks.length + lines.length + jets.length + debris.length + slivers.length + stars.length + glyphs.length + scorches.length + crescents.length; },
  };
}

// 三个原创符文（单位方格内的线段）：三叉杖 / 锯齿 / 菱形加横线
export const GLYPHS = [
  [[0, -1, 0, 1], [0, 0.1, -0.6, 0.7], [0, 0.1, 0.6, 0.7]],
  [[-0.6, -1, 0.6, -0.3], [0.6, -0.3, -0.6, 0.3], [-0.6, 0.3, 0.6, 1]],
  [[0, -1, 0.7, 0], [0.7, 0, 0, 1], [0, 1, -0.7, 0], [-0.7, 0, 0, -1], [-0.9, 0, 0.9, 0]],
];

// ── 通用粒子（codex 的 Particle Swarm）：按 kind 画成不同的像素形状 ─────────────────────────
// kind: 'px' 单粒 | 'streak' 沿速度的短线 | 'blade' 菱形小刃 | 'shard' 冰晶（双锥）| 'star' 四角星
//       | 'arc' 弧形光带（风带 / 残影月牙）| 'flame' 火舌 | 'dot' 圆点
export function createParticles(max = 180) {
  const p = [];
  const spawn = (o) => {
    if (p.length >= max) p.shift();
    p.push({ x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 3, t: 0, life: 0.5, delay: 0, size: 2, rot: 0, spin: 0, kind: 'px', col: 0xffffff, col2: 0xffffff,
      sway: 0, grow: 0, a0: 0, a1: 1, ...o });
  };
  return {
    spawn,
    step(dt) {
      for (let i = p.length - 1; i >= 0; i--) {
        const q = p[i];
        if (q.delay > 0) { q.delay -= dt; continue; }
        q.t += dt;
        const k = Math.pow(Math.exp(-q.drag), dt);
        q.vx *= k; q.vy = q.vy * k + q.g * dt;
        q.x += q.vx * dt; q.y += q.vy * dt;
        q.rot += q.spin * dt;
        if (q.sway) q.x += Math.sin(q.t * 9 + q.size) * q.sway * dt;
        if (q.t >= q.life) p.splice(i, 1);
      }
    },
    draw(r) {
      r.fx.style(ADD);
      for (const q of p) {
        if (q.delay > 0) continue;
        const u = q.t / q.life, a = 1 - u * u, s = q.size * (1 + q.grow * easeOutCubic(u));
        switch (q.kind) {
          case 'px': r.fx.rect(Math.round(q.x), Math.round(q.y), Math.max(1, Math.round(s)), Math.max(1, Math.round(s)), q.col, a); break;
          case 'dot': r.fx.ellipse(q.x, q.y, s, s, q.col, a); break;
          case 'streak': { const L = Math.max(1.5, Math.hypot(q.vx, q.vy) * 0.04); const sp = Math.hypot(q.vx, q.vy) || 1; r.fx.line(q.x, q.y, q.x - (q.vx / sp) * L, q.y - (q.vy / sp) * L, 1, q.col, a); break; }
          case 'blade': {                                          // 菱形小刃：沿速度方向拉长
            const sp = Math.hypot(q.vx, q.vy) || 1, dx = q.vx / sp, dy = q.vy / sp, L = s * (1 + Math.min(2, sp * 0.006)), w = s * 0.38;
            r.fx.quad(q.x + dx * L, q.y + dy * L, q.x - dy * w, q.y + dx * w, q.x - dx * L, q.y - dy * L, q.x + dy * w, q.y - dx * w, q.col, a);
            r.fx.rect(Math.round(q.x + dx * L * 0.5), Math.round(q.y + dy * L * 0.5), 1, 1, q.col2, a);
            break;
          }
          case 'shard': {                                          // 冰晶：亮半边 + 暗半边
            const dx = Math.cos(q.rot), dy = Math.sin(q.rot), L = s, w = s * 0.42;
            r.fx.tri(q.x + dx * L, q.y + dy * L, q.x - dy * w, q.y + dx * w, q.x - dx * L, q.y - dy * L, q.col, a);
            r.fx.tri(q.x + dx * L, q.y + dy * L, q.x + dy * w, q.y - dx * w, q.x - dx * L, q.y - dy * L, q.col2, a);
            break;
          }
          case 'star': r.fx.star(q.x, q.y, Math.max(1, s), q.col, a, 2); break;
          case 'arc': {                                            // 弧形光带：a0..a1 是弧度
            const n = Math.max(3, Math.round(Math.abs(q.a1 - q.a0) * s * 0.22));
            let px = q.x + Math.cos(q.rot + q.a0) * s, py = q.y + Math.sin(q.rot + q.a0) * s;
            for (let i = 1; i <= n; i++) {
              const ang = q.rot + q.a0 + (q.a1 - q.a0) * (i / n), nx = q.x + Math.cos(ang) * s, ny = q.y + Math.sin(ang) * s;
              r.fx.line(px, py, nx, ny, Math.max(1, s * 0.16 * (1 - u)), q.col, a);
              px = nx; py = ny;
            }
            break;
          }
          case 'flame': {                                          // 火舌：底部圆 + 向上收尖
            r.fx.ellipse(q.x, q.y, s * 0.55, s * 0.5, q.col2, a * 0.8);
            r.fx.band(q.x, q.y, q.x + Math.sin(q.rot) * s * 0.3, q.y - s * 1.5, s * 0.9, 0.2, q.col, a);
            r.fx.band(q.x, q.y - s * 0.2, q.x + Math.sin(q.rot) * s * 0.2, q.y - s * 0.9, s * 0.4, 0.2, q.col2, a);
            break;
          }
        }
      }
    },
    clear() { p.length = 0; },
    get n() { return p.length; },
  };
}

// ── 烟：抖色的软体积（veil），鼓起很快、上升、淡出 ─────────────────────────────────────────
export function createSmoke(max = 14) {
  const p = [];
  return {
    puff(x, y, n, col, o = {}) {
      for (let i = 0; i < n && p.length < max; i++) {
        p.push({ x: x + (hash(i, 51) - 0.5) * (o.spread ?? 10), y: y + (hash(i, 52) - 0.5) * 4, vx: (hash(i, 53) - 0.5) * (o.vx ?? 30), vy: -(o.rise ?? 16) * (0.6 + 0.8 * hash(i, 54)),
          size: (o.size ?? 7) * (0.7 + 0.6 * hash(i, 55)), life: (o.life ?? 0.8) * (0.7 + 0.6 * hash(i, 56)), t: 0, col, a: o.alpha ?? 0.8 });
      }
    },
    step(dt) { for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= Math.pow(0.1, dt); q.vy *= Math.pow(0.3, dt); if (q.t >= q.life) p.splice(i, 1); } },
    draw(r) {
      if (!p.length) return;
      r.fx.style(ALPHA);
      r.fx.veilStyle({ levels: 3, cell: [9, 9], grain: 0.55, edge: 0.6, dither: 0.25, core: 0 });
      for (const q of p) {
        const u = q.t / q.life, s = q.size * (0.55 + 0.85 * easeOutCubic(Math.min(1, u * 2.2)));
        r.fx.veil(q.x, q.y, s, s * 0.9, q.col, q.a * (1 - easeInCubic(u)));
      }
      r.fx.veilStyle({ levels: 3, cell: 24, grain: 0.6, edge: 0.5, dither: 0.25, core: 0 });
    },
    clear() { p.length = 0; },
  };
}

// ── 黑焰：不透明的暗色火焰剪影 + 1–2 px 发光边（codex 的 black-flame-curse）──────────────
// 黑色**不能**用加法混合画，所以主体走 alpha（不透明），只有边缘一圈发光走 add。
export function createFlames(max = 28) {
  const p = [];
  return {
    /** (x, y) = 火焰底边中心；w = 半宽；h = 高；body = 主体色；edge = 发光边色 */
    add(x, y, w, h, body, edge, life = 0.6, o = {}) {
      if (p.length < max) p.push({ x, y, w, h, body, edge, life, t: 0, delay: o.delay ?? 0, rise: o.rise ?? 0, seed: ((p.length * 7 + 3) | 0) + (o.seed ?? 0) });
    },
    step(dt) { for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; if (q.delay > 0) { q.delay -= dt; continue; } q.t += dt; if (q.t >= q.life) p.splice(i, 1); } },
    draw(r) {
      for (const q of p) {
        if (q.delay > 0) continue;
        const u = q.t / q.life, grow = easeOutBack(Math.min(1, u / 0.3), 1.6) * (1 - easeInCubic(Math.max(0, (u - 0.55) / 0.45)));
        const w = q.w * grow, h = q.h * grow;
        if (w < 0.6 || h < 1.5) continue;
        const rows = Math.max(2, Math.round(h)), fl = Math.floor(q.t * 14);
        const hw = new Float32Array(rows);
        for (let i = 0; i < rows; i++) {
          const yy = i / rows, n = hash(q.seed + i, fl) - 0.5;
          hw[i] = w * Math.pow(1 - yy, 0.6) * (1 + n * 0.9) * (1 - 0.2 * yy);
        }
        r.fx.style(ALPHA);
        for (let i = 0; i < rows; i++) {
          if (hw[i] < 0.5) continue;
          const y = Math.round(q.y - i - q.rise * u);
          r.fx.rect(Math.round(q.x - hw[i]), y, Math.max(1, Math.round(hw[i] * 2)), 1, q.body, 1);
        }
        r.fx.style(ADD);
        for (let i = 0; i < rows; i++) {
          if (hw[i] < 0.5) continue;
          const y = Math.round(q.y - i - q.rise * u), x0 = Math.round(q.x - hw[i]), x1 = Math.round(q.x + hw[i]);
          r.fx.rect(x0 - 1, y, 1, 1, q.edge, 0.95);
          r.fx.rect(x1, y, 1, 1, q.edge, 0.95);
        }
      }
    },
    clear() { p.length = 0; },
    get n() { return p.length; },
  };
}

// ── 一整套特效的容器 ──────────────────────────────────────────────────────────────────────
export function createVfx() {
  const trail = createTrail(), sparks = createSparks(), rings = createRings(), dust = createDust(), numbers = createNumbers();
  const imp = createImpacts(), parts = createParticles(), smoke = createSmoke(), flames = createFlames();
  return {
    trail, sparks, rings, dust, numbers, imp, parts, smoke, flames,
    step(dt) { trail.step(); sparks.step(dt); rings.step(dt); dust.step(dt); numbers.step(dt); imp.step(dt); parts.step(dt); smoke.step(dt); flames.step(dt); },
    /** 顿帧期间：粒子照常（慢一点）走，刀光冻住 */
    stepFx(dt) { sparks.step(dt); rings.step(dt); dust.step(dt); numbers.step(dt); imp.step(dt); parts.step(dt); smoke.step(dt); flames.step(dt); },
    /** 刀光由关卡按当前招式的颜色画：vfx.trail.draw(r, move.trail.col, move.trail.life) */
    draw(r) { smoke.draw(r); flames.draw(r); sparks.draw(r); rings.draw(r); dust.draw(r); imp.draw(r); parts.draw(r); numbers.draw(r); },
    clear() { trail.clear(); sparks.clear(); rings.clear(); dust.clear(); numbers.clear(); imp.clear(); parts.clear(); smoke.clear(); flames.clear(); },
  };
}
