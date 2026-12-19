// main.js — 夜行大厅：渲染循环、第一人称控制、界面
import * as THREE from 'three';
import { createWorld } from './world.js';
import { AmbientEngine } from './music.js';
import { drawPlaceholder } from './art.js';
import { LobbyPostFX } from './postfx.js';
import { createStudio, loadStoredScene } from './studio.js';
import { initContent } from './contentstore.js';
import { createContentStudio } from './contentstudio.js';

let content = window.LOBBY_CONTENT || {};
let baseContent = null;
let contentDoc = null;
const $ = (sel) => document.querySelector(sel);

const canvas = $('#scene');
const intro = $('#intro');
const pauseEl = $('#pause');
const modalEl = $('#modal');
const modalBody = $('#modal-body');
const promptEl = $('#prompt');
const promptText = $('#prompt-text');
const promptKey = $('#prompt .key');
const toastEl = $('#toast');
const touchEl = $('#touch');
const joyEl = $('#joy');
const joyKnob = $('#joy-knob');
const musicChip = $('#music-chip');

const isTouch = window.matchMedia('(pointer: coarse)').matches;
const EYE = 1.66;

// ── 状态 ─────────────────────────────────────────────
let world = null;
let renderer = null, camera = null;
let postfx = null, studio = null, cstudio = null, studioMode = null, studioOpen = false, nextWorkshop = null;
let started = false, locked = false, lockedOnce = false, paused = false;
let modalOpen = false, photoIndex = -1;
// place: 'lobby' 大厅 | 'museum' 白厅
let place = 'lobby';
let museum = null, museumBusy = false, lobbySaved = null;
// 初始机位：站在大厅中央，正对南墙那扇泛出白光的门
const pos = new THREE.Vector3(0.2, EYE, -0.95);
let yaw = Math.PI + 0.06, pitch = 0.02;
let velX = 0, velZ = 0, bobT = 0;
let current = null;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const keys = new Set();
const music = new AmbientEngine();
let clock = null;
let toastTimer = 0;
let idleT = 0;
let errShown = false;

// ── 启动 ─────────────────────────────────────────────
async function boot() {
  // 开场加载画面：先铺上三张相纸（默认或上次改好的），再慢慢点亮大厅
  applyVeilPhotos();
  setBootProgress(8, '正在点亮大厅…');
  try {
    const loaded = await initContent();
    baseContent = loaded.base;
    content = loaded.content;
    contentDoc = loaded.doc;
  } catch (e) {
    console.warn('内容载入失败，先用默认内容', e);
    baseContent = JSON.parse(JSON.stringify(window.LOBBY_CONTENT || {}));
    content = baseContent;
  }
  applyVeilPhotos();
  setBootProgress(22, '正在搭建大厅…');

  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    showFatal('这个浏览器没有打开 WebGL。请换用电脑上的 Chrome、Edge 或 Safari 最新版。');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.75;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  setBootProgress(36, '正在布置灯光与陈设…');

  // 白厅资源在后台提前下载（与大厅搭建并行），进入时再用 warmMuseum() 等同一份结果
  const modelWarm = fetchModelBytes('./assets/models/person.spz', onMuseumProgress)
    .catch((e) => { console.warn('3DGS 模型预下载失败，进入时再重试', e); return null; });
  warmMuseum(modelWarm).catch((e) => console.warn('白厅预热失败', e));

  try {
    postfx = new LobbyPostFX(renderer);
    postfx.setSize(window.innerWidth, window.innerHeight, renderer.getPixelRatio());
  } catch (e) {
    console.warn('postfx 初始化失败，用直出渲染', e);
    postfx = null;
  }

  camera = new THREE.PerspectiveCamera(66, window.innerWidth / window.innerHeight, 0.05, 60);
  camera.rotation.order = 'YXZ';
  camera.position.copy(pos);

  try {
    world = createWorld(content, {
      scene: loadStoredScene(),
      onLook: (look) => { if (postfx) postfx.setLook(look); }
    });
  } catch (e) {
    console.error(e);
    showFatal('大厅搭建失败：' + (e && e.message ? e.message : e));
    return;
  }
  setBootProgress(62, '正在清扫房间…');

  // 让画布可被键盘/触摸操作
  canvas.setAttribute('tabindex', '0');

  clock = new THREE.Clock();
  renderer.setAnimationLoop(frame);
  bindUI();
  bindControls();

  try {
    studio = createStudio({
      world, toast,
      canOpen: () => started,
      onOpen: () => onWorkshopOpen('scene'),
      onClose: () => onWorkshopClose()
    });
  } catch (e) {
    console.error('场景工坊初始化失败', e);
  }

  try {
    cstudio = createContentStudio({
      base: baseContent || content,
      doc: contentDoc || undefined,
      content,
      toast,
      canOpen: () => started,
      onOpen: () => onWorkshopOpen('content'),
      onClose: () => onWorkshopClose(),
      onChange: (next, doc) => {
        content = next;
        contentDoc = doc;
        applyContentTexts();
        if (world && world.refreshContent) world.refreshContent(content);
      }
    });
  } catch (e) {
    console.error('内容工坊初始化失败', e);
  }

  // 封面文字
  applyContentTexts();
  setBootProgress(86, '正在挂上门牌…');
  const enterBtn = $('#enter-btn');
  enterBtn.disabled = false;
  enterBtn.textContent = '推 门 进 入';
  enterBtn.addEventListener('click', enter);

  if (isTouch) { promptKey.textContent = '点'; document.body.classList.add('touch'); }

  onResize();
  if (new URLSearchParams(location.search).has('debug')) exposeDebug();
  applyVeilPhotos();
  setBootProgress(100, '欢迎来到' + (content.siteName || '夜行大厅'));
  await wait(420);
  document.body.classList.remove('booting');
}

