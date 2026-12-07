// src/shell/fx.js — the atmosphere layer of the story illustrations: a 2D canvas of slow, soft things drawn over the
// picture (dust in light, fog, rain, snow, embers, fireflies, leaves, black feathers, dark mist, golden sparks, light
// shafts, breathing glows, a heartbeat vignette). Sizes are fractions of the stage, so it scales with any window.
const R = (a, b) => a + Math.random() * (b - a);

const DEFAULTS = {
  motes: { n: 64, color: [255, 244, 214] },
  fog: { n: 7, color: [214, 226, 244] },
  rain: { n: 150, color: [190, 210, 235] },
  snow: { n: 120, color: [245, 248, 255] },
  embers: { n: 56, color: [255, 170, 80] },
  fireflies: { n: 26, color: [214, 255, 150] },
  leaves: { n: 22, colors: [[150, 96, 44], [186, 128, 52], [116, 78, 40]] },
  feathers: { n: 14, color: [12, 10, 16] },
  smoke: { n: 9, color: [10, 8, 16] },
  sparks: { n: 84, color: [255, 220, 130] },
  shafts: { n: 3, color: [255, 236, 190] },
  glow: { x: 0.5, y: 0.5, r: 0.34, color: [255, 220, 160], a: 0.3 },
  pulse: { color: [0, 0, 0], a: 0.55, rate: 1.1 },
  lightning: { every: [4, 9] },
};

function make(type, o, W, H) {
  const d = { ...DEFAULTS[type], ...o };
  const p = [];
  const n = d.n || 1;
  for (let i = 0; i < n; i++) {
    switch (type) {
      case 'motes': p.push({ x: R(0, 1), y: R(0, 1), vx: R(-0.006, 0.012), vy: R(-0.012, 0.004), r: R(0.8, 2.6), ph: R(0, 6.28), sp: R(0.4, 1.4), a: R(0.25, 0.9) }); break;
      case 'fog': p.push({ x: R(-0.2, 1.2), y: R(0.45, 0.98), vx: R(0.006, 0.02) * (Math.random() < 0.5 ? -1 : 1), r: R(0.22, 0.5), a: R(0.05, 0.12), sq: R(0.22, 0.4) }); break;
      case 'rain': p.push({ x: R(-0.1, 1.1), y: R(0, 1), v: R(1.1, 1.9), len: R(0.018, 0.04), a: R(0.12, 0.34) }); break;
      case 'snow': p.push({ x: R(0, 1), y: R(0, 1), v: R(0.04, 0.1), sw: R(0.008, 0.03), ph: R(0, 6.28), r: R(0.9, 2.4), a: R(0.4, 0.95) }); break;
      case 'embers': p.push({ x: R(0.1, 0.9), y: R(0.7, 1.1), vx: R(-0.02, 0.02), vy: R(-0.16, -0.06), ph: R(0, 6.28), r: R(0.8, 2.2), life: R(0, 1) }); break;
      case 'fireflies': p.push({ x: R(0.05, 0.95), y: R(0.2, 0.9), a: R(0, 6.28), sp: R(0.01, 0.035), ph: R(0, 6.28), bl: R(0.5, 1.3) }); break;
      case 'leaves': p.push({ x: R(0, 1), y: R(0, 1), v: R(0.03, 0.08), sw: R(0.02, 0.06), ph: R(0, 6.28), rot: R(0, 6.28), vr: R(-2, 2), s: R(0.008, 0.018), c: d.colors[i % d.colors.length] }); break;
      case 'feathers': p.push({ x: R(0, 1), y: R(0, 1), v: R(0.025, 0.06), sw: R(0.03, 0.08), ph: R(0, 6.28), rot: R(0, 6.28), vr: R(-1.2, 1.2), s: R(0.012, 0.024) }); break;
      case 'smoke': p.push({ x: R(0, 1), y: R(0.6, 1.3), vx: R(-0.01, 0.01), vy: R(-0.05, -0.02), r: R(0.18, 0.4), a: R(0.16, 0.34), life: R(0, 1) }); break;
      case 'sparks': p.push({ x: R(0.15, 0.85), y: R(0.2, 1.05), vx: R(-0.03, 0.03), vy: R(-0.24, -0.07), ph: R(0, 6.28), r: R(0.8, 2.4), life: R(0, 1) }); break;
      case 'shafts': p.push({ x: R(0.12, 0.88), w: R(0.05, 0.13), lean: R(0.16, 0.34), ph: R(0, 6.28), a: R(0.05, 0.12) }); break;
      default: p.push({});
    }
  }
  return { type, d, p, t: 0, timer: d.every ? R(d.every[0], d.every[1]) : 0, flash: 0 };
}

