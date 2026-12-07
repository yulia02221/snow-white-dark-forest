// src/game/kit/topdown.js — what the top-down levels share: a tile grid with sliding collision and line of sight,
// a follow camera with shake, and a scene skeleton that moves the hero, y-sorts everything that stands on the
// floor and hands the rest of the frame to the level.
import { Z } from '../../../engine/pixelcore.js';

/**
 * A tile grid from an ASCII map. Solid characters default to '#'; pass `solidChars` to add more.
 * `rows` stays available so a level can look up its own markers.
 */
export function createGrid(rows, cell = 16, o = {}) {
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const solid = new Uint8Array(w * h);
  const solidChars = o.solidChars ?? '#';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (solidChars.includes(rows[y][x] ?? ' ')) solid[y * w + x] = 1;
  const g = {
    w, h, cell, W: w * cell, H: h * cell, rows,
    solid(cx, cy) { return cx < 0 || cy < 0 || cx >= w || cy >= h || solid[cy * w + cx] === 1; },
    solidAt(x, y) { return g.solid(Math.floor(x / cell), Math.floor(y / cell)); },
    set(cx, cy, v) { if (cx >= 0 && cy >= 0 && cx < w && cy < h) { solid[cy * w + cx] = v ? 1 : 0; near = null; } },
    /** does a feet box of half-width r centred at (x, y) touch a wall? */
    hits(x, y, r = 4) {
      const x0 = Math.floor((x - r) / cell), x1 = Math.floor((x + r) / cell);
      const y0 = Math.floor((y - r * 0.6) / cell), y1 = Math.floor((y + r * 0.6) / cell);
      for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) if (g.solid(cx, cy)) return true;
      return false;
    },
    /** move a feet box by (dx, dy), sliding along walls: returns the new [x, y] */
    move(x, y, dx, dy, r = 4) {
      let nx = x, ny = y;
      if (dx && !g.hits(x + dx, y, r)) nx = x + dx;
      if (dy && !g.hits(nx, y + dy, r)) ny = y + dy;
      return [nx, ny];
    },
    /** is the straight line between two points free of walls? */
    los(x0, y0, x1, y1) {
      const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / 4));
      for (let i = 1; i < n; i++) { const t = i / n; if (g.solidAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false; }
      return true;
    },
    /**
     * Can a watcher at (x, y) looking along `ang` (radians, +y down, 0 = right) see the point (tx, ty)?
     * `half` is the half-angle of the cone, `range` its reach; the line of sight must be clear.
     */
    sees(x, y, ang, half, range, tx, ty) {
      const dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy);
      if (d > range) return false;
      if (d > 2) {
        let da = Math.atan2(dy, dx) - ang;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        if (Math.abs(da) > half) return false;
      }
      return g.los(x, y, tx, ty);
    },
    /**
     * A* over the tiles (8 neighbours, no corner cutting). Returns the waypoints (tile centres, world px) from
     * (x0, y0) to (x1, y1), or null when there is no way through. A start / goal inside a wall is snapped to the
     * nearest free tile, so a caller never has to check that first.
     */
    path(x0, y0, x1, y1) {
      const w = g.w, h = g.h, N = w * h;
      const snap = (tx, ty) => {
        if (!g.solid(tx, ty)) return ty * w + tx;
        for (let r = 1; r <= 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const nx = tx + dx, ny = ty + dy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h && !g.solid(nx, ny)) return ny * w + nx;
        }
        return -1;
      };
      const s = snap(Math.min(w - 1, Math.max(0, Math.floor(x0 / cell))), Math.min(h - 1, Math.max(0, Math.floor(y0 / cell))));
      const e = snap(Math.min(w - 1, Math.max(0, Math.floor(x1 / cell))), Math.min(h - 1, Math.max(0, Math.floor(y1 / cell))));
      if (s < 0 || e < 0) return null;
      if (s === e) return [[x1, y1]];
      if (!cost) { cost = new Float32Array(N); from = new Int32Array(N); stamp = new Uint32Array(N); closed = new Uint32Array(N); heap = []; }
      if (!near) {
        // how crowded a free tile is (2 = a wall or prop beside it, 1 = one on a diagonal): the search pays a little
        // to keep off the walls, so walkers drift to the middle of a corridor instead of scraping along it
        near = new Uint8Array(N);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = y * w + x;
          if (g.solid(x, y)) continue;
          let n = 0;
          if (g.solid(x - 1, y) || g.solid(x + 1, y) || g.solid(x, y - 1) || g.solid(x, y + 1)) n += 2;
          if (g.solid(x - 1, y - 1) || g.solid(x + 1, y - 1) || g.solid(x - 1, y + 1) || g.solid(x + 1, y + 1)) n += 1;
          near[i] = n;
        }
      }
      const id = ++stampId;
      const ex = e % w, ey = (e / w) | 0;
      const hfn = (i) => { const dx = Math.abs((i % w) - ex), dy = Math.abs(((i / w) | 0) - ey); return (dx + dy) + (Math.SQRT2 - 2) * Math.min(dx, dy); };
      heap.length = 0;
      const push = (i, f) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; const t = heap[p]; heap[p] = heap[k]; heap[k] = t; k = p; } };
      const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = k * 2 + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; const t = heap[m]; heap[m] = heap[k]; heap[k] = t; k = m; } } return top[1]; };
      cost[s] = 0; from[s] = -1; stamp[s] = id; push(s, hfn(s));
      let found = false;
      while (heap.length) {
        const cur = pop();
        if (closed[cur] === id) continue;
        closed[cur] = id;
        if (cur === e) { found = true; break; }
        const cx = cur % w, cy = (cur / w) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || g.solid(nx, ny)) continue;
          if (dx && dy && (g.solid(cx + dx, cy) || g.solid(cx, cy + dy))) continue;      // never cut a corner
          const ni = ny * w + nx, c = cost[cur] + (dx && dy ? Math.SQRT2 : 1) + near[ni] * 0.45;
          if (stamp[ni] === id && c >= cost[ni]) continue;
          cost[ni] = c; from[ni] = cur; stamp[ni] = id;
          push(ni, c + hfn(ni));
        }
      }
      if (!found) return null;
      const out = [];
      for (let cur = e; cur !== -1; cur = from[cur]) out.push([(cur % w) * cell + cell / 2, (((cur / w) | 0) + 0.5) * cell]);
      out.reverse();
      out[out.length - 1] = [x1, y1];
      return out;
    },
  };
  let cost = null, from = null, stamp = null, closed = null, near = null, heap = [], stampId = 0;
  return g;
}

