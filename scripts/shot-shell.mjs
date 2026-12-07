// scripts/shot-shell.mjs — drive the whole game (DOM shell + pixel canvas) in headless Chrome and take screenshots.
//   node scripts/shot-shell.mjs --out shots/shell [--query "a=1&b=2"] [--size 1280x720] [--steps '[{...}]' | --steps file.json]
// Steps: { wait: ms } · { key: 'Enter', hold?: ms } · { click: [x, y] } · { clickSel: '.css' } · { clickText: '继续' }
//        { eval: 'js' } · { waitFor: 'js', timeout?: ms } · { shot: 'name.png' } · { log: 'text' }
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = process.env.PIXELCORE_SKILL || 'C:/Users/Lenovo/.trae-cn/skills/pixelcore';
const argv = process.argv.slice(2);
const arg = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
const out = path.resolve(ROOT, arg('--out', 'shots/shell'));
const query = arg('--query', '');
const [vw, vh] = arg('--size', '1280x720').split('x').map(Number);
let steps = arg('--steps', '[]');
if (fs.existsSync(steps)) steps = fs.readFileSync(steps, 'utf8');
steps = JSON.parse(steps);
const base = process.env.PX_BASE || `http://localhost:${process.env.PX_PORT || 8692}`;
fs.mkdirSync(out, { recursive: true });
// start the static server when nothing answers on the port
async function up() { try { return (await fetch(`${base}/index.html`)).ok; } catch { return false; } }
if (!(await up())) {
  spawnSync(process.execPath, [path.join(SKILL, 'scripts/serve.mjs'), '--port', new URL(base).port || '8692', '--detach'], { cwd: ROOT, stdio: 'inherit' });
  for (let i = 0; i < 40 && !(await up()); i++) await new Promise((r) => setTimeout(r, 250));
}

const { launch } = await import(pathToFileURL(path.join(SKILL, 'scripts/harness.mjs')).href);
const page = await launch({ width: vw, height: vh, print: (l) => console.log('[page]', l), autoServe: true, rafCheck: false, gpu: arg('--gpu', undefined) });
let failed = false;
try {
  await page.goto(`${base}/${arg('--page', 'index.html')}${query ? `?${query}` : ''}`, { timeout: 60000 });
  await page.waitFor('window.__px && window.__px.ready', { timeout: Number(arg('--ready-timeout', 240000)) });
  for (const [i, s] of steps.entries()) {
    const tag = `step ${i + 1}`;
    if (s.wait) await page.wait(s.wait);
    else if (s.key) await page.key(s.key, 'press', s.hold ?? 60);
    else if (s.click) await page.mouse('click', s.click[0], s.click[1]);
    else if (s.clickSel || s.clickText) {
      const find = s.clickSel ? `document.querySelector(${JSON.stringify(s.clickSel)})` : `[...document.querySelectorAll('button')].find(b => b.textContent.includes(${JSON.stringify(s.clickText)}))`;
      const r = await page.eval(`(() => { const e = ${find}; if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      if (!r) { console.log(`${tag}: element not found (${s.clickSel || s.clickText})`); failed = true; continue; }
      await page.mouse('click', r[0], r[1]);
    } else if (s.eval) { const v = await page.eval(s.eval); if (v !== undefined) console.log(`${tag}:`, typeof v === 'string' ? v : JSON.stringify(v)); }
    else if (s.waitFor) await page.waitFor(s.waitFor, { timeout: s.timeout ?? 15000 });
    else if (s.shot) { await page.shot(path.join(out, s.shot)); console.log(`${tag}: shot ${s.shot}`); }
    else if (s.log) console.log(`${tag}: ${s.log}`);
  }
} catch (e) {
  console.error('ERROR', e.message);
  failed = true;
  try { await page.shot(path.join(out, 'error.png')); } catch { /* ignore */ }
} finally {
  await page.close();
}
process.exit(failed ? 1 : 0);