function showFatal(msg) {
  if (errShown) return;
  errShown = true;
  document.body.classList.remove('booting');
  const box = $('#intro-error');
  if (box) { box.textContent = msg; box.hidden = false; }
  const btn = $('#enter-btn'); if (btn) { btn.disabled = true; btn.textContent = '无法进入'; }
}

// ── 两个工坊抽屉的开关与切换 ───────────────────────────
function onWorkshopOpen(mode) {
  if (place !== 'lobby') return;
  studioOpen = true;
  studioMode = mode;
  keys.clear(); velX = 0; velZ = 0;
  document.body.classList.add('studio-open');
  pauseEl.classList.add('hidden');
  paused = false;
  if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
  current = null;
  world.setFocus(null);
  updatePrompt();
}

function onWorkshopClose() {
  if (nextWorkshop) {
    const target = nextWorkshop;
    nextWorkshop = null;
    target.open();
    return;
  }
  studioOpen = false;
  studioMode = null;
  document.body.classList.remove('studio-open');
  if (started) {
    canvas.focus && canvas.focus();
    tryLock();
  }
}

function closeActiveWorkshop() {
  if (studioMode === 'scene' && studio) studio.close();
  else if (studioMode === 'content' && cstudio) cstudio.close();
}

function toggleWorkshop(mode) {
  if (place !== 'lobby') return;
  const target = mode === 'scene' ? studio : cstudio;
  if (!target) return;
  if (studioOpen) {
    if (studioMode === mode) { closeActiveWorkshop(); return; }
    nextWorkshop = target;
    closeActiveWorkshop();
    return;
  }
  target.open();
}

// ── 白厅（纯白美术馆）的进入与离开 ─────────────────────
const veilEl = $('#veil');
const veilText = $('#veil-text');
const veilBar = $('#veil-bar');
const veilProgress = $('#veil-progress');
const veilKicker = $('#veil-kicker');
function setVeil(text) { if (veilText) veilText.textContent = text || ''; }
function setBootProgress(pct, text) {
  if (veilBar) veilBar.style.width = Math.max(0, Math.min(100, pct)) + '%';
  if (veilProgress) veilProgress.classList.remove('indeterminate');
  if (text) setVeil(text);
}
// 加载画面上的三张相纸：来自「内容工坊 → 加载画面照片」，没设置就用照片墙前三张
function applyVeilPhotos() {
  const box = $('#veil-photos');
  if (!box) return;
  const list = (content.loadingPhotos && content.loadingPhotos.length) ? content.loadingPhotos : (content.photos || []);
  box.innerHTML = list.slice(0, 3).map((p, i) => {
    const src = photoSrc(p, i);
    return `<figure class="veil-photo vp-${i + 1}"><div class="vp-img"><img src="${esc(src)}" alt="${esc(p.title || '照片')}"></div><figcaption><b>${esc(p.title || '')}</b><span>${esc(p.caption || '')}</span></figcaption></figure>`;
  }).join('');
}

function onMuseumProgress(ev) {
  if (!ev || typeof ev.loaded !== 'number' || !ev.total) { setVeil('白光正在凝聚…'); return; }
  const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100));
  setVeil('白光正在凝聚… ' + pct + '%');
}

// 提前流式下载 3DGS 模型并报告字节进度；下载结果直接交给 SplatMesh（不必等 Spark 模块就位）
async function fetchModelBytes(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('模型下载失败：' + res.status);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const chunks = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    try { if (onProgress) onProgress({ loaded, total }); } catch (e) {}
  }
  const bytes = new Uint8Array(loaded);
  let off = 0;
  for (const c of chunks) { bytes.set(c, off); off += c.length; }
  return bytes;
}

