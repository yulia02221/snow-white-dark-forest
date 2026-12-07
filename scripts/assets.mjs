// scripts/assets.mjs — turn the generated story images into game assets.
//   node scripts/assets.mjs [--only id,id] [--force] [--quality 0.82]
// Reads  assets/story/raw/<id>.(jpg|png)  (+ briefs.json for the kind, + crops.json for per-image crop overrides)
// Writes assets/img/<id>.webp and assets/img/manifest.json
// The image model stamps a small "AI生成" watermark in the bottom-right corner; scenes and food are cropped to the
// top-left 91.5 % (the same aspect), portraits are square-cropped from the upper part. No server needed: every file is
// handed to a headless Chrome canvas as a data URL.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = process.env.PIXELCORE_SKILL || 'C:/Users/Lenovo/.trae-cn/skills/pixelcore';
const RAW = path.join(ROOT, 'assets/story/raw');
const OUT = path.join(ROOT, 'assets/img');
const argv = process.argv.slice(2);
const arg = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
const only = arg('--only', '') ? new Set(arg('--only', '').split(',')) : null;
const force = argv.includes('--force');
const Q = Number(arg('--quality', '0.82'));

const SPEC = {
  scene: { crop: [0, 0, 0.915, 0.915], w: 1600, h: 900, q: Q },
  portrait: { crop: 'square-top', w: 640, h: 640, q: Q + 0.02 },
  food: { crop: [0, 0, 0.915, 0.915], w: 640, h: 640, q: Q + 0.02 },
};

const briefs = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/story/briefs.json'), 'utf8'));
let crops = {};
const cropsFile = path.join(ROOT, 'assets/story/crops.json');
if (fs.existsSync(cropsFile)) crops = JSON.parse(fs.readFileSync(cropsFile, 'utf8'));
let status = {};
const statusFile = path.join(RAW, 'status.json');
if (fs.existsSync(statusFile)) status = JSON.parse(fs.readFileSync(statusFile, 'utf8'));

const kinds = new Map(briefs.images.map((i) => [i.id, i.kind]));
kinds.set('f04-mirror-cracked', 'scene');
const ids = [...new Set([...kinds.keys(), ...Object.keys(status)])].filter((id) => !only || only.has(id));

const { launch } = await import(pathToFileURL(path.join(SKILL, 'scripts/harness.mjs')).href);
const page = await launch({ width: 400, height: 300, print: null, quiet: true, rafCheck: false, autoServe: false });
await page.goto('about:blank');

const manifestFile = path.join(OUT, 'manifest.json');
const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : {};
fs.mkdirSync(OUT, { recursive: true });

let done = 0, skipped = 0, missing = [];
for (const id of ids) {
  const kind = kinds.get(id) || (id.startsWith('pt-') ? 'portrait' : 'scene');
  const spec = SPEC[kind];
  const outFile = path.join(OUT, `${id}.webp`);
  const st = status[id];
  const rawName = (st && st.file) || ['jpg', 'jpeg', 'png', 'webp'].map((e) => `${id}.${e}`).find((n) => fs.existsSync(path.join(RAW, n)));
  if (!rawName || !fs.existsSync(path.join(RAW, rawName))) { missing.push(id); continue; }
  const rawFile = path.join(RAW, rawName);
  if (!force && fs.existsSync(outFile) && fs.statSync(outFile).mtimeMs >= fs.statSync(rawFile).mtimeMs) { skipped++; continue; }
  const mime = rawName.endsWith('.png') ? 'image/png' : rawName.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
  const b64 = fs.readFileSync(rawFile).toString('base64');
  const crop = crops[id] || spec.crop;
  const res = await page.eval(`(async () => {
    const b64 = ${JSON.stringify(b64)}, mime = ${JSON.stringify(mime)}, crop = ${JSON.stringify(crop)}, outW = ${spec.w}, outH = ${spec.h}, q = ${spec.q};
    const bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const bmp = await createImageBitmap(new Blob([u8], { type: mime }));
    let sx, sy, sw, sh;
    if (crop === 'square-top') { sw = bmp.width; sh = bmp.width; sx = 0; sy = Math.round(bmp.height * 0.06); }
    else { sx = Math.round(crop[0] * bmp.width); sy = Math.round(crop[1] * bmp.height); sw = Math.round((crop[2] - crop[0]) * bmp.width); sh = Math.round((crop[3] - crop[1]) * bmp.height); }
    // two-step downscale (halve first when the ratio is > 1.5) for clean edges
    let src = bmp, dx = 0, dy = 0, dw = sw, dh = sh;
    while (dw / 2 >= outW * 1.05 && dh / 2 >= outH * 1.05) {
      const c = new OffscreenCanvas(Math.round(dw / 2), Math.round(dh / 2)), g = c.getContext('2d');
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(src, dx, dy, dw, dh, 0, 0, c.width, c.height);
      src = c; dx = 0; dy = 0; dw = c.width; dh = c.height;
    }
    const c = new OffscreenCanvas(outW, outH), g = c.getContext('2d');
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(src, dx, dy, dw, dh, 0, 0, outW, outH);
    const out = await c.convertToBlob({ type: 'image/webp', quality: q });
    const buf = new Uint8Array(await out.arrayBuffer());
    let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return { b64: btoa(s), w: bmp.width, h: bmp.height };
  })()`);
  fs.writeFileSync(outFile, Buffer.from(res.b64, 'base64'));
  manifest[id] = { kind, w: spec.w, h: spec.h, bytes: fs.statSync(outFile).size, src: [res.w, res.h], status: st ? st.status : 'ok' };
  done++;
  console.log(`ok   ${id.padEnd(24)} ${String(res.w).padStart(5)}x${String(res.h).padEnd(5)} -> ${spec.w}x${spec.h}  ${(manifest[id].bytes / 1024).toFixed(0)} KB`);
}
fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 1));
await page.close();
const total = Object.values(manifest).reduce((a, m) => a + m.bytes, 0);
console.log(`\n${done} written, ${skipped} up to date, ${missing.length} missing; ${Object.keys(manifest).length} assets, ${(total / 1048576).toFixed(2)} MB`);
if (missing.length) console.log('missing:', missing.join(', '));
