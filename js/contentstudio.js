// contentstudio.js — 内容工坊：在网页里直接换照片、放本地视频、改文案
import { drawPlaceholder } from './art.js';
import {
  docFromBase, hydrateContent, saveDoc, clearSavedDoc, buildPack,
  putBlob, delBlob, clearBlobs, revokeUrl
} from './contentstore.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad2 = (n) => String(n).padStart(2, '0');
const kb = (n) => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const clockStr = () => new Date().toTimeString().slice(0, 8);

function loadImageEl(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url, w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('图片读取失败')); };
    img.src = url;
  });
}
function dataUrlToBlob(dataUrl) {
  const parts = String(dataUrl).split(',');
  const mime = (parts[0].match(/:(.*?);/) || [])[1] || 'image/webp';
  const bin = atob(parts[1] || '');
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

async function imageToBlob(file, aspect) {
  let loaded;
  try { loaded = await loadImageEl(file); }
  catch (e) { throw new Error('图片读取失败'); }
  const { img, w, h } = loaded;
  URL.revokeObjectURL(loaded.url);
  if (!w || !h) throw new Error('图片是空的');
  const ta = aspect > 0 ? aspect : 1.2;
  // 按画框比例居中裁切（cover），不要让照片被拉扁
  let cw = w, ch = Math.round(w / ta);
  if (ch > h) { ch = h; cw = Math.round(h * ta); }
  const sx = Math.round((w - cw) / 2), sy = Math.round((h - ch) / 2);
  let dw = Math.min(1600, cw), dh = Math.round(dw / ta);
  if (ta < 1) { dh = Math.min(1600, ch); dw = Math.round(dh * ta); }
  const cv = document.createElement('canvas');
  cv.width = dw; cv.height = dh;
  const cx = cv.getContext('2d');
  cx.imageSmoothingQuality = 'high';
  cx.drawImage(img, sx, sy, cw, ch, 0, 0, dw, dh);
  const blob = await new Promise((res) => cv.toBlob(res, 'image/webp', 0.86));
  if (!blob) throw new Error('图片转换失败');
  return blob;
}

function makePoster(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    let done = false;
    let timer = 0;
    const finish = (val) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { v.removeAttribute('src'); v.load(); } catch (e) {}
      URL.revokeObjectURL(url);
      resolve(val);
    };
    const draw = () => {
      if (done) return;
      if (!v.videoWidth) return finish('');
      try {
        const W = 1024, H = 576;
        const cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        const c = cv.getContext('2d');
        const s = Math.max(W / v.videoWidth, H / v.videoHeight);
        const w = v.videoWidth * s, h = v.videoHeight * s;
        c.drawImage(v, (W - w) / 2, (H - h) / 2, w, h);
        finish(cv.toDataURL('image/jpeg', 0.82));
      } catch (e) { finish(''); }
    };
    timer = setTimeout(() => finish(''), 9000);
    v.onerror = () => finish('');
    v.onloadeddata = () => {
      try {
        const t = Math.min(Math.max(0.25, (isFinite(v.duration) ? v.duration : 1) * 0.12), 2.5);
        v.currentTime = t;
      } catch (e) { draw(); }
    };
    v.onseeked = draw;
    v.src = url;
    try { v.load(); } catch (e) { finish(''); }
  });
}