// 白厅预热：在后台把 museum.js、Spark 渲染器和 3DGS 模型准备好，
// 第一次穿过白光之门时不用再等下载。只创建一次，进入时复用。
let museumWarm = null;
function warmMuseum(modelBytes) {
  if (museum) return Promise.resolve(museum);
  if (!museumWarm) {
    museumWarm = (async () => {
      const mod = await import('./museum.js');
      const m = await mod.createMuseum({ renderer, onProgress: onMuseumProgress, modelBytes });
      museum = m;
      return m;
    })();
    museumWarm.catch(() => { museumWarm = null; });
  }
  return museumWarm;
}

async function enterMuseum() {
  if (!world || !started || museumBusy || place !== 'lobby') return;
  museumBusy = true;
  keys.clear(); velX = 0; velZ = 0;
  setVeil('白光正在凝聚… 0%');
  if (veilKicker) veilKicker.textContent = 'THE WHITE HALL';
  document.body.classList.add('whiteout');
  await wait(560);
  try {
    await warmMuseum();
  } catch (e) {
    console.error('白厅打开失败', e);
    document.body.classList.remove('whiteout');
    if (veilKicker) veilKicker.textContent = 'THE NIGHT LOBBY';
    museumBusy = false;
    setVeil('');
    toast('白光没有接通：' + (e && e.message ? e.message : e));
    return;
  }
  lobbySaved = { x: pos.x, z: pos.z, yaw, pitch };
  place = 'museum';
  // 手机竖屏 FOV 更大、画面更矮：入场略低头，让地面展签抬离底部摇杆与按钮
  pos.set(0, EYE, 6.3); yaw = 0; pitch = isTouch ? -0.13 : 0.02;
  velX = 0; velZ = 0; bobT = 0;
  keys.clear(); current = null;
  world.setFocus(null); updatePrompt();
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.toneMappingExposure = 1.0;
  document.body.classList.add('in-museum');
  onResize();
  if (document.pointerLockElement !== canvas) tryLock();
  await wait(140);
  document.body.classList.remove('whiteout');
  museumBusy = false;
  if (veilKicker) veilKicker.textContent = 'THE NIGHT LOBBY';
}

async function exitMuseum() {
  if (place !== 'museum' || museumBusy) return;
  museumBusy = true;
  keys.clear(); velX = 0; velZ = 0;
  setVeil('');
  document.body.classList.add('whiteout');
  await wait(560);
  place = 'lobby';
  if (veilKicker) veilKicker.textContent = 'THE NIGHT LOBBY';
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.75;
  document.body.classList.remove('in-museum');
  if (lobbySaved) { pos.set(lobbySaved.x, EYE, lobbySaved.z); yaw = lobbySaved.yaw; pitch = lobbySaved.pitch; }
  else { pos.set(0.2, EYE, 4.25); yaw = Math.PI; pitch = 0; }
  velX = 0; velZ = 0; bobT = 0;
  paused = false; pauseEl.classList.add('hidden');
  keys.clear(); current = null;
  onResize();
  updatePrompt();
  if (started) { canvas.focus && canvas.focus(); tryLock(); }
  await wait(120);
  document.body.classList.remove('whiteout');
  museumBusy = false;
}

function applyContentTexts() {
  const title = content.siteName || '夜行大厅';
  const en = content.siteNameEn || 'THE NIGHT LOBBY';
  $('#intro-title').textContent = title;
  $('#intro-sub').textContent = en;
  $('#intro-tagline').textContent = content.tagline || '';
  const brandCn = $('#brand .cn'); if (brandCn) brandCn.textContent = title;
  const brandEn = $('#brand .en'); if (brandEn) brandEn.textContent = en;
  document.title = title + ' · ' + en;
  const desc = document.querySelector('meta[name="description"]');
  if (desc) desc.setAttribute('content', content.tagline || (title + ' — ' + en));
  applyVeilPhotos();
}

function exposeDebug() {
  const v = new THREE.Vector3();
  window.__lobby = {
    state: () => ({ x: pos.x, z: pos.z, yaw, pitch, started, locked, paused, modalOpen, studioOpen, studioMode, cstudioOpen: !!(cstudio && cstudio.isOpen), postfx: !!postfx, current: current ? current.id : null, lightsOn: world.lightsOn, music: music.playing, place, museum: !!museum, museumBusy }),
    openStudio() { if (studio) studio.open(); },
    closeStudio() { if (studio) studio.close(); },
    openContentStudio() { if (cstudio) cstudio.open(); },
    closeWorkshop() { closeActiveWorkshop(); },
    getContent: () => JSON.parse(JSON.stringify(content)),
    getDoc: () => JSON.parse(JSON.stringify((cstudio && cstudio.doc) ? cstudio.doc : {})),
    teleport(x, z, yw, pt) {
      pos.x = x; pos.z = z; if (yw !== undefined) yaw = yw; if (pt !== undefined) pitch = pt;
    },
    lookAt(id) {
      const e = world.interactables.find((it) => it.id === id);
      if (!e) return false;
      e.group.updateWorldMatrix(true, true);
      const box = new THREE.Box3().setFromObject(e.group);
      box.getCenter(v);
      const dx = v.x - pos.x, dy = v.y - EYE, dz = v.z - pos.z;
      yaw = Math.atan2(-dx, -dz);
      pitch = Math.max(-1.1, Math.min(1.1, Math.atan2(dy, Math.hypot(dx, dz))));
      return true;
    },
    refreshPick,
    interact() { refreshPick(); if (current) handleInteraction(current); return current ? current.id : null; },
    interactWith(id) { const e = world.interactables.find((it) => it.id === id); if (e) handleInteraction(e); return !!e; },
    closeModal,
    pause() { showPause(); },
    resume() { resume(); },
    enterMuseum,
    exitMuseum,
    closeMuseum: exitMuseum
  };
}

