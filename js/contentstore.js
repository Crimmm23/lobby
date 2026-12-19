// contentstore.js — 内容工坊的数据层
// 默认内容（js/content.js） → 线上发布包（根目录 media-pack.json） → 这台设备上的修改（localStorage + IndexedDB）
// 照片和视频的二进制放在 IndexedDB，不把几 MB 的 base64 塞进 localStorage。

export const DOC_KEY = 'nightlobby.content.v2';
const DB_NAME = 'nightlobby-media';
const STORE = 'media';

let dbPromise = null;
function openDB() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('这个浏览器不支持 IndexedDB'));
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('无法打开媒体库'));
    });
  }
  return dbPromise;
}
async function dbOp(mode, run) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    let result;
    const req = run(tx.objectStore(STORE));
    if (req) req.onsuccess = () => { result = req.result; };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || new Error('媒体库读写失败'));
    tx.onabort = () => reject(tx.error || new Error('媒体库事务中断'));
  });
}
export const putBlob = (key, blob) => dbOp('readwrite', (s) => s.put(blob, key));
export const getBlob = (key) => dbOp('readonly', (s) => s.get(key));
export const delBlob = (key) => dbOp('readwrite', (s) => (key ? s.delete(key) : null));
export const clearBlobs = async () => {
  try { await dbOp('readwrite', (s) => s.clear()); } catch (e) { /* 空库也没关系 */ }
  revokeUrls();
};

const urlCache = new Map();
export async function urlForBlob(key) {
  if (!key) return '';
  if (urlCache.has(key)) return urlCache.get(key);
  try {
    const blob = await getBlob(key);
    if (!blob) return '';
    const url = URL.createObjectURL(blob);
    urlCache.set(key, url);
    return url;
  } catch (e) {
    return '';
  }
}
export function revokeUrl(key) {
  if (!key) return;
  const u = urlCache.get(key);
  if (u) { try { URL.revokeObjectURL(u); } catch (e) {} urlCache.delete(key); }
}
export function revokeUrls() {
  for (const u of urlCache.values()) { try { URL.revokeObjectURL(u); } catch (e) {} }
  urlCache.clear();
}

const clone = (o) => JSON.parse(JSON.stringify(o));
const clean = (v, n) => String(v == null ? '' : v).replace(/\r/g, '').slice(0, n);