/**
 * A walking agent that never stays stuck: it plans with `grid.path`, follows the waypoints, re-plans when the goal
 * moves, and re-plans again if it stops making progress (a corner, a crate, another agent in the way).
 *   const m = createMover(grid, x, y);
 *   const arrived = m.go(dt, targetX, targetY, speed);   // m.x / m.y / m.vx / m.vy are updated
 */
export function createMover(grid, x = 0, y = 0) {
  const m = {
    x, y, vx: 0, vy: 0, path: null, i: 0, goalX: x, goalY: y, replanT: 0, stuckT: 0, stuckN: 0, wpT: 0, noPath: false, r: 4,
    /** the widest feet box a walker may use: a box wider than half a tile catches on the tile beside its own */
    rMax: 3,
    go(dt, tx, ty, speed, r = m.r) {
      const rr = Math.min(r, m.rMax);
      m.replanT -= dt;
      if (!m.path || (m.replanT <= 0 && Math.hypot(tx - m.goalX, ty - m.goalY) > 10)) {
        m.path = grid.path(m.x, m.y, tx, ty); m.i = 0; m.goalX = tx; m.goalY = ty; m.replanT = 0.45; m.wpT = 0;
      }
      const p = m.path;
      if (!p || !p.length) {
        // no way through: lean on the target for a moment, then stop and let the caller decide (detour, or give up)
        m.noPath = true;
        const dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy) || 1;
        const [nx, ny] = grid.move(m.x, m.y, (dx / d) * speed * dt, (dy / d) * speed * dt, rr);
        m.stuckT = Math.hypot(nx - m.x, ny - m.y) < speed * dt * 0.3 ? m.stuckT + dt : 0;
        m.x = nx; m.y = ny;
        if (m.stuckT > 0.35) { m.vx = 0; m.vy = 0; } else { m.vx = (dx / d) * speed; m.vy = (dy / d) * speed; }
        return false;
      }
      m.noPath = false;
      const last = m.i >= p.length - 1;
      let wx = p[m.i][0], wy = p[m.i][1];
      let dx = wx - m.x, dy = wy - m.y, d = Math.hypot(dx, dy);
      m.wpT += dt;
      // a waypoint that cannot be reached in 0.7 s is dropped (the feet box is wider than the gap the path found)
      if (d < 2.5 || (m.wpT > 0.7 && !last)) {
        if (last) { m.vx = 0; m.vy = 0; return Math.hypot(tx - m.x, ty - m.y) < 4 || m.wpT > 1.5; }   // an unreachable goal counts as reached
        m.i++; m.wpT = 0; wx = p[m.i][0]; wy = p[m.i][1]; dx = wx - m.x; dy = wy - m.y; d = Math.hypot(dx, dy) || 1;
      }
      m.vx = (dx / d) * speed; m.vy = (dy / d) * speed;
      const [nx, ny] = grid.move(m.x, m.y, m.vx * dt, m.vy * dt, rr);
      if (Math.hypot(nx - m.x, ny - m.y) < speed * dt * 0.3) {
        m.stuckT += dt;
        if (m.stuckT > 0.3) {
          m.stuckT = 0;
          // blocked twice in a row at the same spot: the plan from here is no better, so drop this waypoint and go on
          if (m.stuckN >= 1 && m.i < p.length - 1) { m.i++; m.stuckN = 0; m.wpT = 0; }
          else { m.path = null; m.stuckN++; }                     // otherwise plan again from where we stand
        }
      } else { m.stuckT = 0; m.stuckN = 0; }
      m.x = nx; m.y = ny;
      return false;
    },
  };
  return m;
}

