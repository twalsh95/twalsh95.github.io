/* Photos: shrunk before saving (long side 1600 px, JPEG), with a 400 px thumbnail for lists. */
import * as store from './db.js';
import { uid } from './ui.js';

const urls = new Map(); // id + size -> object URL

async function decode(file) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { /* fall through */ }
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    const u = URL.createObjectURL(file);
    img.onload = () => { URL.revokeObjectURL(u); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(u); reject(new Error('That file isn\'t a picture this browser can open.')); };
    img.src = u;
  });
}

function shrink(img, max, quality) {
  const w0 = img.width || img.naturalWidth, h0 = img.height || img.naturalHeight;
  const k = Math.min(1, max / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  g.drawImage(img, 0, 0, w, h);
  return new Promise((resolve) => c.toBlob((b) => resolve({ blob: b, w, h }), 'image/jpeg', quality));
}

/* Save a picture file. Returns the photo record (without re-reading it). */
export async function addPhoto(file) {
  const img = await decode(file);
  const full = await shrink(img, 1600, 0.82);
  const thumb = await shrink(img, 400, 0.75);
  if (img.close) img.close();
  const rec = { id: uid('p'), blob: full.blob, thumb: thumb.blob, w: full.w, h: full.h, createdAt: Date.now() };
  await store.put('photos', rec);
  return rec;
}

export async function photoUrl(id, size = 'thumb') {
  const key = id + ':' + size;
  if (urls.has(key)) return urls.get(key);
  const rec = await store.get('photos', id);
  if (!rec) return null;
  const blob = size === 'full' ? rec.blob : (rec.thumb || rec.blob);
  const u = URL.createObjectURL(blob);
  urls.set(key, u);
  return u;
}

export async function deletePhoto(id) {
  for (const s of ['thumb', 'full']) { const k = id + ':' + s; if (urls.has(k)) { URL.revokeObjectURL(urls.get(k)); urls.delete(k); } }
  await store.del('photos', id);
}

/* An <img> that fills in once its photo is loaded. */
export function photoImg(id, alt = '', size = 'thumb', cls = '') {
  const img = document.createElement('img');
  img.alt = alt; img.loading = 'lazy'; img.decoding = 'async';
  if (cls) img.className = cls;
  photoUrl(id, size).then((u) => { if (u) img.src = u; });
  return img;
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(url) {
  const res = await fetch(url);
  return res.blob();
}