// ── 进入 / 暂停 ───────────────────────────────────────
function enter() {
  if (!world) return;
  started = true;
  paused = false;
  intro.classList.add('hidden');
  document.body.classList.add('playing');
  tryLock();
}

function tryLock() {
  if (isTouch) return;
  if (!canvas.requestPointerLock) return;
  try {
    const p = canvas.requestPointerLock();
    if (p && typeof p.catch === 'function') p.catch(() => { /* 回退到拖拽环视 */ });
  } catch (e) { /* 回退到拖拽环视 */ }
}

function showPause() {
  if (paused) return;
  paused = true;
  pauseEl.classList.remove('hidden');
  updatePrompt();
  if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
}

function resume() {
  paused = false;
  pauseEl.classList.add('hidden');
  tryLock();
  canvas.focus && canvas.focus();
}

document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  document.body.classList.toggle('locked', locked);
  if (locked) {
    lockedOnce = true;
    paused = false;
    pauseEl.classList.add('hidden');
  } else if (started && lockedOnce && !modalOpen && !studioOpen) {
    showPause();
  }
  updatePrompt();
});
document.addEventListener('pointerlockerror', () => {
  // 环境不支持指针锁定：保持拖拽环视模式，不弹暂停
  locked = false;
  document.body.classList.remove('locked');
});

