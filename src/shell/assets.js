// src/shell/assets.js — story images and portraits.
// Every image is fetched as a blob (`fetch('assets/img/<id>.webp')`), which works both in dev (the static server) and
// in the single-file build (build-single.mjs --embed answers those fetches from the page). On a plain file:// page
// without the embed shim the fetch fails, so we fall back to a direct <img src>.

const DIR = 'assets/img/';
const urls = new Map();     // id -> object URL (or the direct path)
const images = new Map();   // id -> HTMLImageElement
const pending = new Map();  // id -> Promise<string>

function direct(id) { return `${DIR}${id}.webp`; }

/** @returns {Promise<string>} the URL to use for <img src> / background-image */
export function imageUrl(id) {
  if (urls.has(id)) return Promise.resolve(urls.get(id));
  if (pending.has(id)) return pending.get(id);
  const p = (async () => {
    let url = direct(id);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const type = res.headers.get('Content-Type') || '';
      if (!/^image\//.test(type)) throw new Error(`not an image (${type})`);
      url = URL.createObjectURL(await res.blob());
    } catch (e) {
      // dev only: a missing asset should be visible, not fatal
      console.warn('[assets] fetch failed, using direct path:', id, e && e.message);
    }
    urls.set(id, url);
    return url;
  })();
  pending.set(id, p);
  return p;
}

/** The URL of an already loaded image (synchronous); the direct path when it has not been fetched yet. */
export function cachedUrl(id) { return urls.get(id) || direct(id); }

/** An <img> element for an id (loads in the background; resolves when decoded). */
export function image(id) {
  let img = images.get(id);
  if (!img) { img = new Image(); img.decoding = 'async'; img.alt = ''; images.set(id, img); imageUrl(id).then((u) => { img.src = u; }); }
  return img;
}

/** Load and decode a set of images; resolves when all are ready (missing ones resolve anyway, with a warning). */
export async function preload(ids) {
  await Promise.all([...new Set(ids)].map(async (id) => {
    const u = await imageUrl(id);
    const img = new Image();
    img.src = u;
    try { await img.decode(); } catch (e) { console.warn('[assets] could not decode', id); }
  }));
}

/** CSS background-image value for an id (waits for the URL). */
export async function bg(id) { return `url("${await imageUrl(id)}")`; }
