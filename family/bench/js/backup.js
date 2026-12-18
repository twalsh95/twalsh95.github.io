/* One file with everything: people, projects, sketches, photos (as data URLs) and settings. */
import * as db from './db.js';
import { blobToDataUrl, dataUrlToBlob } from './photos.js';

export async function exportAll(settings) {
  const out = { app: 'bench', version: 1, exportedAt: new Date().toISOString(), settings };
  for (const s of ['people', 'projects', 'sketches']) out[s] = await db.all(s);
  out.photos = [];
  for (const p of await db.all('photos')) {
    out.photos.push({ id: p.id, w: p.w, h: p.h, createdAt: p.createdAt, blob: await blobToDataUrl(p.blob), thumb: p.thumb ? await blobToDataUrl(p.thumb) : null });
  }
  return out;
}

/* Replace everything with a backup. Returns counts. */
export async function importAll(data) {
  if (!data || data.app !== 'bench') throw new Error('This file isn\'t a Bench backup.');
  const counts = {};
  for (const s of ['people', 'projects', 'sketches']) {
    if (!Array.isArray(data[s])) continue;
    await db.clearStore(s);
    for (const r of data[s]) if (r && r.id) await db.put(s, r);
    counts[s] = data[s].length;
  }
  if (Array.isArray(data.photos)) {
    await db.clearStore('photos');
    for (const p of data.photos) {
      if (!p || !p.id || !p.blob) continue;
      await db.put('photos', { id: p.id, w: p.w, h: p.h, createdAt: p.createdAt, blob: await dataUrlToBlob(p.blob), thumb: p.thumb ? await dataUrlToBlob(p.thumb) : null });
    }
    counts.photos = data.photos.length;
  }
  return counts;
}