// ── 界面事件 ─────────────────────────────────────────
function bindUI() {
  $('#pause-resume').addEventListener('click', resume);
  $('#modal-close').addEventListener('click', closeModal);
  modalEl.addEventListener('pointerdown', (e) => { if (e.target === modalEl) closeModal(); });
  $('#btn-music').addEventListener('click', (e) => { e.stopPropagation(); toggleMusic(); });
  $('#btn-help').addEventListener('click', (e) => { e.stopPropagation(); openHelp(); });
  $('#btn-studio').addEventListener('click', (e) => { e.stopPropagation(); toggleWorkshop('scene'); });
  const btnContent = $('#btn-content');
  if (btnContent) btnContent.addEventListener('click', (e) => { e.stopPropagation(); toggleWorkshop('content'); });
  const btnExitMuseum = $('#btn-exit-museum');
  if (btnExitMuseum) btnExitMuseum.addEventListener('click', (e) => { e.stopPropagation(); exitMuseum(); });
  const btnPauseMuseumExit = $('#pause-museum-exit');
  if (btnPauseMuseumExit) btnPauseMuseumExit.addEventListener('click', (e) => { e.stopPropagation(); exitMuseum(); });
  $('#btn-exit-modal') && $('#btn-exit-modal').addEventListener('click', closeModal);
  $('#music-chip').addEventListener('click', toggleMusic);
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', () => { if (clock) clock.getDelta(); });

  // 键盘（在 modal 里只保留 Esc 和左右；输入框获得焦点时不抢键）
  window.addEventListener('keydown', (e) => {
    const t = e.target;
    const tag = t && t.tagName ? t.tagName : '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable);
    if (e.code === 'Escape') {
      if (modalOpen) { closeModal(); e.preventDefault(); return; }
      if (studioOpen) { closeActiveWorkshop(); e.preventDefault(); return; }
      return;
    }
    if (typing) return;
    if (modalOpen) {
      if (photoIndex >= 0) {
        if (e.code === 'ArrowLeft') { showPhoto(photoIndex - 1); e.preventDefault(); }
        if (e.code === 'ArrowRight') { showPhoto(photoIndex + 1); e.preventDefault(); }
      }
      return;
    }
    if (!started) return;
    if (place === 'museum') {
      if (e.code === 'KeyE') { if (!paused) { exitMuseum(); e.preventDefault(); } return; }
      if (paused) return;
      keys.add(e.code);
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      return;
    }
    if (e.code === 'KeyG') {
      toggleWorkshop('scene');
      e.preventDefault();
      return;
    }
    if (e.code === 'KeyC') {
      toggleWorkshop('content');
      e.preventDefault();
      return;
    }
    if (paused) return;
    keys.add(e.code);
    if (e.code === 'KeyE') {
      refreshPick();
      if (current) handleInteraction(current);
      e.preventDefault();
    }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
}

function onResize() {
  if (!renderer) return;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (postfx) postfx.setSize(window.innerWidth, window.innerHeight, renderer.getPixelRatio());
  camera.aspect = window.innerWidth / window.innerHeight;
  // 竖屏时放宽视角，避免手机上看不到两侧的场景
  camera.fov = place === 'museum'
    ? (camera.aspect < 0.75 ? 80 : (camera.aspect < 1.1 ? 68 : 58))
    : (camera.aspect < 0.75 ? 82 : (camera.aspect < 1.1 ? 72 : 66));
  camera.updateProjectionMatrix();
}

// ── 鼠标 / 触摸控制 ───────────────────────────────────
const SENS = 0.0022;
let dragging = false, dragMoved = 0, lastX = 0, lastY = 0;
const dragRotate = window.matchMedia('(pointer: coarse)').matches ? 0.0045 : 0.0038;

function bindControls() {
  // 指针锁定下的视角
  document.addEventListener('mousemove', (e) => {
    if (locked) {
      yaw -= e.movementX * SENS;
      pitch -= e.movementY * SENS;
      pitch = Math.max(-1.05, Math.min(1.05, pitch));
    } else if (dragging) {
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      dragMoved += Math.abs(dx) + Math.abs(dy);
      yaw -= dx * dragRotate;
      pitch -= dy * dragRotate;
      pitch = Math.max(-1.05, Math.min(1.05, pitch));
    }
  });
  canvas.addEventListener('mousedown', (e) => {
    if (!started || paused || modalOpen || studioOpen || locked || e.button !== 0) return;
    dragging = true; dragMoved = 0; lastX = e.clientX; lastY = e.clientY;
  });
  window.addEventListener('mouseup', (e) => {
    if (!dragging) return;
    dragging = false;
    if (e.button === 0 && dragMoved < 6 && started && !paused && !modalOpen && !studioOpen) {
      refreshPick();
      if (current) handleInteraction(current);
    }
  });

  // 触摸：左侧摇杆，右侧拖拽视角，轻点互动
  let joyId = null, joyCx = 0, joyCy = 0;
  function setJoy(e) {
    let dx = e.clientX - joyCx, dy = e.clientY - joyCy;
    const max = 44, len = Math.hypot(dx, dy);
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    touchMove.x = dx / max; touchMove.y = dy / max;
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  if (joyEl) {
    joyEl.addEventListener('pointerdown', (e) => {
      if (!isTouch || !started) return;
      if (joyId !== null) return;
      joyId = e.pointerId;
      const r = joyEl.getBoundingClientRect();
      joyCx = r.left + r.width / 2; joyCy = r.top + r.height / 2;
      try { joyEl.setPointerCapture(e.pointerId); } catch (err) {}
      setJoy(e); e.preventDefault();
    });
    joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) { setJoy(e); e.preventDefault(); } });
    const endJoy = (e) => { if (e.pointerId !== joyId) return; joyId = null; touchMove.x = 0; touchMove.y = 0; joyKnob.style.transform = 'translate(0,0)'; };
    joyEl.addEventListener('pointerup', endJoy); joyEl.addEventListener('pointercancel', endJoy);
    joyEl.addEventListener('lostpointercapture', endJoy);
  }

  let lookId = null, lx = 0, ly = 0, lookStart = 0, lookMoved = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || !started || paused || modalOpen || studioOpen) return;
    if (e.clientX < window.innerWidth * 0.42) return; // 左半屏留给摇杆
    if (lookId !== null) return;
    lookId = e.pointerId; lx = e.clientX; ly = e.clientY; lookStart = performance.now(); lookMoved = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookId) return;
    const dx = e.clientX - lx, dy = e.clientY - ly;
    lx = e.clientX; ly = e.clientY; lookMoved += Math.abs(dx) + Math.abs(dy);
    yaw -= dx * 0.0042;
    pitch -= dy * 0.0042;
    pitch = Math.max(-1.05, Math.min(1.05, pitch));
  });
  const endLook = (e) => {
    if (e.pointerId !== lookId) return;
    lookId = null;
    if (place === 'lobby' && e.pointerType === 'touch' && lookMoved < 10 && performance.now() - lookStart < 420 && !paused && !modalOpen) {
      // 轻点：按触点方向拾取
      const ndc = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      const rc = new THREE.Raycaster(); rc.setFromCamera(ndc, camera);
      const hit = world.pick(rc, 6.5);
      if (hit) handleInteraction(hit);
    }
  };
  canvas.addEventListener('pointerup', endLook);
  canvas.addEventListener('pointercancel', endLook);

  const actBtn = $('#btn-interact');
  if (actBtn) actBtn.addEventListener('click', () => { refreshPick(); if (current) handleInteraction(current); });

  // 点击画布空白处也可以让拖拽模式恢复焦点（不用于 pointer lock 环境）
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