// ── 默认内容 + 发布包 ───────────────────────────────
async function fetchPack(timeoutMs = 2600) {
  if (location.protocol === 'file:') return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch('./media-pack.json', { cache: 'no-store', signal: ctrl.signal });
    if (!res.ok) return null;
    const text = await res.text();
    if (!text || text.length > 100 * 1024 * 1024) return null;
    const pack = JSON.parse(text);
    return pack && typeof pack === 'object' ? pack : null;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function mergePack(base, pack) {
  if (!pack) return base;
  for (const k of ['siteName', 'siteNameEn', 'tagline']) {
    if (typeof pack[k] === 'string' && pack[k].trim()) base[k] = clean(pack[k].trim(), 300);
  }
  if (pack.owner && typeof pack.owner === 'object') base.owner = { ...base.owner, ...pack.owner };
  if (Array.isArray(pack.photos) && pack.photos.length) {
    base.photos = base.photos.map((bp, i) => {
      const pp = pack.photos[i];
      if (!pp || typeof pp !== 'object') return bp;
      const next = { ...bp, title: clean(pp.title ?? bp.title, 60), caption: clean(pp.caption ?? bp.caption, 180) };
      if (typeof pp.src === 'string' && pp.src) next.src = pp.src;
      return next;
    });
  }
  if (Array.isArray(pack.loadingPhotos) && pack.loadingPhotos.length) {
    base.loadingPhotos = (base.loadingPhotos || []).map((bp, i) => {
      const pp = pack.loadingPhotos[i];
      if (!pp || typeof pp !== 'object') return bp;
      const next = { ...bp, title: clean(pp.title ?? bp.title, 60), caption: clean(pp.caption ?? bp.caption, 180) };
      if (typeof pp.src === 'string' && pp.src) next.src = pp.src;
      return next;
    });
  }
  if (pack.video && typeof pack.video === 'object') {
    base.video = { ...base.video, title: clean(pack.video.title ?? base.video.title, 60), caption: clean(pack.video.caption ?? base.video.caption, 180), bvid: clean(pack.video.bvid ?? base.video.bvid, 40) };
    if (typeof pack.video.src === 'string' && pack.video.src) base.video.src = pack.video.src;
    if (typeof pack.video.poster === 'string' && pack.video.poster) base.video.poster = pack.video.poster;
  }
  if (pack.music && typeof pack.music === 'object') base.music = { ...base.music, ...pack.music };
  return base;
}

// ── 编辑文档（localStorage 里保存的东西） ─────────────
export function docFromBase(base) {
  return {
    version: 2,
    siteName: base.siteName || '', siteNameEn: base.siteNameEn || '', tagline: base.tagline || '',
    photos: (base.photos || []).map((p) => ({
      title: p.title || '', caption: p.caption || '', art: p.art || 'city',
      aspect: Number(p.aspect) || 1.2, seed: Number(p.seed) || 1,
      mediaKey: '', srcFromBase: !!p.src
    })),
    loadingPhotos: (base.loadingPhotos || []).map((p) => ({
      title: p.title || '', caption: p.caption || '', art: p.art || 'city',
      aspect: Number(p.aspect) || 0.86, seed: Number(p.seed) || 1,
      mediaKey: '', srcFromBase: !!p.src
    })),
    video: {
      title: (base.video && base.video.title) || '', caption: (base.video && base.video.caption) || '',
      bvid: (base.video && base.video.bvid) || '', mediaKey: '', poster: '',
      srcFromBase: !!(base.video && base.video.src)
    }
  };
}

function normalizeDoc(raw, base) {
  if (!raw || typeof raw !== 'object' || raw.version !== 2) return null;
  const def = docFromBase(base);
  const doc = {
    version: 2,
    siteName: clean(raw.siteName ?? def.siteName, 60),
    siteNameEn: clean(raw.siteNameEn ?? def.siteNameEn, 60),
    tagline: clean(raw.tagline ?? def.tagline, 180),
    photos: def.photos.map((dp, i) => {
      const rp = Array.isArray(raw.photos) ? raw.photos[i] : null;
      if (!rp || typeof rp !== 'object') return dp;
      return {
        ...dp,
        title: clean(rp.title ?? dp.title, 60),
        caption: clean(rp.caption ?? dp.caption, 180),
        mediaKey: typeof rp.mediaKey === 'string' ? rp.mediaKey : '',
        srcFromBase: rp.srcFromBase === undefined ? dp.srcFromBase : !!rp.srcFromBase
      };
    }),
    loadingPhotos: def.loadingPhotos.map((dp, i) => {
      const rp = Array.isArray(raw.loadingPhotos) ? raw.loadingPhotos[i] : null;
      if (!rp || typeof rp !== 'object') return dp;
      return {
        ...dp,
        title: clean(rp.title ?? dp.title, 60),
        caption: clean(rp.caption ?? dp.caption, 180),
        mediaKey: typeof rp.mediaKey === 'string' ? rp.mediaKey : '',
        srcFromBase: rp.srcFromBase === undefined ? dp.srcFromBase : !!rp.srcFromBase
      };
    }),
    video: (() => {
      const rv = raw.video && typeof raw.video === 'object' ? raw.video : {};
      const dv = def.video;
      return {
        title: clean(rv.title ?? dv.title, 60),
        caption: clean(rv.caption ?? dv.caption, 180),
        bvid: clean(rv.bvid ?? dv.bvid, 40),
        mediaKey: typeof rv.mediaKey === 'string' ? rv.mediaKey : '',
        poster: typeof rv.poster === 'string' ? rv.poster : '',
        srcFromBase: rv.srcFromBase === undefined ? dv.srcFromBase : !!rv.srcFromBase
      };
    })()
  };
  return doc;
}

// ── 把文档变成运行时可直接使用的 content ──────────────
export async function hydrateContent(doc, base) {
  const out = clone(base);
  out.siteName = doc.siteName || base.siteName || '';
  out.siteNameEn = doc.siteNameEn || base.siteNameEn || '';
  out.tagline = doc.tagline || '';
  out.owner = out.owner || {};
  out.music = out.music || {};
  const photos = [];
  for (let i = 0; i < (base.photos || []).length; i++) {
    const bp = base.photos[i] || {};
    const dp = doc.photos[i] || {};
    const p = { ...bp, title: dp.title, caption: dp.caption, aspect: dp.aspect || bp.aspect || 1.2, art: dp.art || bp.art || 'city', seed: dp.seed || bp.seed || 1 };
    let src = '';
    if (dp.mediaKey) src = await urlForBlob(dp.mediaKey);
    else if (dp.srcFromBase) src = bp.src || '';
    if (src) p.src = src; else delete p.src;
    photos.push(p);
  }
  out.photos = photos;
  const loadingPhotos = [];
  for (let i = 0; i < (base.loadingPhotos || []).length; i++) {
    const bp = base.loadingPhotos[i] || {};
    const dp = doc.loadingPhotos[i] || {};
    const p = { ...bp, title: dp.title, caption: dp.caption, aspect: dp.aspect || 0.86, art: dp.art || bp.art || 'city', seed: dp.seed || bp.seed || 1 };
    let src = '';
    if (dp.mediaKey) src = await urlForBlob(dp.mediaKey);
    else if (dp.srcFromBase) src = bp.src || '';
    if (src) p.src = src; else delete p.src;
    loadingPhotos.push(p);
  }
  out.loadingPhotos = loadingPhotos.length ? loadingPhotos : photos.slice(0, 3).map((p) => ({ ...p }));
  const bv = base.video || {};
  const dv = doc.video || {};
  const video = { ...bv, title: dv.title, caption: dv.caption, bvid: dv.bvid || '' };
  let vsrc = '';
  if (dv.mediaKey) vsrc = await urlForBlob(dv.mediaKey);
  else if (dv.srcFromBase) vsrc = bv.src || '';
  if (vsrc) video.src = vsrc; else delete video.src;
  let poster = '';
  if (dv.mediaKey) poster = dv.poster || '';
  else if (dv.srcFromBase) poster = bv.poster || '';
  else poster = dv.poster || '';
  if (poster) video.poster = poster; else delete video.poster;
  out.video = video;
  return out;
}

// ── 启动时的入口 ───────────────────────────────────────
export async function initContent() {
  const base = clone(window.LOBBY_CONTENT || {});
  base.photos = Array.isArray(base.photos) ? base.photos : [];
  if (!Array.isArray(base.loadingPhotos) || !base.loadingPhotos.length) {
    base.loadingPhotos = (base.photos || []).slice(0, 3).map((p) => ({ title: p.title || '', caption: p.caption || '', art: p.art || 'city', aspect: 0.86, seed: p.seed || 1, ...(p.src ? { src: p.src } : {}) }));
  }
  base.owner = base.owner || {};
  base.video = base.video || {};
  base.music = base.music || {};
  const pack = await fetchPack();
  if (pack) mergePack(base, pack);
  let doc = null;
  try {
    const raw = localStorage.getItem(DOC_KEY);
    if (raw) doc = normalizeDoc(JSON.parse(raw), base);
  } catch (e) { doc = null; }
  let content = base;
  if (doc) {
    try { content = await hydrateContent(doc, base); }
    catch (e) { console.warn('本机内容读取失败，先用默认内容', e); content = base; doc = null; }
  }
  return { base, doc, content, hasPack: !!pack };
}

export async function saveDoc(doc) {
  try { localStorage.setItem(DOC_KEY, JSON.stringify(doc)); return true; }
  catch (e) { console.warn('内容保存失败', e); return false; }
}
export function readSavedDoc(base) {
  try {
    const raw = localStorage.getItem(DOC_KEY);
    return raw ? normalizeDoc(JSON.parse(raw), base) : null;
  } catch (e) { return null; }
}
export function clearSavedDoc() {
  try { localStorage.removeItem(DOC_KEY); } catch (e) {}
}

// ── 导出发布包 ────────────────────────────────────────
function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error || new Error('读取媒体失败'));
    r.readAsDataURL(blob);
  });
}