/** A follow camera for a top-down world: float top-left, clamped to the world, smoothed, with screen shake. */
export function createFollowCam(o) {
  const cam = {
    x: 0, y: 0, prevX: 0, prevY: 0, shakeX: 0, shakeY: 0, trauma: 0, t: 0,
    viewW: o.viewW, viewH: o.viewH, worldW: o.worldW, worldH: o.worldH, focusY: o.focusY ?? 0.56,
    clampX(v) { return o.worldW <= o.viewW ? (o.worldW - o.viewW) / 2 : Math.min(Math.max(v, 0), o.worldW - o.viewW); },
    clampY(v) { return o.worldH <= o.viewH ? (o.worldH - o.viewH) / 2 : Math.min(Math.max(v, 0), o.worldH - o.viewH); },
    snap(x, y) { cam.x = cam.prevX = cam.clampX(x - o.viewW / 2); cam.y = cam.prevY = cam.clampY(y - o.viewH * cam.focusY); },
    update(dt, x, y) {
      cam.prevX = cam.x; cam.prevY = cam.y; cam.t += dt;
      const gx = cam.clampX(x - o.viewW / 2), gy = cam.clampY(y - o.viewH * cam.focusY);
      const k = 1 - Math.exp(-(o.rate ?? 9) * dt);
      cam.x += (gx - cam.x) * k; cam.y += (gy - cam.y) * k;
      if (Math.abs(gx - cam.x) < 0.05) cam.x = gx;
      if (Math.abs(gy - cam.y) < 0.05) cam.y = gy;
      cam.trauma = Math.max(0, cam.trauma - dt * 1.6);
      const s = cam.trauma * cam.trauma;
      cam.shakeX = s * 6 * Math.sin(cam.t * 61.3) * Math.cos(cam.t * 17.1);
      cam.shakeY = s * 4 * Math.sin(cam.t * 53.7 + 1.3) * Math.cos(cam.t * 23.9);
    },
    shake(v) { cam.trauma = Math.min(1, cam.trauma + v); },
  };
  return cam;
}

/**
 * The top-down scene skeleton.
 * @param {any} app
 * @param {any} ctx the shell context (hud, say, clue, complete, fail, sfx …)
 * @param {{
 *   grid: ReturnType<typeof createGrid>, hero: any, speed?: number, heroRadius?: number, focusY?: number,
 *   palette: string, env: object, bake: (a: any, stage: any) => any,
 *   hud?: object, onEnter?: (a: any, stage: any) => void, onUpdate?: (dt: number, a: any, stage: any) => void,
 *   onRender?: (r: any, stage: any) => void, freeze?: () => boolean
 * }} o
 */
