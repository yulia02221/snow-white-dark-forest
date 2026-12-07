// src/game/levels/stub.js — a stand-in scene for a level that has not been built yet (it completes on E).
import { bakeScene, Z, rampFrom, buildPalette, registerPalette } from '../../../engine/pixelcore.js';

const R = rampFrom([0x0e1116, 0x46505c, 0xaab4c0], 12);
const registered = new Set();

export function stubLevel(name, note = '尚未实现') {
  return (app, ctx) => {
    const W = app.width, H = app.height;
    return {
      camera: { x: 0, y: 0 },
      enter(a) {
        if (!registered.has(name)) { registerPalette(`stub-${name}`, buildPalette({ ramps: [R] })); registered.add(name); }
        a.renderer.setEnvironment({ palette: `stub-${name}`, sky: { top: [0.02, 0.02, 0.04], bottom: [0.05, 0.05, 0.08] }, ambient: { near: [0.3, 0.31, 0.36], far: [0.3, 0.3, 0.35] }, sun: { dir: [0.3, 0.95], intensity: 0.5 } });
        a.setLayers(bakeScene({
          seed: 1, view: [W, H], size: [W, H],
          layers: [{ name: 'play', z: Z.SURFACE, parallax: 1 }],
          stages: [{ name: 'floor', paint(c) { c.layers.play.brush({ z: Z.SURFACE, occ: 0, nx: 0, ny: -0.72 }).rect(0, 0, W, H, R[6]); } }],
        }));
        ctx.hud.begin({ objective: `${name}：${note}` });
      },
      update(dt, a) { if (a.input.pressed('interact')) ctx.complete({ stub: true }); },
      render() {},
      inspect() { return { level: name, stub: true }; },
    };
  };
}