// ── 拾取与提示 ───────────────────────────────────────
const rcCenter = new THREE.Raycaster();
const ndcCenter = new THREE.Vector2(0, 0);
let lastPickT = 0;

function refreshPick() {
  if (!world || !started || paused || modalOpen || studioOpen || place !== 'lobby') { if (current) { current = null; world && world.setFocus(null); } updatePrompt(); return null; }
  rcCenter.setFromCamera(ndcCenter, camera);
  const hit = world.pick(rcCenter, 7.4);
  if ((hit ? hit.id : null) !== (current ? current.id : null)) {
    current = hit;
    world.setFocus(hit ? hit.id : null);
    updatePrompt();
  }
  return hit;
}

function updatePrompt() {
  if (!current || !started || paused || modalOpen || studioOpen || !world || place !== 'lobby') { promptEl.classList.remove('show'); return; }
  promptText.textContent = current.prompt || '互动';
  promptEl.classList.add('show');
}

function toast(msg, ms = 2400) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
}

async function toggleMusic() {
  if (music.playing) {
    music.stop();
    world.setMusicPlaying(false);
    toast('唱片机停了');
  } else {
    const ok = await music.start();
    if (ok) {
      world.setMusicPlaying(true);
      toast('♪ 午夜电台 · 开始播放');
    } else {
      toast('声音没能启动，再点一次试试');
    }
  }
  updateMusicUI();
}

function updateMusicUI() {
  const playing = music.playing;
  const btn = $('#btn-music');
  if (btn) { btn.textContent = playing ? '♫ 播放中' : '♫ 电台'; btn.classList.toggle('on', playing); }
  if (musicChip) musicChip.classList.toggle('show', playing);
}

// ── 互动处理 ─────────────────────────────────────────
function handleInteraction(e) {
  if (!e) return;
  if (e.type === 'photo') { showPhoto(e.index, true); return; }
  if (e.type === 'about') { openAbout(); return; }
  if (e.type === 'video') { openVideo(); return; }
  if (e.type === 'music') { toggleMusic(); return; }
  if (e.type === 'museum') { enterMuseum(); return; }
  if (e.type === 'lights') {
    world.setLights(!world.lightsOn);
    toast(world.lightsOn ? '灯亮了' : '只留一盏烛光');
    return;
  }
  if (e.type === 'window') {
    openMessage('窗外的夜', '玻璃上有一层薄薄的凉意。远处的桥灯连成一条线，云飘得很慢。<br><span class="dim">—— 这里以后可以放一句你自己想说的话。</span>');
    return;
  }
  if (e.type === 'door') {
    openMessage('门口', '你推开门，夜风灌了进来。<br>不过现在，还是先在大厅里再待一会儿吧。<br><span class="dim">—— 这扇门还可以做成跳转到你的博客、简历或者别的链接。</span>');
    return;
  }
}