export function createStage(app, ctx, o) {
  const W = app.width, H = app.height, grid = o.grid, hero = o.hero;
  const cam = createFollowCam({ viewW: W, viewH: H, worldW: grid.W, worldH: grid.H, focusY: o.focusY });
  const list = [];                                   // everything that stands on the floor, y-sorted every frame
  const stage = {
    W, H, grid, cam, hero, ctx, app,
    heroX: 0, heroY: 0, heroVx: 0, heroVy: 0,
    speed: o.speed ?? 62, heroRadius: o.heroRadius ?? 4, canMove: true,
    /** true = the controls are reversed (a curse in the last level) */
    invert: false,
    /** an actor from src/game/chars (drawn at its feet) */
    add(actor, z) { const e = { y: () => actor.s.y, draw: (r) => actor.draw(r, z), on: true }; list.push(e); return e; },
    /** anything else with a depth: { y: number | () => number, draw(r) } */
    addDrawable(d) { const e = { y: typeof d.y === 'function' ? d.y : () => d.y, draw: d.draw, on: true }; list.push(e); return e; },
    remove(e) { const i = list.indexOf(e); if (i >= 0) list.splice(i, 1); },
    /** the nearest of `items` ({ x, y }) within `reach` of the hero, or null */
    nearest(items, reach = 18) {
      let best = null, bd = reach;
      for (const it of items) { const d = Math.hypot(it.x - stage.heroX, it.y - stage.heroY); if (d < bd) { bd = d; best = it; } }
      return best;
    },
    /** place the hero (and the camera) without a transition */
    place(x, y) { stage.heroX = x; stage.heroY = y; hero.step(0, x, y, 0, 0); cam.snap(x, y); },
  };

  const scene = {
    camera: cam,
    enter(a) {
      a.renderer.setEnvironment({ palette: o.palette, ...o.env });
      stage.baked = o.bake(a, stage);
      a.setLayers(stage.baked);
      if (o.hud) ctx.hud.begin(o.hud);
      stage.place(o.start?.x ?? grid.W / 2, o.start?.y ?? grid.H / 2);
      if (o.onEnter) o.onEnter(a, stage);
    },
    update(dt, a) {
      const inv = stage.invert ? -1 : 1;
      const ix = stage.canMove && !ctx.blocked ? a.input.axisX() * inv : 0, iy = stage.canMove && !ctx.blocked ? a.input.axisY() * inv : 0;
      const m = Math.hypot(ix, iy) || 1, sp = stage.speed * (o.freeze && o.freeze() ? 0 : 1);
      const vx = (ix / m) * sp * (ix || iy ? 1 : 0), vy = (iy / m) * sp * (ix || iy ? 1 : 0);
      const [nx, ny] = grid.move(stage.heroX, stage.heroY, vx * dt, vy * dt, stage.heroRadius);
      stage.heroVx = (nx - stage.heroX) / dt; stage.heroVy = (ny - stage.heroY) / dt;
      stage.heroX = nx; stage.heroY = ny;
      hero.step(dt, nx, ny, stage.heroVx, stage.heroVy);
      cam.update(dt, nx, ny - 10);
      a.renderer.setScreenShake(cam.shakeX, cam.shakeY);
      if (o.onUpdate) o.onUpdate(dt, a, stage);
    },
    render(r) {
      for (const e of list) if (e.on) list.sort((p, q) => p.y() - q.y());
      for (const e of list) if (e.on) e.draw(r);
      // the lights the bake collected (torches, windows, crystals) are static: re-add them every frame
      if (stage.baked && stage.baked.lights) for (const l of stage.baked.lights) r.addLight(l);
      if (o.onRender) o.onRender(r, stage);
    },
    inspect() {
      const b = hero.R.bounds ? hero.R.bounds(stage.heroX, stage.heroY, [0, 0, 0, 0]) : null;
      return { hero: [Math.round(stage.heroX), Math.round(stage.heroY)], box: b, cam: [Math.round(cam.x), Math.round(cam.y)], n: list.length };
    },
  };
  stage.scene = scene;
  return stage;
}