export async function buildPack(doc, base) {
  const photos = [];
  for (let i = 0; i < (base.photos || []).length; i++) {
    const bp = base.photos[i] || {};
    const dp = doc.photos[i] || {};
    let src = '';
    if (dp.mediaKey) {
      const b = await getBlob(dp.mediaKey);
      if (b) src = await blobToDataURL(b);
    } else if (dp.srcFromBase) src = bp.src || '';
    const item = { title: dp.title, caption: dp.caption, art: dp.art || bp.art || 'city', aspect: dp.aspect || bp.aspect || 1.2, seed: dp.seed || bp.seed || 1 };
    if (src) item.src = src;
    photos.push(item);
  }
  const loadingPhotos = [];
  for (let i = 0; i < (base.loadingPhotos || []).length; i++) {
    const bp = base.loadingPhotos[i] || {};
    const dp = doc.loadingPhotos[i] || {};
    let src = '';
    if (dp.mediaKey) {
      const b = await getBlob(dp.mediaKey);
      if (b) src = await blobToDataURL(b);
    } else if (dp.srcFromBase) src = bp.src || '';
    const item = { title: dp.title, caption: dp.caption, art: dp.art || bp.art || 'city', aspect: dp.aspect || 0.86, seed: dp.seed || bp.seed || 1 };
    if (src) item.src = src;
    loadingPhotos.push(item);
  }
  const bv = base.video || {};
  const dv = doc.video || {};
  let vsrc = '';
  if (dv.mediaKey) {
    const b = await getBlob(dv.mediaKey);
    if (b) vsrc = await blobToDataURL(b);
  } else if (dv.srcFromBase) vsrc = bv.src || '';
  const video = { title: dv.title, caption: dv.caption, bvid: dv.bvid || '' };
  if (vsrc) video.src = vsrc;
  let poster = '';
  if (dv.mediaKey) poster = dv.poster || '';
  else if (dv.srcFromBase) poster = bv.poster || '';
  else poster = dv.poster || '';
  if (poster) video.poster = poster;
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    siteName: doc.siteName, siteNameEn: doc.siteNameEn, tagline: doc.tagline,
    owner: base.owner || {}, music: base.music || {}, photos, loadingPhotos, video
  };
}