// ── 弹窗基础 ─────────────────────────────────────────
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function safeUrl(u) {
  const s = String(u || '').trim();
  if (/^https?:\/\//i.test(s) || /^mailto:/i.test(s)) return s;
  if (/^\/(?!\/)/.test(s) || /^#/.test(s) || /^\./.test(s)) return s;
  return '#';
}

function openModal(html, cls) {
  modalBody.innerHTML = html;
  modalEl.className = 'show ' + (cls || '');
  modalEl.classList.remove('hidden');
  modalOpen = true;
  if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
  document.body.classList.add('modal-open');
  updatePrompt();
  const focusable = modalEl.querySelector('button, a, iframe, video');
  if (focusable) setTimeout(() => { try { focusable.focus({ preventScroll: true }); } catch (e) {} }, 30);
}

function closeModal() {
  if (!modalOpen) return;
  const vid = modalEl.querySelector('video');
  if (vid) {
    try { vid.pause(); vid.removeAttribute('src'); vid.load(); } catch (e) {}
  }
  modalOpen = false;
  photoIndex = -1;
  modalEl.classList.add('hidden');
  modalEl.className = 'hidden';
  modalBody.innerHTML = '';
  document.body.classList.remove('modal-open');
  if (place === 'museum') { if (started) { canvas.focus && canvas.focus(); tryLock(); } return; }
  if (started) {
    canvas.focus && canvas.focus();
    // 关掉弹窗后直接回到大厅：尝试重新捕获鼠标；失败就留在拖拽环视模式
    if (!isTouch) tryLock();
  }
}

// ── 照片 ─────────────────────────────────────────────
function photoSrc(p, i) {
  if (p.src) return p.src;
  const cv = drawPlaceholder(p.art || 'city', p.aspect || 1.2, p.seed || (i + 3));
  return cv.toDataURL('image/jpeg', 0.9);
}

function showPhoto(i, open) {
  const list = content.photos || [];
  if (!list.length) return;
  const n = list.length;
  i = ((i % n) + n) % n;
  photoIndex = i;
  const p = list[i];
  const src = photoSrc(p, i);
  const html = `
    <div class="photo-view">
      <div class="photo-imgwrap"><img id="photo-img" src="${esc(src)}" alt="${esc(p.title || '照片')}"></div>
      <div class="photo-meta">
        <div class="photo-num">${String(i + 1).padStart(2, '0')} <span>/ ${String(n).padStart(2, '0')}</span></div>
        <h2 class="modal-title">${esc(p.title || '未命名')}</h2>
        <p class="photo-caption">${esc(p.caption || '')}</p>
        <div class="photo-nav">
          <button class="btn ghost" id="photo-prev" type="button">← 上一张</button>
          <button class="btn ghost" id="photo-next" type="button">下一张 →</button>
        </div>
      </div>
    </div>`;
  if (open) openModal(html, 'is-photo');
  else {
    modalBody.innerHTML = html;
    const card = modalEl.querySelector('.modal-card');
    if (card) card.scrollTop = 0;
  }
  const prev = $('#photo-prev'), next = $('#photo-next');
  if (prev) prev.addEventListener('click', () => showPhoto(photoIndex - 1));
  if (next) next.addEventListener('click', () => showPhoto(photoIndex + 1));
}

// ── 关于我 ───────────────────────────────────────────
function openAbout() {
  const o = content.owner || {};
  const initial = (o.name || '我').trim().slice(0, 1);
  const avatar = o.avatar
    ? `<img class="about-avatar" src="${esc(o.avatar)}" alt="">`
    : `<div class="about-avatar placeholder">${esc(initial)}</div>`;
  const tags = (o.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('');
  const bio = (o.bio || []).map((s) => `<p>${esc(s)}</p>`).join('');
  const links = (o.links || []).filter((l) => l && l.label).map((l) =>
    `<a class="btn ghost" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`).join('');
  const note = o.placeholder ? `<p class="about-note">大厅还在预展，这里的内容会慢慢补全——先四处逛逛吧。</p>` : '';
  openModal(`
    <div class="about-view">
      ${avatar}
      <h2 class="modal-title">${esc(o.name || '你的名字')}</h2>
      <p class="about-role">${esc(o.role || '')}</p>
      <div class="tag-row">${tags}</div>
      <div class="about-bio">${bio}</div>
      <div class="about-links">${links}</div>
      ${note}
    </div>`, 'is-about');
}

// ── 视频 ─────────────────────────────────────────────
function openVideo() {
  const v = content.video || {};
  if (v.src) {
    const poster = v.poster ? ` poster="${esc(v.poster)}"` : '';
    openModal(`
      <div class="video-view local">
        <div class="video-frame"><video controls autoplay playsinline preload="metadata" src="${esc(v.src)}"${poster}></video></div>
        <h2 class="modal-title">${esc(v.title || '午夜放映')}</h2>
        <p class="dim">${esc(v.caption || '')}</p>
        <p><button class="btn ghost" id="video-close-btn" type="button">回到大厅</button></p>
      </div>`, 'is-video');
    const cb = $('#video-close-btn');
    if (cb) cb.addEventListener('click', closeModal);
    return;
  }
  const raw = String(v.bvid || '');
  const m = raw.match(/BV[0-9A-Za-z]{10}/);
  if (m) {
    const bv = m[0];
    openModal(`
      <div class="video-view">
        <div class="video-frame"><iframe src="https://player.bilibili.com/player.html?bvid=${esc(bv)}&autoplay=0&danmaku=0&high_quality=1&as_wide=1" allowfullscreen frameborder="0" scrolling="no" title="${esc(v.title || '视频')}"></iframe></div>
        <h2 class="modal-title">${esc(v.title || '午夜放映')}</h2>
        <p class="dim">${esc(v.caption || '')}</p>
        <p><a class="btn ghost" href="https://www.bilibili.com/video/${esc(bv)}" target="_blank" rel="noopener noreferrer">在 B 站打开 ↗</a></p>
      </div>`, 'is-video');
    return;
  }
  openModal(`
    <div class="video-view placeholder">
      <div class="video-frame fake">
        <div class="fake-play">▶</div>
        <div class="fake-title">${esc(v.title || '午夜放映')}</div>
        <div class="fake-sub">COMING SOON</div>
      </div>
      <h2 class="modal-title">${esc(v.title || '午夜放映')}</h2>
      <p>这里以后会播放我的视频。</p>
      <p class="dim">屏幕还没接上信号——先去别处逛逛，第一支视频很快会来。</p>
    </div>`, 'is-video');
}

// ── 文字弹窗 ─────────────────────────────────────────
function openMessage(title, html) {
  openModal(`<div class="msg-view"><h2 class="modal-title">${esc(title)}</h2><p class="msg-body">${html}</p></div>`, 'is-msg');
}

function openHelp() {
  if (!started) return;
  openModal(`
    <div class="help-view">
      <h2 class="modal-title">怎么逛这座大厅</h2>
      <ul class="help-list">
        <li><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 或方向键 —— 走动（按住 <kbd>Shift</kbd> 走快一点）</li>
        <li>移动鼠标 —— 环顾四周（如果浏览器不让锁定鼠标，按住左键拖动也能看）</li>
        <li><kbd>E</kbd> 或 左键 —— 和眼前的东西互动</li>
        <li><kbd>G</kbd> —— 打开「场景工坊」：换配色、调光与滤镜、挪唱片机、放摆件</li>
        <li><kbd>C</kbd> —— 打开「内容工坊」：上传本地照片，改照片和封面文案</li>
        <li><kbd>Esc</kbd> —— 暂停，松开鼠标</li>
      </ul>
      <p class="dim">大厅里可以：点墙上的任何一张照片看大图；拨动唱片机听「午夜电台」；按门边的灯开关；看看窗外的夜。南墙那扇长方形的纯白门通往「白厅」——走到门前按 <kbd>E</kbd> 就能踏进去。白厅里也能用 <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / 方向键或手机摇杆自由走动，按 <kbd>E</kbd> 返回大厅。</p>
      <p class="dim">场景工坊和内容工坊里的改动会自动保存在这台设备的浏览器里。想让改动出现在别人的电脑上，要在工坊底部导出 JSON / media-pack.json，交给站长重新打包发布。</p>
      <p class="dim">触屏：左下摇杆走路，右半屏拖动看四周，轻点物品互动。</p>
    </div>`, 'is-help');
}

// ── 帧循环 ───────────────────────────────────────────
function frame() {
  if (!world) return;
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  idleT += dt;
  const active = place === 'museum' && museum ? museum : world;

  // 输入：键盘 + 触屏摇杆
  let fwd = 0, str = 0;
  if (started && !paused && !modalOpen && !studioOpen) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) fwd += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) fwd -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) str += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) str -= 1;
    if (isTouch && joyEl) {
      // 摇杆状态从 DOM 的自定义属性里读太绕；用全局 touchMove
      fwd += touchMove.y ? -touchMove.y : 0;
      str += touchMove.x || 0;
    }
    const len = Math.hypot(fwd, str);
    if (len > 1) { fwd /= len; str /= len; }
  }
  const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight')) ? 4.0 : 2.7;
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  const targetVX = (str * cy - fwd * sy) * speed;
  const targetVZ = (-str * sy - fwd * cy) * speed;
  const k = 1 - Math.exp(-dt * 11);
  velX += (targetVX - velX) * k;
  velZ += (targetVZ - velZ) * k;
  if (Math.abs(velX) < 0.002) velX = 0;
  if (Math.abs(velZ) < 0.002) velZ = 0;
  if (velX !== 0 || velZ !== 0) {
    const nx = pos.x + velX * dt, nz = pos.z + velZ * dt;
    if (!active.collides(nx, nz)) { pos.x = nx; pos.z = nz; }
    else if (!active.collides(nx, pos.z)) { pos.x = nx; velZ *= 0.4; }
    else if (!active.collides(pos.x, nz)) { pos.z = nz; velX *= 0.4; }
  }
  const moving = Math.hypot(velX, velZ);
  if (moving > 0.15) bobT += dt * (4.4 + moving * 1.6);
  const bob = moving > 0.15 ? Math.sin(bobT) * 0.022 * Math.min(1, moving / 2.2) : 0;

  // 封面时镜头缓缓呼吸
  let viewYaw = yaw, viewPitch = pitch;
  if (!started) { viewYaw = Math.sin(idleT * 0.16) * 0.16; viewPitch = -0.02 + Math.sin(idleT * 0.21) * 0.015; }
  camera.position.set(pos.x, EYE + bob, pos.z);
  camera.rotation.set(viewPitch, viewYaw, 0);

  world.update(dt, t);
  if (place === 'museum' && museum) museum.update(dt, t);

  // 拾取（每 ~0.08s）
  if (place === 'lobby' && started && !paused && !modalOpen && !studioOpen && t - lastPickT > 0.08) { lastPickT = t; refreshPick(); }

  if (place === 'museum' && museum) renderer.render(museum.scene, camera);
  else if (postfx) postfx.render(world.scene, camera, t);
  else renderer.render(world.scene, camera);
}

// 触屏摇杆输出（在 bindControls 的闭包外共享）
const touchMove = { x: 0, y: 0 };

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