/** Depth of a prop standing on the floor at world y (so it sorts with the actors). */
export const zOf = (y) => Z.PROP + (y % 1000) / 100000;

/**
 * A minimap for a tile world: a small pixel canvas in the shell's frame, toggled with the `map` action (M).
 * The walls are painted once; `update` repaints the dots (hero, objective, guards …).
 *   const map = createMinimap(grid);
 *   map.toggle(); map.update(dt, [{ x, y, color: '#ffd870', size: 3 }]);
 */
export function createMinimap(grid, o = {}) {
  const frame = document.getElementById('frame');
  const cv = document.createElement('canvas');
  cv.width = grid.w; cv.height = grid.h;
  cv.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);image-rendering:pixelated;display:none;z-index:6;border:1px solid rgba(230,200,143,.55);background:#07080d;box-shadow:0 0 0 9999px rgba(3,4,8,.72);';
  frame.appendChild(cv);
  const base = document.createElement('canvas');
  base.width = grid.w; base.height = grid.h;
  const g = cv.getContext('2d'), bg = base.getContext('2d');
  const paint = () => {
    for (let y = 0; y < grid.h; y++) for (let x = 0; x < grid.w; x++) {
      bg.fillStyle = grid.solid(x, y) ? (o.wall ?? '#151b28') : (o.floor ?? '#525c70');
      bg.fillRect(x, y, 1, 1);
    }
  };
  paint();
  const fit = () => {
    const k = Math.max(1, Math.floor(frame.clientWidth * (o.share ?? 0.62) / grid.w));
    cv.style.width = `${grid.w * k}px`; cv.style.height = `${grid.h * k}px`;
  };
  fit();
  window.addEventListener('resize', fit);
  const m = {
    el: cv, open: false,
    toggle(v) { m.open = v ?? !m.open; cv.style.display = m.open ? 'block' : 'none'; if (m.open) paint(); },
    /** dots: [{ x, y, color?, size? }] in world px */
    update(dots) {
      if (!m.open) return;
      g.drawImage(base, 0, 0);
      for (const d of dots) {
        const s = d.size ?? 2;
        g.fillStyle = d.color ?? '#ffffff';
        g.fillRect(Math.round(d.x / grid.cell) - (s >> 1), Math.round(d.y / grid.cell) - (s >> 1), s, s);
      }
    },
    dispose() { cv.remove(); window.removeEventListener('resize', fit); },
  };
  return m;
}

/**
 * An arrow at the edge of the screen that points at a target outside the view (so the player never loses the
 * objective). Call it in `onRender` with the camera and the target in world px.
 */
export function drawGuideArrow(r, cam, viewW, viewH, tx, ty, t, color = 0xffd870) {
  const sx = tx - cam.x, sy = ty - cam.y;
  if (sx > 12 && sx < viewW - 12 && sy > 12 && sy < viewH - 12) return;
  const cx = viewW / 2, cy = viewH / 2, dx = sx - cx, dy = sy - cy;
  const k = Math.min((viewW / 2 - 18) / Math.abs(dx || 1e-6), (viewH / 2 - 18) / Math.abs(dy || 1e-6));
  const px = Math.round(cam.x + cx + dx * k), py = Math.round(cam.y + cy + dy * k), a = Math.atan2(dy, dx);
  const pulse = Math.round(1.5 * Math.sin(t * 6)), tip = 9 + pulse, back = 7;
  const tri = (grow) => [
    px + Math.cos(a) * (tip + grow), py + Math.sin(a) * (tip + grow),
    px + Math.cos(a + 2.5) * (back + grow), py + Math.sin(a + 2.5) * (back + grow),
    px + Math.cos(a - 2.5) * (back + grow), py + Math.sin(a - 2.5) * (back + grow),
  ];
  r.fx.style({ z: 0, lit: false, blend: 'alpha' });
  r.fx.poly(tri(2), 0x000000, 0.6, 3);                     // a dark rim so it reads on any background
  r.fx.poly(tri(0), color, 0.95, 3);
}