export function createContentStudio(opts) {
  const { base, toast, canOpen, onOpen, onClose, onChange } = opts;
  let doc = opts.doc || docFromBase(base);
  let content = opts.content || base;
  let open = false, seq = 0, saveTimer = 0, openIndex = 0;
  let status = '';
  const el = document.querySelector('#content-studio');
  const thumbCache = new Map();

  function photoThumb(i) {
    const p = (content.photos || [])[i] || {};
    if (p.src) return p.src;
    const key = `${p.art || 'city'}|${p.aspect || 1.2}|${p.seed || i + 1}`;
    if (thumbCache.has(key)) return thumbCache.get(key);
    let u = '';
    try { u = drawPlaceholder(p.art || 'city', p.aspect || 1.2, p.seed || i + 1).toDataURL('image/jpeg', 0.8); } catch (e) { u = ''; }
    thumbCache.set(key, u);
    return u;
  }

  function photoRows() {
    return (doc.photos || []).map((dp, i) => {
      const p = (content.photos || [])[i] || {};
      const tag = dp.mediaKey ? '本地' : (dp.srcFromBase ? '已有' : '占位');
      return `
        <details class="cs-photo${dp.mediaKey ? ' local' : ''}" data-i="${i}"${i === openIndex ? ' open' : ''}>
          <summary>
            <img class="cs-thumb" src="${esc(photoThumb(i))}" alt="">
            <span class="cs-photo-t"><b>${pad2(i + 1)}</b><span class="cs-photo-title">${esc(dp.title || '未命名')}</span></span>
            <span class="cs-photo-tag">${tag}</span>
          </summary>
          <div class="cs-photo-body">
            <label class="cs-field"><span>标题</span><input type="text" data-photo-title="${i}" maxlength="30" value="${esc(dp.title)}" autocomplete="off"></label>
            <label class="cs-field"><span>说明</span><textarea rows="2" data-photo-caption="${i}" maxlength="120">${esc(dp.caption)}</textarea></label>
            <div class="cs-row">
              <label class="btn ghost small cs-upload">换图<input type="file" accept="image/*" data-photo-file="${i}" hidden></label>
              <button type="button" class="btn ghost small" data-photo-reset="${i}">恢复</button>
            </div>
          </div>
        </details>`;
    }).join('');
  }

  function loadingThumb(i) {
    const p = (content.loadingPhotos || [])[i] || {};
    if (p.src) return p.src;
    const key = `L|${p.art || 'city'}|${p.aspect || 0.86}|${p.seed || i + 1}`;
    if (thumbCache.has(key)) return thumbCache.get(key);
    let u = '';
    try { u = drawPlaceholder(p.art || 'city', p.aspect || 0.86, p.seed || i + 1).toDataURL('image/jpeg', 0.8); } catch (e) { u = ''; }
    thumbCache.set(key, u);
    return u;
  }

  function loadingRows() {
    return (doc.loadingPhotos || []).map((dp, i) => {
      const tag = dp.mediaKey ? '本地' : (dp.srcFromBase ? '已有' : '占位');
      return `
        <details class="cs-photo cs-loading${dp.mediaKey ? ' local' : ''}" data-i="${i}"${i === openIndex ? ' open' : ''}>
          <summary>
            <img class="cs-thumb" src="${esc(loadingThumb(i))}" alt="">
            <span class="cs-photo-t"><b>${pad2(i + 1)}</b><span class="cs-photo-title">${esc(dp.title || '未命名')}</span></span>
            <span class="cs-photo-tag">${tag}</span>
          </summary>
          <div class="cs-photo-body">
            <label class="cs-field"><span>标题</span><input type="text" data-loading-title="${i}" maxlength="30" value="${esc(dp.title)}" autocomplete="off"></label>
            <label class="cs-field"><span>小字</span><textarea rows="2" data-loading-caption="${i}" maxlength="120">${esc(dp.caption)}</textarea></label>
            <div class="cs-row">
              <label class="btn ghost small cs-upload">换图<input type="file" accept="image/*" data-loading-file="${i}" hidden></label>
              <button type="button" class="btn ghost small" data-loading-reset="${i}">恢复</button>
            </div>
          </div>
        </details>`;
    }).join('');
  }

  function render() {
    const oldBody = el.querySelector('.cs-body');
    const oldScroll = oldBody ? oldBody.scrollTop : 0;
    const v = doc.video || {};
    const cv = content.video || {};
    const hasLocalVideo = !!v.mediaKey;
    const videoHint = hasLocalVideo ? '本地视频' : (v.srcFromBase ? '发布包视频' : (v.bvid ? 'B 站视频' : '暂无视频'));
    const cover = cv.poster ? `<img src="${esc(cv.poster)}" alt="视频封面">` : '';
    el.innerHTML = `
      <div class="st-head cs-head">
        <div>
          <h2>内容工坊</h2>
        </div>
        <button id="cs-close" class="st-close" type="button" title="关闭（Esc）" aria-label="关闭内容工坊">×</button>
      </div>
      <div class="st-body cs-body">
        <p class="cs-note">改动在本机生效。发布：导出 media-pack.json，放到网站根目录。</p>

        <section class="st-section cs-section">
          <h3>封面</h3>
          <label class="cs-field"><span>中文站名</span><input id="cs-site-name" type="text" maxlength="24" value="${esc(doc.siteName)}" autocomplete="off"></label>
          <label class="cs-field"><span>英文站名</span><input id="cs-site-en" type="text" maxlength="44" value="${esc(doc.siteNameEn)}" autocomplete="off"></label>
          <label class="cs-field"><span>一句话</span><textarea id="cs-tagline" rows="2" maxlength="90">${esc(doc.tagline)}</textarea></label>
        </section>

        <section class="st-section cs-section">
          <h3>照片墙 <em>${pad2((doc.photos || []).length)} 张</em></h3>
          <div class="cs-photos">${photoRows()}</div>
        </section>

        <section class="st-section cs-section">
          <h3>加载照片 <em>3 张</em></h3>
          <div class="cs-photos">${loadingRows()}</div>
        </section>

      </div>
      <div class="st-foot cs-foot">
        <div class="cs-row cs-foot-btns">
          <button type="button" class="btn primary" id="cs-export">导出</button>
          <button type="button" class="btn ghost" id="cs-save">保存</button>
          <button type="button" class="btn ghost" id="cs-reset">重置</button>
        </div>
        <div class="st-status" id="cs-status">${esc(status || '自动保存在本机')}</div>
      </div>`;
    const body = el.querySelector('.cs-body');
    if (body) body.scrollTop = oldScroll;
  }

  function setStatus(msg) {
    status = msg;
    const s = el.querySelector('#cs-status');
    if (s) s.textContent = msg;
  }
  function saved(ok) {
    setStatus(ok ? `已保存 ${clockStr()}` : '存储不足，请导出');
  }
  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => { saved(await saveDoc(doc)); }, 420);
  }
  async function apply() {
    const my = ++seq;
    let next;
    try { next = await hydrateContent(doc, base); }
    catch (e) { console.warn('内容应用失败', e); return; }
    if (my !== seq) return;
    content = next;
    onChange(next, doc);
    scheduleSave();
  }

  async function uploadPhoto(i, file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast('请选图片'); return; }
    if (file.size > 40 * 1048576) { toast('图片超过 40 MB'); return; }
    setStatus('处理中…');
    try {
      const blob = await imageToBlob(file, doc.photos[i].aspect || 1.2);
      const key = `photo-${i}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      await putBlob(key, blob);
      const old = doc.photos[i].mediaKey;
      doc.photos[i].mediaKey = key;
      doc.photos[i].srcFromBase = false;
      if (old) { try { await delBlob(old); } catch (e) {} revokeUrl(old); }
      openIndex = i;
      await apply();
      render();
      toast(`第 ${pad2(i + 1)} 张已换好`);
    } catch (e) {
      console.error(e);
      setStatus('处理失败');
      toast('处理失败，换一张试试');
    }
  }

  async function uploadVideo(file) {
    if (!file) return;
    if (!file.type.startsWith('video/')) { toast('请选视频'); return; }
    if (file.size > 180 * 1048576) { toast('视频超过 180 MB'); return; }
    setStatus('处理中…');
    try {
      const blob = file.type ? file : new Blob([file], { type: 'video/mp4' });
      const key = `video-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      await putBlob(key, blob);
      const old = doc.video.mediaKey;
      doc.video.mediaKey = key;
      doc.video.srcFromBase = false;
      doc.video.bvid = '';
      doc.video.poster = await makePoster(blob);
      if (old) { try { await delBlob(old); } catch (e) {} revokeUrl(old); }
      await apply();
      render();
      toast('视频已就位');
    } catch (e) {
      console.error(e);
      setStatus('存储不足');
      toast('上传失败，换个小一点的视频');
    }
  }

  async function resetPhoto(i) {
    const dp = docFromBase(base).photos[i];
    const old = doc.photos[i].mediaKey;
    doc.photos[i] = dp;
    if (old) { try { await delBlob(old); } catch (e) {} revokeUrl(old); }
    openIndex = i;
    await apply();
    render();
    toast(`第 ${pad2(i + 1)} 张已恢复`);
  }

  async function uploadLoadingPhoto(i, file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast('请选图片'); return; }
    if (file.size > 40 * 1048576) { toast('图片超过 40 MB'); return; }
    setStatus('处理中…');
    try {
      const blob = await imageToBlob(file, 0.86);
      const key = `loading-${i}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      await putBlob(key, blob);
      const old = doc.loadingPhotos[i].mediaKey;
      doc.loadingPhotos[i].mediaKey = key;
      doc.loadingPhotos[i].srcFromBase = false;
      if (old) { try { await delBlob(old); } catch (e) {} revokeUrl(old); }
      openIndex = i;
      await apply();
      render();
      toast(`第 ${i + 1} 张已换好`);
    } catch (e) {
      console.error(e);
      setStatus('处理失败');
      toast('处理失败，换一张试试');
    }
  }

  async function resetLoadingPhoto(i) {
    const dp = docFromBase(base).loadingPhotos[i];
    const old = doc.loadingPhotos[i].mediaKey;
    doc.loadingPhotos[i] = dp;
    if (old) { try { await delBlob(old); } catch (e) {} revokeUrl(old); }
    openIndex = i;
    await apply();
    render();
    toast(`第 ${i + 1} 张已恢复`);
  }

  async function resetVideo() {
    const old = doc.video.mediaKey;
    doc.video = docFromBase(base).video;
    if (old) { try { await delBlob(old); } catch (e) {} revokeUrl(old); }
    await apply();
    render();
    toast('已恢复');
  }

  async function clearLocalVideo() {
    const old = doc.video.mediaKey;
    if (!old) return;
    doc.video.mediaKey = '';
    doc.video.poster = '';
    doc.video.srcFromBase = !!(base.video && base.video.src);
    doc.video.bvid = (base.video && base.video.bvid) || '';
    try { await delBlob(old); } catch (e) {}
    revokeUrl(old);
    await apply();
    render();
    toast('已移除视频');
  }

  async function resetAll() {
    if (!window.confirm('重置为默认内容？')) return;
    clearTimeout(saveTimer);
    clearSavedDoc();
    await clearBlobs();
    doc = docFromBase(base);
    seq++;
    status = '';
    content = await hydrateContent(doc, base);
    onChange(content, doc);
    render();
    toast('已重置');
  }

  async function exportPack() {
    setStatus('打包中…');
    try {
      const pack = await buildPack(doc, base);
      pack.owner = base.owner || {};
      const json = JSON.stringify(pack);
      const blob = new Blob([json], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'media-pack.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      const mb = blob.size / 1048576;
      setStatus(`已导出 media-pack.json（${mb.toFixed(2)} MB）`);
      toast('已导出，上传到网站根目录');
    } catch (e) {
      console.error(e);
      setStatus('导出失败');
      toast('导出失败');
    }
  }

  // ── 事件（委托一次，内层 html 重绘也不丢） ───────────
  el.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;
    if (t.closest('#cs-close')) { close(); return; }
    const rp = t.closest('[data-photo-reset]');
    if (rp) { resetPhoto(Number(rp.getAttribute('data-photo-reset'))); return; }
    const rl = t.closest('[data-loading-reset]');
    if (rl) { resetLoadingPhoto(Number(rl.getAttribute('data-loading-reset'))); return; }
    if (t.closest('#cs-video-reset')) { resetVideo(); return; }
    if (t.closest('#cs-video-clear')) { clearLocalVideo(); return; }
    if (t.closest('#cs-reset')) { resetAll(); return; }
    if (t.closest('#cs-export')) { exportPack(); return; }
    if (t.closest('#cs-save')) {
      clearTimeout(saveTimer);
      (async () => { await apply(); const ok = await saveDoc(doc); saved(ok); toast(ok ? '已保存' : '保存失败：存储空间不足'); })();
      return;
    }
    if (t.tagName === 'SUMMARY') {
      const d = t.closest('details');
      if (d) openIndex = Number(d.getAttribute('data-i'));
    }
  });

  el.addEventListener('input', (e) => {
    const t = e.target;
    if (!(t instanceof HTMLElement)) return;
    if (t.id === 'cs-site-name') { doc.siteName = t.value.slice(0, 24); apply(); return; }
    if (t.id === 'cs-site-en') { doc.siteNameEn = t.value.slice(0, 44); apply(); return; }
    if (t.id === 'cs-tagline') { doc.tagline = t.value.slice(0, 180); apply(); return; }
    if (t.id === 'cs-video-title') { doc.video.title = t.value.slice(0, 60); apply(); return; }
    if (t.id === 'cs-video-caption') { doc.video.caption = t.value.slice(0, 180); apply(); return; }
    if (t.id === 'cs-video-bvid') { doc.video.bvid = t.value.replace(/\s+/g, '').slice(0, 40); apply(); return; }
    const ti = t.getAttribute('data-photo-title');
    if (ti !== null) {
      doc.photos[Number(ti)].title = t.value.slice(0, 30);
      const sum = t.closest('details') && t.closest('details').querySelector('.cs-photo-title');
      if (sum) sum.textContent = t.value.trim() || '未命名';
      apply();
      return;
    }
    const ci = t.getAttribute('data-photo-caption');
    if (ci !== null) { doc.photos[Number(ci)].caption = t.value.slice(0, 180); apply(); }
    const lti = t.getAttribute('data-loading-title');
    if (lti !== null) {
      doc.loadingPhotos[Number(lti)].title = t.value.slice(0, 30);
      const sum = t.closest('details') && t.closest('details').querySelector('.cs-photo-title');
      if (sum) sum.textContent = t.value.trim() || '未命名';
      apply();
      return;
    }
    const lci = t.getAttribute('data-loading-caption');
    if (lci !== null) { doc.loadingPhotos[Number(lci)].caption = t.value.slice(0, 120); apply(); }
  });

  el.addEventListener('change', (e) => {
    const t = e.target;
    if (!(t instanceof HTMLInputElement) || t.type !== 'file') return;
    const f = t.files && t.files[0];
    if (!f) return;
    const pi = t.getAttribute('data-photo-file');
    if (pi !== null) { uploadPhoto(Number(pi), f); return; }
    const lpi = t.getAttribute('data-loading-file');
    if (lpi !== null) { uploadLoadingPhoto(Number(lpi), f); return; }
    if (t.hasAttribute('data-video-file')) uploadVideo(f);
  });

  el.addEventListener('keydown', (e) => {
    // 输入框里按回车不要触发表单；Esc 由 main.js 统一关工坊
    if (e.code === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault();
  });

  function openStudio() {
    if (open || !canOpen()) return;
    open = true;
    render();
    el.classList.remove('hidden');
    onOpen();
    // 每次打开重新取一次本机保存的文档（避免内存里跟 localStorage 不一致）
    // 但若用户正在编辑（比如从场景工坊切过来），保持当前 doc 更安全。
    requestAnimationFrame(() => el.classList.add('show'));
  }
  function close() {
    if (!open) return;
    open = false;
    clearTimeout(saveTimer);
    el.classList.remove('show');
    el.classList.add('hidden');
    saveDoc(doc).then(saved);
    onClose();
  }
  function toggle() { if (open) close(); else openStudio(); }

  return { open: openStudio, close, toggle, get isOpen() { return open; }, get doc() { return doc; } };
}