export function createFx(canvas) {
  const g = canvas.getContext('2d');
  const W = 960, H = 540;
  canvas.width = W; canvas.height = H;
  let layers = [];
  let t = 0;
  const rgb = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const soft = (x, y, r, c, a) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rgb(c, a)); gr.addColorStop(1, rgb(c, 0));
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  };

  return {
    /** @param {Array<string|object>} list fx names or { type, ...options } */
    set(list) {
      const next = [];
      for (const it of list || []) {
        const type = typeof it === 'string' ? it : it.type;
        if (!DEFAULTS[type]) continue;
        next.push(make(type, typeof it === 'string' ? {} : it, W, H));
      }
      // keep the layers that did not change (so a fog bank does not jump when a glow is added)
      layers = next.map((l) => {
        const old = layers.find((o) => o.type === l.type && JSON.stringify(o.d) === JSON.stringify(l.d));
        return old || l;
      });
    },
    /** Lightning flashes asked for this frame (0..1); the cutscene fades its white layer. */
    get flash() { let f = 0; for (const l of layers) if (l.type === 'lightning') f = Math.max(f, l.flash); return f; },
    update(dt) {
      t += dt;
      for (const l of layers) {
        l.t += dt;
        if (l.type === 'lightning') {
          l.timer -= dt;
          l.flash = Math.max(0, l.flash - dt * 3.2);
          if (l.timer <= 0) { l.timer = R(l.d.every[0], l.d.every[1]); l.flash = 1; l.second = 0.09; }
          if (l.second > 0) { l.second -= dt; if (l.second <= 0) l.flash = Math.max(l.flash, 0.7); }
        }
      }
    },
    draw() {
      g.clearRect(0, 0, W, H);
      for (const l of layers) {
        const d = l.d, p = l.p;
        switch (l.type) {
          case 'motes':
            g.globalCompositeOperation = 'lighter';
            for (const q of p) {
              q.x += q.vx / 60; q.y += q.vy / 60;
              if (q.x > 1.02) q.x = -0.02; if (q.y < -0.02) q.y = 1.02;
              const tw = 0.5 + 0.5 * Math.sin(t * q.sp + q.ph), a = q.a * tw;
              soft(q.x * W, q.y * H, q.r * 5, d.color, a * 0.16);
              g.fillStyle = rgb(d.color, a * 0.85); g.beginPath(); g.arc(q.x * W, q.y * H, q.r, 0, 6.283); g.fill();
            }
            break;
          case 'fog':
            for (const q of p) {
              q.x += q.vx / 60; if (q.x > 1.3) q.x = -0.3; if (q.x < -0.3) q.x = 1.3;
              g.save(); g.translate(q.x * W, q.y * H); g.scale(1, q.sq);
              soft(0, 0, q.r * W, d.color, q.a * (0.8 + 0.2 * Math.sin(t * 0.3 + q.x * 9)));
              g.restore();
            }
            break;
          case 'rain':
            g.strokeStyle = rgb(d.color, 1); g.lineWidth = 1;
            for (const q of p) {
              q.y += q.v / 60; q.x -= q.v * 0.22 / 60;
              if (q.y > 1.05) { q.y = -0.05; q.x = R(-0.1, 1.2); }
              g.globalAlpha = q.a;
              g.beginPath(); g.moveTo(q.x * W, q.y * H); g.lineTo(q.x * W - q.len * W * 0.22, q.y * H + q.len * H); g.stroke();
            }
            g.globalAlpha = 1;
            break;
          case 'snow':
            for (const q of p) {
              q.y += q.v / 60; q.x += Math.sin(t * 0.7 + q.ph) * q.sw / 60;
              if (q.y > 1.03) { q.y = -0.03; q.x = R(0, 1); }
              g.fillStyle = rgb(d.color, q.a); g.beginPath(); g.arc(q.x * W, q.y * H, q.r, 0, 6.283); g.fill();
            }
            break;
          case 'embers': case 'sparks': {
            g.globalCompositeOperation = 'lighter';
            const rise = l.type === 'sparks';
            for (const q of p) {
              q.life += dt0(l) * (rise ? 0.45 : 0.35);
              q.y += q.vy / 60; q.x += (q.vx + Math.sin(t * 1.6 + q.ph) * 0.012) / 60;
              if (q.life > 1 || q.y < -0.04) { q.life = 0; q.x = R(0.12, 0.88); q.y = R(0.75, 1.08); }
              const a = Math.sin(Math.min(1, q.life) * Math.PI) * (0.6 + 0.4 * Math.sin(t * 9 + q.ph));
              const x = q.x * W, y = q.y * H;
              soft(x, y, q.r * 6, d.color, a * 0.22);
              g.fillStyle = rgb([255, 246, 220], a); g.fillRect(x - q.r * 0.5, y - q.r * 0.5, q.r, q.r);
              if (rise) { g.fillStyle = rgb(d.color, a * 0.5); g.fillRect(x - q.r * 0.3, y + q.r, q.r * 0.6, q.r * 5); }
            }
            break;
          }
          case 'fireflies':
            g.globalCompositeOperation = 'lighter';
            for (const q of p) {
              q.a += (Math.random() - 0.5) * 0.5; q.x += Math.cos(q.a) * q.sp / 60; q.y += Math.sin(q.a) * q.sp * 0.6 / 60;
              if (q.x < 0.02 || q.x > 0.98) q.a = Math.PI - q.a; if (q.y < 0.1 || q.y > 0.95) q.a = -q.a;
              const a = Math.max(0, Math.sin(t * q.bl + q.ph)) ** 2;
              soft(q.x * W, q.y * H, 12, d.color, a * 0.4);
              g.fillStyle = rgb([250, 255, 220], a); g.fillRect(q.x * W - 1, q.y * H - 1, 2, 2);
            }
            break;
          case 'leaves': case 'feathers':
            for (const q of p) {
              q.y += q.v / 60; q.x += Math.sin(t * 0.9 + q.ph) * q.sw / 60; q.rot += q.vr / 60;
              if (q.y > 1.06) { q.y = -0.06; q.x = R(0, 1); }
              g.save(); g.translate(q.x * W, q.y * H); g.rotate(q.rot);
              const s = q.s * W;
              if (l.type === 'leaves') {
                g.fillStyle = rgb(q.c, 0.9); g.beginPath(); g.ellipse(0, 0, s, s * 0.45, 0, 0, 6.283); g.fill();
                g.strokeStyle = rgb([60, 36, 18], 0.6); g.lineWidth = 1; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.stroke();
              } else {
                g.fillStyle = rgb(d.color, 0.92); g.beginPath(); g.ellipse(0, 0, s * 1.5, s * 0.34, 0, 0, 6.283); g.fill();
                g.strokeStyle = rgb([70, 64, 90], 0.55); g.lineWidth = 1; g.beginPath(); g.moveTo(-s * 1.5, 0); g.lineTo(s * 1.5, 0); g.stroke();
              }
              g.restore();
            }
            break;
          case 'smoke':
            for (const q of p) {
              q.life += dt0(l) * 0.12; q.y += q.vy / 60; q.x += q.vx / 60;
              if (q.life > 1 || q.y < -0.4) { q.life = 0; q.x = R(0, 1); q.y = R(0.9, 1.3); }
              soft(q.x * W, q.y * H, q.r * W * (0.7 + q.life * 0.8), d.color, q.a * Math.sin(q.life * Math.PI));
            }
            break;
          case 'shafts': {
            g.globalCompositeOperation = 'lighter';
            for (const q of p) {
              const a = q.a * (0.7 + 0.3 * Math.sin(t * 0.35 + q.ph));
              const x = q.x * W, w = q.w * W, lean = q.lean * H;
              const gr = g.createLinearGradient(x, 0, x + lean, H);
              gr.addColorStop(0, rgb(d.color, a)); gr.addColorStop(0.75, rgb(d.color, a * 0.35)); gr.addColorStop(1, rgb(d.color, 0));
              g.fillStyle = gr;
              g.beginPath(); g.moveTo(x - w / 2, 0); g.lineTo(x + w / 2, 0); g.lineTo(x + lean + w * 0.9, H); g.lineTo(x + lean - w * 0.9, H); g.closePath(); g.fill();
            }
            break;
          }
          case 'glow': {
            g.globalCompositeOperation = 'lighter';
            const a = d.a * (0.82 + 0.18 * Math.sin(t * 1.3));
            soft(d.x * W, d.y * H, d.r * W, d.color, a);
            break;
          }
          case 'pulse': {
            const k = Math.pow(Math.max(0, Math.sin(t * d.rate * Math.PI)), 6);
            const gr = g.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.95);
            gr.addColorStop(0, rgb(d.color, 0)); gr.addColorStop(1, rgb(d.color, d.a * (0.45 + 0.55 * k)));
            g.fillStyle = gr; g.fillRect(0, 0, W, H);
            break;
          }
          default: break;
        }
        g.globalCompositeOperation = 'source-over';
      }
    },
    clear() { layers = []; g.clearRect(0, 0, W, H); },
  };
}
// the particles of a layer share its clock
function dt0(l) { return 1 / 60; }
