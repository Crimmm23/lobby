// world.js — 夜行大厅：Three.js 场景
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/RoundedBoxGeometry.js';
import { drawPlaceholder } from './art.js';

const SRGB = THREE.SRGBColorSpace;
const FONT_CJK = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
const FONT_SERIF = 'Georgia, "Times New Roman", "Songti SC", serif';

const ROOM = { w: 14, d: 11, h: 4.6 };
const WALL_X = 7, WALL_Z = 5.5;

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function ctex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = SRGB;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function RBOX(w, h, d, mat, rad = 0.05) {
  const r = Math.min(rad, Math.min(w, h, d) * 0.45);
  return new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat);
}
function BOX(w, h, d, mat) { return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); }

// ── 场景工坊可用的元数据与默认配置 ─────────────────────
export const PROP_META = [
  { id: 'sofa', label: '天鹅绒沙发', rotatable: true },
  { id: 'table', label: '茶几与烛台', rotatable: true },
  { id: 'rug', label: '中央地毯', rotatable: false },
  { id: 'lamp', label: '黄铜落地灯', rotatable: true },
  { id: 'plant', label: '东南角绿植', rotatable: true },
  { id: 'record', label: '唱片机与边柜', rotatable: true },
];
export const DECOR_META = [
  { id: 'crystal', label: '海克斯水晶' },
  { id: 'candles', label: '一簇蜡烛' },
  { id: 'books', label: '旧书堆' },
  { id: 'globe', label: '旧地球仪' },
  { id: 'flowers', label: '瓶中花' },
];
export const DEFAULT_SCENE = {
  version: 1,
  mood: 'midnight',
  colors: {
    wall: '#2e5250', metal: '#b79055', velvet: '#2b4a43', velvetDeep: '#203a35',
    lamp: '#ffb070', moon: '#86a8ff', candle: '#ff9a55'
  },
  look: { filter: true, grain: 0.4, ink: 0.48, vignette: 0.45, saturation: 1.08, warm: 0.5, exposure: 1.82 },
  intensity: 1.04,
  lights: true,
  props: {},
  decor: []
};
export const SCENE_PROP_IDS = PROP_META.map((p) => p.id);

function num(v, d) { const n = Number(v); return Number.isFinite(n) ? n : d; }
function colorOr(v, d) { return (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)) ? v : d; }

export function normalizeScene(raw) {
  raw = raw && typeof raw === 'object' ? raw : {};
  const c0 = DEFAULT_SCENE.colors, l0 = DEFAULT_SCENE.look;
  const rc = raw.colors && typeof raw.colors === 'object' ? raw.colors : {};
  const rl = raw.look && typeof raw.look === 'object' ? raw.look : {};
  const colors = {};
  for (const k of Object.keys(c0)) colors[k] = colorOr(rc[k], c0[k]);
  const look = {
    filter: rl.filter !== false,
    grain: clamp(num(rl.grain, l0.grain), 0, 1),
    ink: clamp(num(rl.ink, l0.ink), 0, 1),
    vignette: clamp(num(rl.vignette, l0.vignette), 0, 1),
    saturation: clamp(num(rl.saturation, l0.saturation), 0.7, 1.6),
    warm: clamp(num(rl.warm, l0.warm), 0, 1),
    exposure: clamp(num(rl.exposure, l0.exposure), 1.0, 2.6),
  };
  const props = {};
  const rp = raw.props && typeof raw.props === 'object' ? raw.props : {};
  for (const id of SCENE_PROP_IDS) {
    const p = rp[id] && typeof rp[id] === 'object' ? rp[id] : {};
    props[id] = {
      x: clamp(num(p.x, 0), -2.6, 2.6),
      z: clamp(num(p.z, 0), -2.6, 2.6),
      ry: clamp(num(p.ry, 0), -Math.PI, Math.PI),
      s: clamp(num(p.s, 1), 0.55, 1.5),
    };
  }
  const decor = Array.isArray(raw.decor) ? raw.decor.filter((d) => d && DECOR_META.some((m) => m.id === d.type)).slice(0, 24).map((d) => ({
    type: d.type,
    x: clamp(num(d.x, 0), -6.2, 6.2),
    z: clamp(num(d.z, 0), -4.8, 4.8),
    ry: clamp(num(d.ry, 0), -Math.PI, Math.PI),
    s: clamp(num(d.s, 1), 0.4, 2.0),
  })) : [];
  return {
    version: 1,
    mood: String(raw.mood || 'midnight').slice(0, 24),
    colors, look,
    intensity: clamp(num(raw.intensity, 1), 0.6, 1.5),
    lights: raw.lights !== false,
    props, decor,
  };
}

export function createWorld(content, hooks = {}) {
  const photos = content.photos || [];
  const owner = content.owner || {};
  let tvGlow = null;
  let sceneCfg = normalizeScene(hooks.scene);
  const propRefs = {};
  const themeLights = { lamp: [], moon: [], candle: [] };
  const extraMetalMats = [];
  const propLights = [];
  let winTexMatRef = null;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070b0e);
  scene.fog = new THREE.FogExp2(0x070c10, 0.016);

  // ── 材质小库 ─────────────────────────────────────────
  const woodDark = new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.58, metalness: 0.05 });
  const woodMid = new THREE.MeshStandardMaterial({ color: 0x4a2f1f, roughness: 0.62, metalness: 0.03 });
  const woodLight = new THREE.MeshStandardMaterial({ color: 0x6b4a30, roughness: 0.66 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xb79055, roughness: 0.34, metalness: 0.85 });
  const ironDark = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.5, metalness: 0.6 });
  const velvetGreen = new THREE.MeshStandardMaterial({ color: 0x2b4a43, roughness: 0.95 });
  const velvetDeep = new THREE.MeshStandardMaterial({ color: 0x203a35, roughness: 0.95 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xd9c9a8, roughness: 0.9 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x08090b, roughness: 0.35, metalness: 0.2 });
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0xc78a4d, roughness: 0.8, emissive: 0xff9c4a, emissiveIntensity: 0.55, side: THREE.DoubleSide });
  const shadeGreen = new THREE.MeshStandardMaterial({ color: 0x24443a, roughness: 0.8, emissive: 0xffa050, emissiveIntensity: 0.42, side: THREE.DoubleSide });

  // ── 程序纹理 ─────────────────────────────────────────
  const floorTex = ctex(512, 512, (g, w, h) => {
    const r = rng(11);
    g.fillStyle = '#2b1b14'; g.fillRect(0, 0, w, h);
    const ph = 64;
    for (let row = 0; row < h / ph; row++) {
      const off = (row % 2) * 110;
      for (let x = -off; x < w; x += 220) {
        const shade = 24 + Math.floor(r() * 16);
        g.fillStyle = `rgb(${shade + 20},${shade + 6},${shade - 2})`;
        g.fillRect(x, row * ph, 220, ph);
        g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 2; g.strokeRect(x, row * ph, 220, ph);
        g.strokeStyle = 'rgba(255,205,150,0.045)'; g.lineWidth = 1;
        for (let k = 0; k < 7; k++) {
          const y = row * ph + 6 + r() * (ph - 12);
          g.beginPath(); g.moveTo(x + 4, y);
          g.bezierCurveTo(x + 60, y + (r() - 0.5) * 8, x + 140, y + (r() - 0.5) * 8, x + 216, y + (r() - 0.5) * 4);
          g.stroke();
        }
      }
    }
  }, [4, 3]);
  floorTex.repeat.set(3.5, 3);
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0.03, color: 0xe2cfba });

  // 会随场景配色重生的油画墙纸：Art Nouveau 叶形金线 + 手绘色斑
  function makeWallPaper(seed, rep, baseHex, metalHex) {
    return ctex(512, 512, (g, w, h) => {
      const r = rng(seed);
      g.fillStyle = baseHex; g.fillRect(0, 0, w, h);
      // 错落的护墙板明暗条
      for (let x = 0; x < w; x += 64) {
        g.fillStyle = (x / 64) % 2 === 0 ? 'rgba(255,240,210,0.035)' : 'rgba(0,0,0,0.10)';
        g.fillRect(x, 0, 30, h);
      }
      // 大块手绘色斑
      for (let i = 0; i < 130; i++) {
        g.fillStyle = r() < 0.5 ? `rgba(255,236,200,${0.012 + r() * 0.03})` : `rgba(0,0,0,${0.02 + r() * 0.05})`;
        g.beginPath(); g.ellipse(r() * w, r() * h, 20 + r() * 70, 8 + r() * 26, r() * 3.14, 0, 6.3); g.fill();
      }
      // Art Nouveau 金线叶形花纹（重复拼贴）
      const motif = (cx, cy, flip) => {
        g.save(); g.translate(cx, cy); if (flip) g.scale(1, -1);
        g.strokeStyle = 'rgba(0,0,0,0.24)'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 110); g.lineTo(0, 20); g.stroke();
        g.strokeStyle = metalHex; g.globalAlpha = 0.24; g.lineWidth = 2.4;
        g.beginPath(); g.moveTo(0, -78); g.bezierCurveTo(40, -36, 66, 8, 60, 54); g.bezierCurveTo(34, 74, 12, 96, 0, 100); g.bezierCurveTo(-12, 96, -34, 74, -60, 54); g.bezierCurveTo(-66, 8, -40, -36, 0, -78); g.stroke();
        g.beginPath(); g.moveTo(0, -52); g.bezierCurveTo(22, -18, 34, 16, 30, 44); g.stroke();
        g.beginPath(); g.moveTo(0, -52); g.bezierCurveTo(-22, -18, -34, 16, -30, 44); g.stroke();
        g.beginPath(); g.arc(0, 60, 20, 0, 6.3); g.stroke();
        g.beginPath(); g.arc(0, 60, 7, 0, 6.3); g.stroke();
        g.globalAlpha = 0.15;
        for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(sx * 74, 34, 15, 42, sx * 0.55, 0, 6.3); g.stroke(); }
        g.globalAlpha = 1; g.restore();
      };
      for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) motif(128 + tx * 256, 128 + ty * 256, (tx + ty) % 2 === 1);
      // 金色细竖线
      g.strokeStyle = metalHex; g.globalAlpha = 0.10; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, h); g.moveTo(256, 0); g.lineTo(256, h); g.stroke(); g.globalAlpha = 1;
      // 噪点
      for (let i = 0; i < 2200; i++) { g.fillStyle = r() < 0.6 ? `rgba(0,0,0,${r() * 0.08})` : `rgba(255,240,210,${r() * 0.045})`; g.fillRect(r() * w, r() * h, 1.6, 1.6); }
      // 上下压暗
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0.36)'); gr.addColorStop(0.25, 'rgba(0,0,0,0)'); gr.addColorStop(0.78, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.42)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, rep);
  }
  let wallTexNS = null, wallTexEW = null;
  const wallMatNS = new THREE.MeshStandardMaterial({ roughness: 0.96 });
  const wallMatEW = new THREE.MeshStandardMaterial({ roughness: 0.96 });
  function rebuildWallTextures() {
    if (wallTexNS) wallTexNS.dispose();
    if (wallTexEW) wallTexEW.dispose();
    wallTexNS = makeWallPaper(3, [4.4, 1.25], sceneCfg.colors.wall, sceneCfg.colors.metal);
    wallTexEW = makeWallPaper(5, [3.6, 1.25], sceneCfg.colors.wall, sceneCfg.colors.metal);
    wallMatNS.map = wallTexNS; wallMatEW.map = wallTexEW;
    wallMatNS.needsUpdate = true; wallMatEW.needsUpdate = true;
  }

  const ceilTex = ctex(256, 256, (g, w, h) => {
    const r = rng(9); g.fillStyle = '#1c282b'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,235,205,${r() * 0.03})`; g.fillRect(r() * w, r() * h, 2, 2); }
  }, [6, 5]);
  const ceilMat = new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 1 });

  const rugTex = ctex(1024, 720, (g, w, h) => {
    const r = rng(21);
    g.fillStyle = '#412a24'; g.fillRect(0, 0, w, h);
    // 外边框
    g.strokeStyle = '#c7a265'; g.lineWidth = 10; g.strokeRect(26, 26, w - 52, h - 52);
    g.strokeStyle = '#7d3d32'; g.lineWidth = 20; g.strokeRect(44, 44, w - 88, h - 88);
    g.strokeStyle = '#c7a265'; g.lineWidth = 3; g.strokeRect(62, 62, w - 124, h - 124);
    g.fillStyle = '#2b1c19'; g.fillRect(70, 70, w - 140, h - 140);
    // 底纹菱形
    g.strokeStyle = 'rgba(199,162,101,0.15)'; g.lineWidth = 2;
    for (let x = -h; x < w + h; x += 70) {
      g.beginPath(); g.moveTo(x, 70); g.lineTo(x + h - 140, h - 70); g.stroke();
      g.beginPath(); g.moveTo(x, h - 70); g.lineTo(x + h - 140, 70); g.stroke();
    }
    // 中央勋章
    const cx = w / 2, cy = h / 2;
    const dia = (rx, ry, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(cx, cy - ry); g.lineTo(cx + rx, cy); g.lineTo(cx, cy + ry); g.lineTo(cx - rx, cy); g.closePath(); g.fill(); };
    dia(230, 170, '#5a3229'); dia(210, 152, '#c7a265'); dia(190, 136, '#2c4a45'); dia(120, 86, '#412a24'); dia(104, 74, '#c7a265'); dia(78, 54, '#7d3d32'); dia(34, 24, '#e0c58a');
    // 角花
    g.strokeStyle = '#c7a265'; g.lineWidth = 2.5;
    for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      g.save(); g.translate(sx ? w - 100 : 100, sy ? h - 100 : 100);
      for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(0, 0, 16 + k * 14, 0, Math.PI * 2); g.stroke(); }
      g.restore();
    }
    // 磨旧噪点
    for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.07})`; g.fillRect(r() * w, r() * h, 2, 2); }
  });
  const rugMat = new THREE.MeshStandardMaterial({ map: rugTex, roughness: 1 });

  // ── 壳体：地面/墙/天花板 ─────────────────────────────
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d), ceilMat);
  ceil.rotation.x = Math.PI / 2; ceil.position.y = ROOM.h; scene.add(ceil);

  const wallN = BOX(ROOM.w + 0.7, ROOM.h, 0.3, wallMatNS); wallN.position.set(0, ROOM.h / 2, -WALL_Z - 0.15); wallN.receiveShadow = true; scene.add(wallN);
  const wallS = BOX(ROOM.w + 0.7, ROOM.h, 0.3, wallMatNS); wallS.position.set(0, ROOM.h / 2, WALL_Z + 0.15); wallS.receiveShadow = true; scene.add(wallS);
  const wallE = BOX(0.3, ROOM.h, ROOM.d + 0.7, wallMatEW); wallE.position.set(WALL_X + 0.15, ROOM.h / 2, 0); wallE.receiveShadow = true; scene.add(wallE);
  const wallW = BOX(0.3, ROOM.h, ROOM.d + 0.7, wallMatEW); wallW.position.set(-WALL_X - 0.15, ROOM.h / 2, 0); wallW.receiveShadow = true; scene.add(wallW);

  // 踢脚线与顶线
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0x151b19, roughness: 0.6 });
  const sk1 = BOX(ROOM.w + 0.04, 0.17, 0.06, skirtMat); sk1.position.set(0, 0.085, -WALL_Z + 0.03); scene.add(sk1);
  const sk2 = BOX(ROOM.w + 0.04, 0.17, 0.06, skirtMat); sk2.position.set(0, 0.085, WALL_Z - 0.03); scene.add(sk2);
  const sk3 = BOX(0.06, 0.17, ROOM.d + 0.04, skirtMat); sk3.position.set(WALL_X - 0.03, 0.085, 0); scene.add(sk3);
  const sk4 = BOX(0.06, 0.17, ROOM.d + 0.04, skirtMat); sk4.position.set(-WALL_X + 0.03, 0.085, 0); scene.add(sk4);
  const crown = BOX(ROOM.w + 0.04, 0.14, 0.14, skirtMat); crown.position.set(0, ROOM.h - 0.07, -WALL_Z + 0.07); scene.add(crown);
  const crown2 = BOX(ROOM.w + 0.04, 0.14, 0.14, skirtMat); crown2.position.set(0, ROOM.h - 0.07, WALL_Z - 0.07); scene.add(crown2);
  const crown3 = BOX(0.14, 0.14, ROOM.d + 0.04, skirtMat); crown3.position.set(WALL_X - 0.07, ROOM.h - 0.07, 0); scene.add(crown3);
  const crown4 = BOX(0.14, 0.14, ROOM.d + 0.04, skirtMat); crown4.position.set(-WALL_X + 0.07, ROOM.h - 0.07, 0); scene.add(crown4);

  // 黄铜腰线 + 转角壁柱（装饰艺术式的竖向节奏）
  for (const z of [-WALL_Z + 0.035, WALL_Z - 0.035]) {
    const rail = BOX(ROOM.w - 0.1, 0.028, 0.028, brass); rail.position.set(0, 1.02, z); scene.add(rail);
  }
  for (const x of [-WALL_X + 0.035, WALL_X - 0.035]) {
    const rail = BOX(0.028, 0.028, ROOM.d - 0.1, brass); rail.position.set(x, 1.02, 0); scene.add(rail);
  }
  for (const x of [-6.9, 6.9]) for (const z of [-5.42, 5.42]) {
    const pil = BOX(0.1, ROOM.h - 0.28, 0.1, skirtMat); pil.position.set(x, ROOM.h / 2, z); scene.add(pil);
    const cap = BOX(0.17, 0.09, 0.17, brass); cap.position.set(x, 1.02, z); scene.add(cap);
    const cap2 = BOX(0.17, 0.07, 0.17, brass); cap2.position.set(x, 4.18, z); scene.add(cap2);
  }

  // 天花板横梁
  for (const bz of [-3.4, -0.4, 2.6]) {
    const beam = BOX(ROOM.w, 0.24, 0.3, woodDark); beam.position.set(0, ROOM.h - 0.12, bz); scene.add(beam);
  }

  // 地毯
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 3.5), rugMat);
  rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.012, 0.35); rug.receiveShadow = true; scene.add(rug);
  propRefs.rug = rug;

  // ── 灯光 ─────────────────────────────────────────────
  const rigLights = []; // 受开关控制
  const rigEmissive = []; // 受开关控制的自发光材质
  const rigAdd = (light, mat, matBase) => {
    rigLights.push({ light, base: light.intensity });
    if (mat) rigEmissive.push({ mat, base: matBase !== undefined ? matBase : mat.emissiveIntensity });
  };

  const hemi = new THREE.HemisphereLight(0x56697d, 0x2a1b12, 1.0);
  scene.add(hemi);
  rigLights.push({ light: hemi, base: 1.0 });
  // 注意：hemi 没有 intensity 0 的问题，开关时只降到 25%

  // 吊灯
  const pendant = new THREE.Group();
  {
    const cord = BOX(0.02, 0.95, 0.02, blackMat); cord.position.y = 0.47;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.26, 24, 1, true), shadeGreen); cap.position.y = -0.04;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe0a8, toneMapped: false })); bulb.position.y = -0.14;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.345, 0.022, 8, 32), brass); rim.rotation.x = Math.PI / 2; rim.position.y = -0.16;
    const crownCap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.12, 16), brass); crownCap.position.y = 0.09;
    pendant.add(cord, cap, bulb, rim, crownCap);
  }
  pendant.position.set(0, 4.05, 0.35);
  scene.add(pendant);
  const pendantLight = new THREE.PointLight(0xffb070, 34, 16, 2);
  pendantLight.position.set(0, 3.35, 0.35);
  pendantLight.castShadow = true;
  pendantLight.shadow.mapSize.set(1024, 1024);
  pendantLight.shadow.bias = -0.003;
  pendantLight.shadow.camera.near = 0.3; pendantLight.shadow.camera.far = 14;
  scene.add(pendantLight);
  rigAdd(pendantLight, shadeGreen, 0.42);
  themeLights.lamp.push(pendantLight);

  // 西墙外冷光
  const windowLight = new THREE.PointLight(0x86a8ff, 11, 10, 2);
  windowLight.position.set(-5.9, 2.5, 1.7); scene.add(windowLight);
  rigLights.push({ light: windowLight, base: 11 });
  themeLights.moon.push(windowLight);

  // 相框射灯
  const spotGroup = [];
  for (const sx of [-2.9, 0.5, 3.9]) {
    const sp = new THREE.SpotLight(0xffc78a, 16, 10, 0.72, 0.85, 1.4);
    sp.position.set(sx, 4.5, -4.25);
    sp.target.position.set(sx, 2.4, -5.5);
    scene.add(sp); scene.add(sp.target);
    spotGroup.push(sp);
    rigLights.push({ light: sp, base: 16 });
  }

  // 烛光（不受开关控制）
  const candleLight = new THREE.PointLight(0xff9a55, 3.2, 3.5, 2);
  candleLight.position.set(0.25, 0.78, 0.32); scene.add(candleLight);
  themeLights.candle.push(candleLight);
  propLights.push({ light: candleLight, prop: 'table', bx: 0.25, bz: 0.32 });

  // 柔和补光（不投影）：拯救东南角唱片机区与西南角的死黑
  const fillSE = new THREE.PointLight(0xffb27e, 18, 12, 2);
  fillSE.position.set(4.6, 3.2, 4.3); scene.add(fillSE);
  rigLights.push({ light: fillSE, base: 18 });
  themeLights.lamp.push(fillSE);
  const fillSW = new THREE.PointLight(0x8fa3cc, 11, 10, 2);
  fillSW.position.set(-4.6, 3.1, 4.0); scene.add(fillSW);
  rigLights.push({ light: fillSW, base: 11 });
  themeLights.moon.push(fillSW);

  // ── 空气里的光晕（Sprite 柔光）───────────────────────
  const haloTexture = ctex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.22, 'rgba(255,255,255,0.46)');
    gr.addColorStop(0.58, 'rgba(255,255,255,0.13)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const halos = [];
  function addHalo(kind, color, x, y, z, scale, opacity) {
    const mat = new THREE.SpriteMaterial({ map: haloTexture, color: new THREE.Color(color), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const sp = new THREE.Sprite(mat); sp.position.set(x, y, z); sp.scale.set(scale, scale, 1); sp.renderOrder = 2;
    scene.add(sp); halos.push({ kind, sprite: sp, baseOpacity: opacity }); return sp;
  }
  addHalo('lamp', '#ffb070', 0, 3.26, 0.35, 2.1, 0.32);
  addHalo('lamp', '#ffb070', -4.84, 1.38, -5.08, 0.95, 0.28);
  addHalo('lamp', '#ffb070', -5.92, 2.02, 1.7, 1.25, 0.26);
  addHalo('moon', '#86a8ff', -6.62, 2.35, 1.2, 3.4, 0.24);
  addHalo('tv', '#6aa8ff', 6.58, 2.72, -2.65, 2.2, 0.20);
  addHalo('candle', '#ff9a55', 0.0, 0.8, 0.44, 0.8, 0.30);

  // ── 交互系统 ─────────────────────────────────────────
  const interactables = [];
  const hitables = [];
  const markers = [];

  const starTex = ctex(64, 64, (g, w, h) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,244,214,1)'); gr.addColorStop(0.25, 'rgba(255,212,140,0.85)'); gr.addColorStop(0.6, 'rgba(255,180,90,0.25)'); gr.addColorStop(1, 'rgba(255,170,80,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,240,210,0.9)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(32, 12); g.lineTo(32, 52); g.moveTo(12, 32); g.lineTo(52, 32); g.stroke();
  });
  const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });

  function register(group, def) {
    group.traverse((o) => { o.userData.interactId = def.id; });
    group.userData.interactId = def.id;
    def.group = group;
    if (def.marker) {
      const sm = new THREE.SpriteMaterial({ map: starTex, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      const sp = new THREE.Sprite(sm);
      sp.position.set(def.marker[0], def.marker[1], def.marker[2]);
      sp.scale.set(0.18, 0.18, 1);
      sp.renderOrder = 3;
      scene.add(sp);
      markers.push({ id: def.id, sprite: sp, baseY: def.marker[1], seed: interactables.length });
    }
    interactables.push(def);
    hitables.push(group);
  }

  // ── 北墙：照片墙 THE ARCHIVE ─────────────────────────
  {
    // 标题木牌
    const titleTex = ctex(1536, 240, (g, w, h) => {
      g.fillStyle = '#0c1516'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,235,200,${Math.random() * 0.025})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      g.strokeStyle = '#a8864f'; g.lineWidth = 4; g.strokeRect(16, 16, w - 32, h - 32);
      g.strokeStyle = 'rgba(168,134,79,0.4)'; g.lineWidth = 1.5; g.strokeRect(28, 28, w - 56, h - 56);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#e7d3a7'; g.font = `600 92px ${FONT_SERIF}`;
      // 字间距
      const title = 'THE ARCHIVE'; const sp = 22; let tw = 0; for (const ch of title) tw += g.measureText(ch).width + sp; tw -= sp;
      let x = w / 2 - tw / 2; g.textAlign = 'left';
      for (const ch of title) { g.fillText(ch, x, 108); x += g.measureText(ch).width + sp; }
      g.textAlign = 'center'; g.fillStyle = 'rgba(214,190,150,0.75)'; g.font = `400 34px ${FONT_CJK}`;
      g.fillText('照 片 墙  ·  每 一 张 都 是 一 个 夜 晚', w / 2, 192);
    });
    const titleMat = new THREE.MeshStandardMaterial({ map: titleTex, roughness: 0.9, emissive: 0xffffff, emissiveMap: titleTex, emissiveIntensity: 0.22 });
    const board = BOX(5.2, 0.82, 0.06, woodDark); board.position.set(0.5, 4.06, -WALL_Z + 0.035); board.castShadow = false; scene.add(board);
    const boardFace = new THREE.Mesh(new THREE.PlaneGeometry(5.06, 0.74), titleMat); boardFace.position.set(0.5, 4.06, -WALL_Z + 0.07); scene.add(boardFace);

    // 布局：自动分行
    const n = photos.length;
    const rowsDef = n <= 6 ? [{ y: 3.2, h: 1.2 }] : n <= 14 ? [{ y: 3.06, h: 0.95 }, { y: 1.74, h: 0.9 }] : [{ y: 3.25, h: 0.74 }, { y: 2.25, h: 0.72 }, { y: 1.25, h: 0.7 }];
    const rowsCount = rowsDef.length;
    const baseCount = Math.floor(n / rowsCount), extra = n % rowsCount;
    let idx = 0;
    const rand = rng(77);
    rowsDef.forEach((rd, ri) => {
      const k = baseCount + (ri < extra ? 1 : 0);
      if (k === 0) return;
      const rowItems = [];
      let sum = 0;
      for (let j = 0; j < k; j++) {
        const p = photos[idx + j] || {};
        const asp = clamp(p.aspect || 1.2, 0.55, 1.9);
        const w0 = clamp(rd.h * asp, 0.72, 1.56);
        rowItems.push({ p, w0, asp });
        sum += w0;
      }
      let gap = 0.3;
      const maxW = 10.3;
      let scale = 1;
      if (sum + gap * (k - 1) > maxW) { scale = maxW / (sum + gap * (k - 1)); gap *= scale; }
      let cursor = -((sum * scale) + gap * (k - 1)) / 2;
      rowItems.forEach((it) => {
        const i = idx;
        const w = it.w0 * scale, h = rd.h * scale;
        const cx = cursor + w / 2;
        cursor += w + gap;
        const cy = rd.y + (rand() - 0.5) * 0.07;
        const g = new THREE.Group();
        g.position.set(cx + 0.5, cy, -WALL_Z + 0.045);
        // 框后投影面，让画框离开墙面一点（避免像贴上去的缩略图）
        const drop = new THREE.Mesh(
          new THREE.PlaneGeometry(w + 0.2, h + 0.2),
          new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })
        );
        drop.position.set(0.035, -0.045, 0.002);
        g.add(drop);
        // 画框
        const frame = RBOX(w + 0.14, h + 0.14, 0.075, woodDark, 0.02);
        frame.castShadow = true; frame.receiveShadow = true; g.add(frame);
        // 金色内衬线
        const liner = BOX(w + 0.035, h + 0.035, 0.012, brass); liner.position.z = 0.036; g.add(liner);
        // 画面
        let mat;
        const p = it.p;
        if (p.src) {
          const tex = new THREE.TextureLoader().load(p.src, undefined, undefined, () => {});
          tex.colorSpace = SRGB;
          mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 });
        } else {
          const cv = drawPlaceholder(p.art || 'city', p.aspect || 1.2, p.seed || (i + 3));
          const tex = new THREE.CanvasTexture(cv); tex.colorSpace = SRGB; tex.anisotropy = 4;
          mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.14 });
        }
        const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
        pic.position.z = 0.044; g.add(pic);
        // 小铭牌
        const plaqueTex = ctex(256, 56, (q, pw, ph) => {
          q.fillStyle = '#1b120d'; q.fillRect(0, 0, pw, ph);
          q.strokeStyle = 'rgba(183,144,85,0.75)'; q.lineWidth = 2; q.strokeRect(4, 4, pw - 8, ph - 8);
          q.fillStyle = '#e4d2ad'; q.font = `500 26px ${FONT_CJK}`; q.textAlign = 'center'; q.textBaseline = 'middle';
          q.fillText(p.title || ('No.' + (i + 1)), pw / 2, ph / 2 + 1);
        });
        const plaque = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(0.7, Math.max(0.42, w * 0.62)), 0.115),
          new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.8, emissive: 0xffffff, emissiveMap: plaqueTex, emissiveIntensity: 0.18 }));
        plaque.position.set(0, -h / 2 - 0.075 - 0.085, 0.045); g.add(plaque);
        scene.add(g);
        register(g, { id: 'photo-' + i, type: 'photo', index: i, prompt: `查看照片 · 《${p.title || '未命名'}》`, group: g });
        idx++;
      });
    });
  }

  // ── 北墙左侧边桌 + 台灯 ───────────────────────────────
  {
    const table = new THREE.Group();
    const top = RBOX(1.5, 0.06, 0.48, woodMid, 0.02); top.position.set(0, 0.86, 0); top.castShadow = true; top.receiveShadow = true;
    table.add(top);
    for (const lx of [-0.66, 0.66]) for (const lz of [-0.17, 0.17]) {
      const leg = BOX(0.05, 0.86, 0.05, woodDark); leg.position.set(lx, 0.43, lz); table.add(leg);
    }
    const apron = BOX(1.4, 0.09, 0.03, woodDark); apron.position.set(0, 0.78, 0.2); table.add(apron);
    // 台灯
    const lamp = new THREE.Group();
    const lb = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.05, 20), brass); lb.position.y = 0.025;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.36, 12), brass); stem.position.y = 0.23;
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.25, 24, 1, true), shadeMat); shade.position.y = 0.51;
    const glowBall = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffe2b0, toneMapped: false })); glowBall.position.y = 0.43;
    lamp.add(lb, stem, shade, glowBall); lamp.position.set(-0.42, 0.89, 0.02); table.add(lamp);
    // 几本书和小物
    const b1 = BOX(0.24, 0.035, 0.17, new THREE.MeshStandardMaterial({ color: 0x5e3a2c, roughness: 0.9 })); b1.position.set(0.32, 0.91, 0); b1.rotation.y = 0.2;
    const b2 = BOX(0.22, 0.03, 0.15, new THREE.MeshStandardMaterial({ color: 0x2f4952, roughness: 0.9 })); b2.position.set(0.32, 0.945, 0.01); b2.rotation.y = 0.05;
    table.add(b1, b2);
    table.position.set(-4.4, 0, -5.18);
    scene.add(table);

    const tableLampLight = new THREE.PointLight(0xffa65e, 9, 6, 2);
    tableLampLight.position.set(-4.82, 1.35, -5.1); scene.add(tableLampLight);
    rigAdd(tableLampLight, shadeMat, 0.55);
    themeLights.lamp.push(tableLampLight);
  }

  // ── 西墙：夜景窗 ─────────────────────────────────────
  {
    // 一扇“会发光的彩窗”：金线花窗 + 新月 + 尖塔之城 + 铁桥倒影
    const viewTex = ctex(640, 900, (g, w, h) => {
      const r = rng(31);
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#040a1f'); sky.addColorStop(0.35, '#12234a'); sky.addColorStop(0.62, '#3a4a7a'); sky.addColorStop(0.8, '#8a6a6a'); sky.addColorStop(1, '#0a1220');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      // 彩窗玻璃：大块彩色半透明色块
      const panes = [[0, 0, 0.5, 0.36, 'rgba(40,104,120,0.24)'], [0.5, 0, 1, 0.36, 'rgba(80,60,140,0.22)'], [0, 0.36, 0.42, 0.6, 'rgba(160,90,50,0.14)'], [0.58, 0.36, 1, 0.62, 'rgba(40,90,140,0.2)'], [0.42, 0.42, 0.58, 0.9, 'rgba(190,150,80,0.16)']];
      for (const [x0, y0, x1, y1, c] of panes) { g.fillStyle = c; g.fillRect(x0 * w, y0 * h, (x1 - x0) * w, (y1 - y0) * h); }
      // 旋涡状星河
      for (let k = 0; k < 9; k++) {
        g.strokeStyle = `rgba(${120 + k * 6},${160 + k * 5},${240 - k * 4},${0.035 + k * 0.006})`; g.lineWidth = 14 - k;
        g.beginPath();
        for (let a = 0; a < 6.4; a += 0.1) { const rr = 30 + a * (16 + k * 5); const px = w * 0.56 + Math.cos(a + k * 0.6) * rr * 1.5; const py = h * 0.26 + Math.sin(a + k * 0.6) * rr * 0.75; if (a === 0) g.moveTo(px, py); else g.lineTo(px, py); }
        g.stroke();
      }
      // 星星
      for (let i = 0; i < 300; i++) { const x = r() * w, y = r() * h * 0.58; const s = 0.5 + r() * 1.7; g.fillStyle = r() < 0.25 ? `rgba(255,214,140,${0.4 + r() * 0.5})` : `rgba(220,235,255,${0.15 + r() * 0.6})`; g.beginPath(); g.arc(x, y, s, 0, 6.3); g.fill(); }
      // 金色月亮 + 光晕
      const mx = w * 0.67, my = h * 0.2, mr = h * 0.075;
      const mg = g.createRadialGradient(mx, my, 0, mx, my, mr * 6); mg.addColorStop(0, 'rgba(255,226,160,0.5)'); mg.addColorStop(0.4, 'rgba(255,200,120,0.16)'); mg.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = mg; g.fillRect(0, 0, w, h);
      g.fillStyle = '#f4dca2'; g.beginPath(); g.arc(mx, my, mr, 0, 6.3); g.fill();
      g.fillStyle = 'rgba(190,150,90,0.35)'; g.beginPath(); g.arc(mx - mr * 0.28, my - mr * 0.12, mr * 0.26, 0, 6.3); g.fill(); g.beginPath(); g.arc(mx + mr * 0.3, my + mr * 0.25, mr * 0.18, 0, 6.3); g.fill();
      // 云
      for (let i = 0; i < 10; i++) { g.fillStyle = `rgba(26,36,74,${0.25 + r() * 0.28})`; g.beginPath(); g.ellipse(r() * w, h * (0.2 + r() * 0.28), w * (0.14 + r() * 0.24), h * (0.012 + r() * 0.02), 0, 0, 6.3); g.fill(); }
      // 远景尖塔之城（皮城轮廓）
      g.fillStyle = '#0a1024';
      g.beginPath(); g.moveTo(0, h * 0.66);
      const spires = [[0.05, 0.6], [0.12, 0.66], [0.2, 0.52], [0.24, 0.62], [0.32, 0.56], [0.4, 0.66], [0.5, 0.44], [0.54, 0.56], [0.62, 0.5], [0.68, 0.62], [0.76, 0.58], [0.84, 0.64], [0.92, 0.5], [0.97, 0.62]];
      for (const [px, py] of spires) { g.lineTo(w * px, h * py); }
      g.lineTo(w, h); g.lineTo(0, h); g.fill();
      // 大钟楼 + 尖顶
      const tx = w * 0.5, top = h * 0.42;
      g.fillStyle = '#070c1c'; g.beginPath(); g.moveTo(tx, top - 46); g.lineTo(tx + 16, top); g.lineTo(tx + 16, h * 0.74); g.lineTo(tx - 16, h * 0.74); g.lineTo(tx - 16, top); g.fill();
      g.fillStyle = 'rgba(255,206,120,0.9)'; g.beginPath(); g.arc(tx, top + 32, 9, 0, 6.3); g.fill();
      g.strokeStyle = 'rgba(255,206,120,0.65)'; g.lineWidth = 2; g.beginPath(); g.arc(tx, top + 32, 12, 0, 6.3); g.stroke();
      g.fillStyle = '#070c1c'; g.fillRect(tx - 22, top + 52, 44, h * 0.74 - (top + 52));
      // 更近的楼群 + 亮窗
      for (let x = 0; x < w;) {
        const bw = 18 + r() * 44, bh = 40 + r() * 110;
        g.fillStyle = r() < 0.5 ? '#060b18' : '#0a1122'; g.fillRect(x, h * 0.82 - bh, bw, bh + h * 0.2);
        if (r() < 0.3) { g.beginPath(); g.moveTo(x, h * 0.82 - bh); g.lineTo(x + bw / 2, h * 0.82 - bh - 18); g.lineTo(x + bw, h * 0.82 - bh); g.fill(); }
        for (let k = 0; k < bw / 9; k++) for (let j = 0; j < bh / 11; j++) if (r() < 0.3) { g.fillStyle = r() < 0.22 ? 'rgba(160,215,255,0.8)' : 'rgba(255,200,120,0.85)'; g.fillRect(x + 4 + k * 9, h * 0.82 - bh + 6 + j * 11, 4, 5); }
        x += bw + 2;
      }
      // 铁桥
      g.strokeStyle = '#040812'; g.lineWidth = 9; g.beginPath(); g.moveTo(0, h * 0.885); g.quadraticCurveTo(w * 0.5, h * 0.82, w, h * 0.88); g.stroke();
      g.lineWidth = 4;
      for (let x = 30; x < w; x += 72) { g.beginPath(); g.moveTo(x, h * 0.875); g.lineTo(x + 14, h * 0.80); g.lineTo(x + 28, h * 0.875); g.stroke(); }
      // 水面 + 倒影
      const wg2 = g.createLinearGradient(0, h * 0.885, 0, h); wg2.addColorStop(0, '#1c2c54'); wg2.addColorStop(1, '#060b16'); g.fillStyle = wg2; g.fillRect(0, h * 0.885, w, h * 0.115);
      for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,214,150,${0.04 + r() * 0.2})`; g.fillRect(r() * w, h * (0.89 + r() * 0.1), 8 + r() * 44, 2); }
      // Art Nouveau 铅条花窗分格
      g.strokeStyle = 'rgba(18,14,26,0.5)'; g.lineWidth = 9;
      for (let k = 1; k <= 2; k++) { g.beginPath(); g.moveTo(w * k / 3, 0); g.lineTo(w * k / 3, h); g.stroke(); }
      g.strokeStyle = 'rgba(214,176,110,0.75)'; g.lineWidth = 12; g.strokeRect(14, 14, w - 28, h - 28);
      g.strokeStyle = 'rgba(214,176,110,0.35)'; g.lineWidth = 3; g.strokeRect(30, 30, w - 60, h - 60);
      // 顶部拱弧
      g.strokeStyle = 'rgba(214,176,110,0.6)'; g.lineWidth = 6; g.beginPath(); g.arc(w / 2, h * 0.36, w * 0.34, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
      // 四角菱形
      g.fillStyle = 'rgba(214,176,110,0.8)';
      for (const [cx, cy] of [[38, 38], [w - 38, 38], [38, h - 38], [w - 38, h - 38]]) { g.beginPath(); g.moveTo(cx, cy - 14); g.lineTo(cx + 14, cy); g.lineTo(cx, cy + 14); g.lineTo(cx - 14, cy); g.closePath(); g.fill(); }
    });
    const winTexMat = new THREE.MeshBasicMaterial({ map: viewTex, toneMapped: false, color: 0xc9d6ff });
    winTexMatRef = winTexMat;
    const wg = new THREE.Group();
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 4.36), winTexMat); wg.add(pane);
    // 窗框
    const fw = 0.1;
    const fMat = woodDark;
    const top = BOX(3.34, fw, 0.12, fMat); top.position.set(0, 2.23, 0.04);
    const bot = BOX(3.34, fw, 0.12, fMat); bot.position.set(0, -2.23, 0.04);
    const lf = BOX(fw, 4.56, 0.12, fMat); lf.position.set(-1.62, 0, 0.04);
    const rf = BOX(fw, 4.56, 0.12, fMat); rf.position.set(1.62, 0, 0.04);
    const mullV = BOX(0.055, 4.36, 0.08, fMat); mullV.position.set(0, 0, 0.045);
    const mullH = BOX(3.1, 0.05, 0.08, fMat); mullH.position.set(0, 0.45, 0.045);
    const sill = BOX(3.5, 0.07, 0.3, woodMid); sill.position.set(0, -2.3, 0.14); sill.castShadow = true;
    wg.add(top, bot, lf, rf, mullV, mullH, sill);
    // 黄铜尖饰与顶部徽记
    for (const sx of [-1.62, 1.62]) { const finial = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.22, 8), brass); finial.position.set(sx, 2.36, 0.06); wg.add(finial); }
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), brass); crest.position.set(0, 2.36, 0.06); crest.scale.set(0.7, 1.3, 0.7); wg.add(crest);
    // 窗帘
    const curtainTex = ctex(128, 256, (g, w, h) => {
      g.fillStyle = '#5b3030'; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x, 0, 8, h); g.fillStyle = 'rgba(255,205,170,0.07)'; g.fillRect(x + 8, 0, 4, h); }
    }, [1, 1]);
    const curtainMat = new THREE.MeshStandardMaterial({ map: curtainTex, roughness: 1, side: THREE.DoubleSide });
    const c1 = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 4.6, 8, 1), curtainMat);
    { const pos = c1.geometry.attributes.position; for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 14) * 0.06); pos.needsUpdate = true; c1.geometry.computeVertexNormals(); }
    c1.position.set(-1.9, 0.0, 0.1);
    const c2 = c1.clone(); c2.position.set(1.9, 0.0, 0.1);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 3.9, 10), brass); rod.rotation.z = Math.PI / 2; rod.position.set(0, 2.34, 0.16);
    wg.add(c1, c2, rod);
    // 隐形命中盒（覆盖窗）
    const hit = BOX(3.3, 4.4, 0.3, hitMat); hit.position.set(0, 0, 0.1); wg.add(hit);
    wg.position.set(-6.94, 2.05, 1.2);
    wg.rotation.y = Math.PI / 2;
    wg.children.forEach((c) => { if (c !== hit && c.isMesh) c.castShadow = false; });
    scene.add(wg);
    register(wg, { id: 'window', type: 'window', prompt: '看看窗外的夜色', marker: [-6.55, 3.95, 1.2] });
  }

  // ── 西墙：书架 ───────────────────────────────────────
  {
    const shelf = new THREE.Group();
    const SW = 2.1, SH = 3.5, SD = 0.36;
    const back = BOX(SW, SH, 0.04, woodDark); back.position.set(0, SH / 2, -SD / 2 + 0.02); shelf.add(back);
    for (const sxx of [-SW / 2 + 0.03, SW / 2 - 0.03]) { const side = BOX(0.06, SH, SD, woodMid); side.position.set(sxx, SH / 2, 0); side.castShadow = true; shelf.add(side); }
    const levels = [0.06, 0.74, 1.42, 2.1, 2.78, 3.46];
    levels.forEach((ly) => { const b = BOX(SW, 0.055, SD, woodMid); b.position.set(0, ly, 0); b.castShadow = true; b.receiveShadow = true; shelf.add(b); });
    const rand = rng(41);
    const bookCols = [0x5a3a2e, 0x3b4a52, 0x7c6a45, 0x432b3b, 0x1f3437, 0x8a6a4a, 0x2e4057, 0x6b3f2f, 0x47504a, 0x6d4a3a, 0x2a3c55, 0x7a5540];
    for (let li = 0; li < levels.length - 1; li++) {
      const baseY = levels[li] + 0.0275;
      const roomH = (levels[li + 1] - levels[li]) - 0.07;
      let x = -SW / 2 + 0.1;
      while (x < SW / 2 - 0.12) {
        if (rand() < 0.1) { x += 0.08 + rand() * 0.14; continue; } // 缺口放小物
        const bw = 0.035 + rand() * 0.045, bh = Math.min(roomH * (0.6 + rand() * 0.32), 0.42), bd = 0.2 + rand() * 0.06;
        const bk = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), new THREE.MeshStandardMaterial({ color: bookCols[Math.floor(rand() * bookCols.length)], roughness: 0.9 }));
        bk.position.set(x + bw / 2, baseY + bh / 2, 0.04 + rand() * 0.03); bk.rotation.z = (rand() - 0.5) * 0.05; bk.castShadow = true;
        shelf.add(bk); x += bw + 0.006;
      }
    }
    // 架顶小物：地球仪 & 蜡烛
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14), new THREE.MeshStandardMaterial({ color: 0x2c4a52, roughness: 0.8 }));
    globe.position.set(-0.6, SH + 0.2, 0); shelf.add(globe);
    const gstand = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.09, 0.1, 12), brass); gstand.position.set(-0.6, SH + 0.045, 0); shelf.add(gstand);
    shelf.position.set(-6.80, 0, -3.0);
    shelf.rotation.y = Math.PI / 2;
    scene.add(shelf);
  }

  // ── 东墙：电视 ───────────────────────────────────────
  {
    const tg = new THREE.Group();
    const v = content.video || {};
    const tvTex = ctex(1024, 600, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#0a1826'); gr.addColorStop(0.55, '#132a3c'); gr.addColorStop(1, '#221a2c'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      // 扫描线
      for (let y = 0; y < h; y += 4) { g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(0, y, w, 1.5); }
      const vg = g.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.62); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)'); g.fillStyle = vg; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(226,196,140,0.55)'; g.lineWidth = 3; g.strokeRect(36, 36, w - 72, h - 72);
      g.textAlign = 'center'; g.fillStyle = 'rgba(226,196,140,0.8)'; g.font = `400 24px ${FONT_SERIF}`;
      g.fillText('C H A N N E L  0 1', w / 2, 92);
      g.fillStyle = '#f0dcb4'; g.font = `700 ${v.bvid ? 86 : 78}px ${FONT_CJK}`;
      g.fillText(v.title || '午夜放映', w / 2, h * 0.44);
      // 播放三角
      g.fillStyle = 'rgba(240,220,180,0.92)';
      g.beginPath(); g.moveTo(w / 2 - 30, h * 0.52); g.lineTo(w / 2 + 42, h * 0.585); g.lineTo(w / 2 - 30, h * 0.65); g.closePath(); g.fill();
      g.font = `400 26px ${FONT_CJK}`; g.fillStyle = 'rgba(220,200,165,0.8)';
      g.fillText(v.bvid ? '点击屏幕 · 开始放映' : 'NO REEL YET · 等待第一支影片', w / 2, h * 0.78);
      g.fillStyle = 'rgba(220,200,165,0.5)'; g.font = `400 20px ${FONT_SERIF}`; g.fillText('— 中 场 休 息 —', w / 2, h * 0.88);
    });
    const bezel = RBOX(2.95, 1.78, 0.12, blackMat, 0.035); tg.add(bezel);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.68, 1.53), new THREE.MeshBasicMaterial({ map: tvTex, toneMapped: false, color: 0xb9c6d6 }));
    screen.position.z = 0.063; tg.add(screen);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff4a3a, toneMapped: false })); led.position.set(1.3, -0.8, 0.065); tg.add(led);
    const tvHit = BOX(2.9, 1.8, 0.4, hitMat); tvHit.position.z = 0.1; tg.add(tvHit);
    tg.position.set(6.94, 2.72, -2.65);
    tg.rotation.y = -Math.PI / 2;
    scene.add(tg);
    register(tg, { id: 'tv', type: 'video', prompt: v.bvid ? `播放视频 · ${v.title || '午夜放映'}` : '看看电视 · 这里以后放我的视频', marker: [6.5, 3.85, -2.65] });

    // 电视柜
    const cab = new THREE.Group();
    const ctop = RBOX(2.9, 0.06, 0.5, woodMid, 0.02); ctop.position.y = 0.56; ctop.castShadow = true; cab.add(ctop);
    const cbody = BOX(2.8, 0.42, 0.44, woodDark); cbody.position.y = 0.31; cbody.castShadow = true; cab.add(cbody);
    for (const lx of [-1.3, 1.3]) { const leg = BOX(0.06, 0.1, 0.06, woodDark); leg.position.set(lx, 0.05, 0); cab.add(leg); }
    for (const dx of [-0.7, 0.7]) {
      const door = BOX(1.2, 0.34, 0.02, woodMid); door.position.set(dx, 0.31, 0.225); cab.add(door);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), brass); knob.position.set(dx, 0.31, 0.245); cab.add(knob);
    }
    const speaker = RBOX(0.5, 0.12, 0.16, blackMat, 0.03); speaker.position.set(0, 0.65, 0.02); cab.add(speaker);
    cab.position.set(6.70, 0, -2.65);
    cab.rotation.y = -Math.PI / 2;
    scene.add(cab);

    tvGlow = new THREE.PointLight(0x5a8fc9, 5, 6, 2);
    tvGlow.position.set(6.05, 2.6, -2.65); scene.add(tvGlow);
    rigLights.push({ light: tvGlow, base: 5 });
  }

  // ── 东墙：关于我画框 ─────────────────────────────────
  {
    const ag = new THREE.Group();
    const aboutTex = ctex(640, 840, (g, w, h) => {
      const r = rng(47);
      g.fillStyle = '#d8c7a4'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(90,60,30,${r() * 0.06})`; g.fillRect(r() * w, r() * h, 2, 2); }
      const gr = g.createRadialGradient(w / 2, h * 0.35, 40, w / 2, h / 2, w * 0.75); gr.addColorStop(0, 'rgba(255,240,210,0.35)'); gr.addColorStop(1, 'rgba(80,50,20,0.25)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#3a2a1d'; g.lineWidth = 6; g.strokeRect(22, 22, w - 44, h - 44);
      g.strokeStyle = 'rgba(58,42,29,0.5)'; g.lineWidth = 2; g.strokeRect(36, 36, w - 72, h - 72);
      g.textAlign = 'center';
      // 头像占位：圆圈 + 首字
      g.fillStyle = '#2f4a45'; g.beginPath(); g.arc(w / 2, 250, 112, 0, 6.3); g.fill();
      g.strokeStyle = '#a8864f'; g.lineWidth = 8; g.beginPath(); g.arc(w / 2, 250, 112, 0, 6.3); g.stroke();
      g.fillStyle = '#eadcb8'; g.font = `700 118px ${FONT_CJK}`; g.textBaseline = 'middle';
      g.fillText((owner.name || '我').trim().slice(0, 1), w / 2, 258);
      g.fillStyle = '#2c2118'; g.font = `700 58px ${FONT_CJK}`; g.fillText(owner.name || '你的名字', w / 2, 438);
      g.fillStyle = '#6b4c2f'; g.font = `400 30px ${FONT_CJK}`; g.fillText(owner.role || '一个爱拍照的人', w / 2, 496);
      // 标签
      const tags = (owner.tags || []).slice(0, 4);
      g.font = `400 26px ${FONT_CJK}`;
      const chipW = 150, gap = 14; const total = tags.length * chipW + (tags.length - 1) * gap; let x = w / 2 - total / 2;
      tags.forEach((t) => { g.fillStyle = 'rgba(47,74,69,0.9)'; g.beginPath(); g.roundRect(x, 540, chipW, 50, 25); g.fill(); g.fillStyle = '#e9dcbc'; g.fillText(String(t).slice(0, 5), x + chipW / 2, 568); x += chipW + gap; });
      // 分隔线
      g.strokeStyle = 'rgba(58,42,29,0.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(120, 640); g.lineTo(w - 120, 640); g.stroke();
      g.fillStyle = 'rgba(44,33,24,0.8)'; g.font = `400 28px ${FONT_CJK}`; g.fillText('点击画框 · 走进这片夜色', w / 2, 706);
      if (owner.placeholder) { g.fillStyle = 'rgba(120,60,40,0.85)'; g.font = `600 24px ${FONT_CJK}`; g.fillText('故事还在续写', w / 2, 764); }
    });
    const aframe = RBOX(1.6, 2.04, 0.09, woodDark, 0.03); ag.add(aframe);
    const aliner = BOX(1.42, 1.86, 0.012, brass); aliner.position.z = 0.048; ag.add(aliner);
    const apic = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 1.78), new THREE.MeshStandardMaterial({ map: aboutTex, roughness: 0.88, emissive: 0xffffff, emissiveMap: aboutTex, emissiveIntensity: 0.16 }));
    apic.position.z = 0.056; ag.add(apic);
    const ahit = BOX(1.55, 2.0, 0.3, hitMat); ahit.position.z = 0.1; ag.add(ahit);
    ag.position.set(6.94, 2.35, 0.55);
    ag.rotation.y = -Math.PI / 2;
    scene.add(ag);
    register(ag, { id: 'about', type: 'about', prompt: '看看关于我', marker: [6.52, 3.62, 0.55] });
  }

  // ── 东墙：唱片机 ─────────────────────────────────────
  let recordDisc = null;
  {
    const rg = new THREE.Group();
    // 边柜
    const top = RBOX(2.1, 0.06, 0.62, woodMid, 0.02); top.position.set(0, 0.8, 0); top.castShadow = true; top.receiveShadow = true; rg.add(top);
    const body = BOX(2.0, 0.72, 0.56, woodDark); body.position.set(0, 0.42, 0); body.castShadow = true; rg.add(body);
    for (const dx of [-0.5, 0.5]) { const door = BOX(0.92, 0.58, 0.02, woodMid); door.position.set(dx, 0.42, 0.29); rg.add(door); const kn = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), brass); kn.position.set(dx + 0.33, 0.42, 0.31); rg.add(kn); }
    for (const lx of [-0.85, 0.85]) for (const lz of [-0.2, 0.2]) { const leg = BOX(0.055, 0.08, 0.055, woodDark); leg.position.set(lx, 0.04, lz); rg.add(leg); }
    // 转盘底座
    const tt = RBOX(0.86, 0.1, 0.62, woodMid, 0.025); tt.position.set(-0.3, 0.88, 0.02); tt.castShadow = true; rg.add(tt);
    // 唱片纹理
    const recTex = ctex(512, 512, (g, w, h) => {
      g.fillStyle = '#08090b'; g.beginPath(); g.arc(256, 256, 250, 0, 6.3); g.fill();
      for (let i = 0; i < 42; i++) { g.strokeStyle = `rgba(255,240,220,${0.025 + Math.random() * 0.05})`; g.lineWidth = 1; g.beginPath(); g.arc(256, 256, 95 + i * 3.6, 0, 6.3); g.stroke(); }
      g.fillStyle = '#c99a55'; g.beginPath(); g.arc(256, 256, 74, 0, 6.3); g.fill();
      g.fillStyle = '#3a2414'; g.textAlign = 'center'; g.font = `700 26px ${FONT_SERIF}`; g.fillText('MIDNIGHT', 256, 240); g.fillText('RADIO', 256, 272);
      g.beginPath(); g.arc(256, 256, 7, 0, 6.3); g.fill();
    });
    const discGeo = new THREE.CylinderGeometry(0.285, 0.285, 0.02, 48);
    const discTopMat = new THREE.MeshStandardMaterial({ map: recTex, roughness: 0.32, metalness: 0.25, color: 0xdddddd });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.285, 0.02, 48), [ironDark, discTopMat, ironDark]);
    disc.position.set(-0.3, 0.945, 0.02); disc.castShadow = false; rg.add(disc); recordDisc = disc;
    // 唱臂
    const armBase = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.07, 14), brass); armBase.position.set(0.07, 0.96, -0.18); rg.add(armBase);
    const arm = BOX(0.025, 0.02, 0.5, brass); arm.position.set(0.0, 0.995, -0.02); arm.rotation.y = -0.35; rg.add(arm);
    const head = BOX(0.055, 0.035, 0.09, ironDark); head.position.set(-0.09, 0.99, 0.17); rg.add(head);
    // 喇叭箱
    for (const [sx, sz] of [[0.68, 0.02], [-1.15, 0.02]]) {
      const sp = RBOX(0.34, 0.5, 0.3, woodDark, 0.04); sp.position.set(sx, 0.56, sz); sp.castShadow = true; rg.add(sp);
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 28), blackMat); cone.rotation.x = Math.PI / 2; cone.position.set(sx, 0.62, sz + 0.16); rg.add(cone);
      const cone2 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.022, 20), ironDark); cone2.rotation.x = Math.PI / 2; cone2.position.set(sx, 0.4, sz + 0.16); rg.add(cone2);
    }
    // 小立牌
    const cardTex = ctex(300, 120, (g, w, h) => { g.fillStyle = '#e5d6b2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3a2a1d'; g.lineWidth = 3; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = '#3a2a1d'; g.font = `600 40px ${FONT_CJK}`; g.textAlign = 'center'; g.fillText('午夜电台', w / 2, 56); g.font = `400 20px ${FONT_SERIF}`; g.fillText('click to play · 合成氛围音乐', w / 2, 92); });
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.15), new THREE.MeshStandardMaterial({ map: cardTex, roughness: 0.9, emissive: 0xffffff, emissiveMap: cardTex, emissiveIntensity: 0.14 }));
    card.position.set(-0.3, 1.0, -0.26); card.rotation.x = -0.5; rg.add(card);
    // 命中盒
    const rhit = BOX(2.1, 1.15, 0.8, hitMat); rhit.position.set(0, 0.75, 0.02); rg.add(rhit);
    rg.position.set(6.66, 0, 3.0);
    rg.rotation.y = -Math.PI / 2;
    scene.add(rg);
    propRefs.record = rg;
    register(rg, { id: 'record', type: 'music', prompt: '拨动唱片机 · 午夜电台', marker: [6.3, 1.72, 3.0] });
  }

  // ── 沙发 / 茶几 / 抱枕 ───────────────────────────────
  {
    const sofa = new THREE.Group();
    const base = RBOX(2.7, 0.4, 1.0, velvetDeep, 0.08); base.position.y = 0.32; base.castShadow = true; base.receiveShadow = true; sofa.add(base);
    for (const sx of [-0.63, 0.63]) { const c = RBOX(1.2, 0.22, 0.84, velvetGreen, 0.09); c.position.set(sx, 0.6, 0.01); c.castShadow = true; c.receiveShadow = true; sofa.add(c); }
    const back = RBOX(2.7, 0.82, 0.28, velvetDeep, 0.1); back.position.set(0, 1.05, 0.4); back.castShadow = true; sofa.add(back);
    for (const sx of [-0.63, 0.63]) { const bc = RBOX(1.2, 0.55, 0.2, velvetGreen, 0.08); bc.position.set(sx, 1.03, 0.24); bc.rotation.x = -0.14; bc.castShadow = true; sofa.add(bc); }
    for (const sx of [-1.42, 1.42]) { const arm = RBOX(0.28, 0.62, 0.98, velvetDeep, 0.09); arm.position.set(sx, 0.78, 0); arm.castShadow = true; sofa.add(arm); }
    for (const lx of [-1.25, 1.25]) for (const lz of [-0.4, 0.4]) { const leg = BOX(0.07, 0.12, 0.07, woodDark); leg.position.set(lx, 0.06, lz); sofa.add(leg); }
    const p1 = RBOX(0.46, 0.46, 0.15, new THREE.MeshStandardMaterial({ color: 0xc08a48, roughness: 0.95 }), 0.07); p1.position.set(-0.78, 0.94, 0.2); p1.rotation.z = 0.25; p1.rotation.x = -0.28; p1.castShadow = true; sofa.add(p1);
    const p2 = RBOX(0.44, 0.44, 0.14, new THREE.MeshStandardMaterial({ color: 0xd5c4a0, roughness: 0.95 }), 0.07); p2.position.set(0.8, 0.92, 0.2); p2.rotation.z = -0.2; p2.rotation.x = -0.3; p2.castShadow = true; sofa.add(p2);
    sofa.position.set(0, 0, 1.95);
    scene.add(sofa);
    propRefs.sofa = sofa;

    // 茶几
    const ct = new THREE.Group();
    const top = RBOX(1.5, 0.07, 0.8, woodMid, 0.03); top.position.y = 0.43; top.castShadow = true; top.receiveShadow = true; ct.add(top);
    for (const lx of [-0.64, 0.64]) for (const lz of [-0.3, 0.3]) { const leg = BOX(0.055, 0.42, 0.055, woodDark); leg.position.set(lx, 0.21, lz); ct.add(leg); }
    const shelf = BOX(1.28, 0.035, 0.6, woodDark); shelf.position.y = 0.16; ct.add(shelf);
    // 蜡烛托盘
    const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 28), brass); tray.position.set(-0.25, 0.475, 0.05); ct.add(tray);
    const candleMat = new THREE.MeshStandardMaterial({ color: 0xe7d6b4, roughness: 0.8, emissive: 0x552a0a, emissiveIntensity: 0.3 });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffc36b, toneMapped: false });
    [[-0.33, 0.19, 0.15], [-0.24, 0.25, 0.12], [-0.15, 0.16, 0.16]].forEach(([x, ch, cz]) => {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, ch, 14), candleMat); c.position.set(x, 0.485 + ch / 2, 0.05 + cz); c.castShadow = true; ct.add(c);
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.07, 10), flameMat); f.position.set(x, 0.485 + ch + 0.045, 0.05 + cz); ct.add(f);
    });
    // 书堆 + 杯子
    const bk1 = BOX(0.3, 0.04, 0.22, new THREE.MeshStandardMaterial({ color: 0x5b3a2e, roughness: 0.9 })); bk1.position.set(0.42, 0.485, -0.06); bk1.rotation.y = 0.18; ct.add(bk1);
    const bk2 = BOX(0.27, 0.035, 0.2, new THREE.MeshStandardMaterial({ color: 0x2f4a52, roughness: 0.9 })); bk2.position.set(0.42, 0.522, -0.05); bk2.rotation.y = -0.08; ct.add(bk2);
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 20), cream); mug.position.set(-0.52, 0.5, -0.18); mug.castShadow = true; ct.add(mug);
    ct.position.set(0, 0, 0.42);
    scene.add(ct);
    propRefs.table = ct;
  }

  // ── 落地灯（西南区）─────────────────────────────────
  {
    const fl = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.04, 24), ironDark); base.position.y = 0.02; fl.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.85, 12), brass); pole.position.y = 0.95; fl.add(pole);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.36, 24, 1, true), shadeMat); shade.position.y = 2.0; fl.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffe0aa, toneMapped: false })); bulb.position.y = 1.9; fl.add(bulb);
    fl.position.set(-5.95, 0, 1.7);
    scene.add(fl);
    propRefs.lamp = fl;
    const fll = new THREE.PointLight(0xffa860, 11, 8, 2); fll.position.set(-5.9, 2.05, 1.7); scene.add(fll);
    rigAdd(fll, shadeMat, 0.55);
    themeLights.lamp.push(fll);
    propLights.push({ light: fll, prop: 'lamp', bx: -5.9, bz: 1.7 });
  }

  // ── 绿植（东南角）───────────────────────────────────
  {
    const plant = new THREE.Group();
    const potMat = new THREE.MeshStandardMaterial({ color: 0x5c3a2b, roughness: 0.9 });
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.42, 20), potMat); pot.position.y = 0.21; pot.castShadow = true; plant.add(pot);
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.02, 20), new THREE.MeshStandardMaterial({ color: 0x1d140f, roughness: 1 })); soil.position.y = 0.42; plant.add(soil);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2e5a40, roughness: 0.85, side: THREE.DoubleSide });
    const rand = rng(51);
    for (let i = 0; i < 11; i++) {
      const a = rand() * Math.PI * 2, tilt = 0.35 + rand() * 0.65, len = 0.55 + rand() * 0.6;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, len, 6), new THREE.MeshStandardMaterial({ color: 0x31513a, roughness: 0.9 }));
      stem.position.set(Math.sin(a) * 0.12, 0.45 + len * 0.42, Math.cos(a) * 0.12); stem.rotation.set(Math.cos(a) * tilt, 0, -Math.sin(a) * tilt); stem.castShadow = true; plant.add(stem);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), leafMat);
      leaf.scale.set(0.55, 1.25, 0.22);
      leaf.position.set(Math.sin(a) * (0.12 + len * 0.42), 0.45 + len * 0.8, Math.cos(a) * (0.12 + len * 0.42));
      leaf.rotation.set(Math.cos(a) * tilt * 0.9, a, -Math.sin(a) * tilt * 0.9); leaf.castShadow = true; plant.add(leaf);
    }
    plant.position.set(5.95, 0, 4.55);
    scene.add(plant);
    propRefs.plant = plant;
  }

  // ── 南墙：门与门框、EXIT、开关 ──────────────────────
  {
    const dg = new THREE.Group();
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x1c3530, roughness: 0.62 });
    const door = RBOX(1.22, 2.6, 0.085, doorMat, 0.02); door.position.set(0, 0, 0.02); door.castShadow = true; dg.add(door);
    // 门板凹槽
    for (const [px, py, pw, ph] of [[-0.27, 0.63, 0.42, 0.9], [0.27, 0.63, 0.42, 0.9], [-0.27, -0.48, 0.42, 0.9], [0.27, -0.48, 0.42, 0.9]]) {
      const pn = BOX(pw, ph, 0.02, new THREE.MeshStandardMaterial({ color: 0x162c28, roughness: 0.6 })); pn.position.set(px, py, 0.07); dg.add(pn);
      const trim = BOX(pw + 0.06, ph + 0.06, 0.012, new THREE.MeshStandardMaterial({ color: 0x25443d, roughness: 0.55 })); trim.position.set(px, py, 0.065); dg.add(trim);
    }
    // 门框
    const jambL = BOX(0.14, 2.8, 0.18, woodDark); jambL.position.set(-0.7, 0, 0.03); dg.add(jambL);
    const jambR = BOX(0.14, 2.8, 0.18, woodDark); jambR.position.set(0.7, 0, 0.03); dg.add(jambR);
    const lintel = BOX(1.54, 0.16, 0.2, woodDark); lintel.position.set(0, 1.42, 0.03); dg.add(lintel);
    // 门把手
    const knobPlate = BOX(0.08, 0.26, 0.02, brass); knobPlate.position.set(0.46, -0.05, 0.08); dg.add(knobPlate);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), brass); knob.position.set(0.46, -0.05, 0.13); dg.add(knob);
    const knob2 = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), brass); knob2.position.set(0.46, -0.2, 0.11); dg.add(knob2);
    // EXIT 灯牌
    const exitTex = ctex(400, 130, (g, w, h) => { g.fillStyle = '#07140c'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(90,240,150,0.65)'; g.lineWidth = 4; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = '#7df0a6'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 74px ${FONT_SERIF}`; g.fillText('E X I T', w / 2, h / 2 + 2); });
    const exitSign = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.28), new THREE.MeshBasicMaterial({ map: exitTex, toneMapped: false }));
    exitSign.position.set(0, 1.76, 0.06); dg.add(exitSign);
    // 门垫
    const matTex = ctex(256, 160, (g, w, h) => { g.fillStyle = '#3a2a1f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#5c4630'; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = '#d6bf94'; g.textAlign = 'center'; g.font = `600 34px ${FONT_SERIF}`; g.fillText('WELCOME', w / 2, 62); g.font = `400 22px ${FONT_CJK}`; g.fillText('夜 行 大 厅', w / 2, 104); });
    const doormat = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.85), new THREE.MeshStandardMaterial({ map: matTex, roughness: 1 }));
    doormat.rotation.x = -Math.PI / 2; doormat.position.set(0, 0.015, 0.62); dg.add(doormat);
    // 命中盒（只覆盖门）
    const dhit = BOX(1.3, 2.65, 0.35, hitMat); dhit.position.set(0, 0, 0.08); dg.add(dhit);
    dg.position.set(0, 1.32, WALL_Z - 0.02);
    dg.rotation.y = Math.PI;
    scene.add(dg);
    register(dg, { id: 'door', type: 'door', prompt: '推开门看看', marker: [0, 2.9, 5.15] });

    // 开关
    const sg = new THREE.Group();
    const plate = RBOX(0.15, 0.22, 0.02, cream, 0.01); plate.position.set(0, 0, 0.012); sg.add(plate);
    const rocker = BOX(0.055, 0.095, 0.03, new THREE.MeshStandardMaterial({ color: 0xb9a888, roughness: 0.5 })); rocker.position.set(0, 0, 0.03); sg.add(rocker);
    const shit = BOX(0.42, 0.46, 0.12, hitMat); shit.position.set(0, 0, 0.03); sg.add(shit);
    sg.position.set(1.18, 1.36, WALL_Z - 0.035);
    sg.rotation.y = Math.PI;
    scene.add(sg);
    register(sg, { id: 'lights', type: 'lights', prompt: '按一下开关', marker: [1.18, 1.78, 5.18] });
  }

  // ── 可移动陈设：基准位置 + 配置应用 ───────────────────
  const propState = {};
  for (const id of SCENE_PROP_IDS) {
    const o = propRefs[id];
    if (!o) continue;
    propState[id] = { obj: o, bx: o.position.x, bz: o.position.z, bry: o.rotation.y, bs: o.scale.x };
  }
  markers.forEach((m) => { m.bx = m.sprite.position.x; m.bz = m.sprite.position.z; });
  const PROP_COLLIDERS = {
    sofa: { hx: 1.5, hz: 0.55 },
    table: { hx: 0.8, hz: 0.45 },
    record: { hx: 1.07, hz: 0.32 },
    lamp: { circle: 0.34 },
    plant: { circle: 0.55 },
    rug: null,
  };
  const candleHalo = halos.find((h) => h.kind === 'candle');
  function applyProps() {
    for (const id of SCENE_PROP_IDS) {
      const st = propState[id]; if (!st) continue;
      const p = sceneCfg.props[id];
      st.obj.position.x = st.bx + p.x;
      st.obj.position.z = st.bz + p.z;
      if (id !== 'rug') st.obj.rotation.y = st.bry + p.ry;
      st.obj.scale.setScalar(st.bs * p.s);
    }
    // 唱片的交互标记跟着边柜走
    const m = markers.find((x) => x.id === 'record');
    if (m) { const p = sceneCfg.props.record; m.sprite.position.x = m.bx + p.x; m.sprite.position.z = m.bz + p.z; }
    // 随陈设移动的灯光
    for (const pl of propLights) { const p = sceneCfg.props[pl.prop]; pl.light.position.x = pl.bx + p.x; pl.light.position.z = pl.bz + p.z; }
    if (candleHalo) { const p = sceneCfg.props.table; candleHalo.sprite.position.x = 0 + p.x; candleHalo.sprite.position.z = 0.44 + p.z; }
  }

  // ── 装饰物：可自由添加的海克斯陈设 ──────────────────────
  const decorLayer = new THREE.Group(); decorLayer.name = 'decor-layer'; scene.add(decorLayer);
  const decorAnimated = [];
  function decorHalo(group, color, y, scale, opacity) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture, color: new THREE.Color(color), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    sp.position.y = y; sp.scale.set(scale, scale, 1); sp.renderOrder = 2; group.add(sp); return sp;
  }
  function buildDecor(item, idx) {
    const g = new THREE.Group();
    const moonC = sceneCfg.colors.moon, candleC = sceneCfg.colors.candle;
    if (item.type === 'crystal') {
      const mat = new THREE.MeshStandardMaterial({ color: 0x9fe9ff, emissive: moonC, emissiveIntensity: 1.8, roughness: 0.12, metalness: 0.15, flatShading: true });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 0.07, 20), brass); base.position.y = 0.035; g.add(base);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.02, 8, 26), brass); ring.rotation.x = Math.PI / 2; ring.position.y = 0.1; g.add(ring);
      const cs = [];
      const addC = (x, y, z, r, h, rz) => { const c = new THREE.Mesh(new THREE.OctahedronGeometry(r, 0), mat); c.position.set(x, y, z); c.scale.set(0.8, h, 0.8); c.rotation.z = rz || 0; g.add(c); cs.push(c); };
      addC(0, 0.46, 0, 0.12, 1.7, 0); addC(0.2, 0.37, 0.05, 0.06, 1.6, -0.3); addC(-0.17, 0.34, -0.06, 0.055, 1.5, 0.35);
      const light = new THREE.PointLight(moonC, 2.6, 3.6, 2); light.position.y = 0.46; g.add(light);
      decorHalo(g, moonC, 0.44, 1.25, 0.34);
      decorAnimated.push({ obj: g, baseY: 0, phase: idx * 1.7, crystals: cs, light, baseIntensity: 2.6 });
    } else if (item.type === 'candles') {
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.025, 26), brass); dish.position.y = 0.02; g.add(dish);
      const wax = new THREE.MeshStandardMaterial({ color: 0xe9d8b6, roughness: 0.8, emissive: candleC, emissiveIntensity: 0.25 });
      const flame = new THREE.MeshBasicMaterial({ color: 0xffd58a, toneMapped: false });
      const r = rng(300 + idx * 17);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * 6.28 + r() * 0.5, rad = 0.1 + r() * 0.06, ch = 0.14 + r() * 0.16;
        const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
        const cy = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, ch, 12), wax); cy.position.set(x, 0.035 + ch / 2, z); g.add(cy);
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.06, 8), flame); fl.position.set(x, 0.035 + ch + 0.04, z); g.add(fl);
      }
      const light = new THREE.PointLight(candleC, 2.2, 2.8, 2); light.position.y = 0.42; g.add(light);
      decorHalo(g, candleC, 0.4, 0.95, 0.32);
      decorAnimated.push({ obj: g, baseY: 0, phase: idx * 2.1, light, baseIntensity: 2.2, flicker: true });
    } else if (item.type === 'books') {
      const cols = [0x5b3a2e, 0x2f4a52, 0x7a5a3a, 0x3d2c45, 0x314b45];
      const r = rng(500 + idx * 13);
      let y = 0;
      for (let i = 0; i < 4; i++) {
        const bw = 0.3 - i * 0.03 + r() * 0.05, bh = 0.045 + r() * 0.025;
        const b = BOX(bw, bh, 0.22 - i * 0.015, new THREE.MeshStandardMaterial({ color: cols[i % cols.length], roughness: 0.88 }));
        b.position.set((r() - 0.5) * 0.06, y + bh / 2, (r() - 0.5) * 0.04); b.rotation.y = (r() - 0.5) * 0.5; b.castShadow = true; g.add(b); y += bh;
      }
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.08, 14), cream); cup.position.set(0.23, 0.04, 0.05); g.add(cup);
    } else if (item.type === 'globe') {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.17, 0.035, 20), brass); st.position.y = 0.018; g.add(st);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.2, 10), brass); pole.position.y = 0.13; g.add(pole);
      const ax = new THREE.Group(); ax.position.y = 0.42;
      const sp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 22, 16), new THREE.MeshStandardMaterial({ color: 0x2e5a63, roughness: 0.8, flatShading: true })); sp.rotation.z = 0.3; ax.add(sp); g.add(ax);
      const mer = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.014, 8, 30), brass); mer.position.y = 0.42; mer.rotation.y = Math.PI / 2; mer.rotation.x = 0.35; g.add(mer);
      decorAnimated.push({ obj: g, baseY: 0, phase: idx * 1.3, spinObj: ax, spin: 0.12 });
    } else if (item.type === 'flowers') {
      const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.14, 0.36, 18), new THREE.MeshStandardMaterial({ color: 0x9c6b4a, roughness: 0.55, metalness: 0.1 })); vase.position.y = 0.18; g.add(vase);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.014, 6, 18), brass); ring.rotation.x = Math.PI / 2; ring.position.y = 0.355; g.add(ring);
      const r = rng(700 + idx * 11);
      const bloomCols = [0xd07a62, 0xe5d2a6, 0xb25c7e];
      for (let i = 0; i < 6; i++) {
        const a = r() * 6.28, len = 0.32 + r() * 0.22, lean = 0.25 + r() * 0.3;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, len, 6), new THREE.MeshStandardMaterial({ color: 0x3f6045, roughness: 0.9 }));
        stem.position.set(Math.cos(a) * lean * 0.18, 0.36 + len / 2, Math.sin(a) * lean * 0.18); stem.rotation.set(Math.sin(a) * lean, 0, -Math.cos(a) * lean); g.add(stem);
        const bud = new THREE.Mesh(new THREE.SphereGeometry(0.055 + r() * 0.025, 10, 8), new THREE.MeshStandardMaterial({ color: bloomCols[i % bloomCols.length], roughness: 0.8 })); bud.position.set(Math.cos(a) * lean * 0.42, 0.36 + len * 0.96, Math.sin(a) * lean * 0.42); g.add(bud);
      }
    }
    g.position.set(item.x, 0, item.z);
    g.rotation.y = item.ry;
    g.scale.setScalar(item.s || 1);
    return g;
  }
  function rebuildDecor() {
    for (const c of [...decorLayer.children]) {
      c.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      decorLayer.remove(c);
    }
    decorAnimated.length = 0;
    sceneCfg.decor.forEach((item, i) => decorLayer.add(buildDecor(item, i)));
  }

  // ── 南墙：两张复古招贴（皮城金 / 祖安霓虹）──────────────
  {
    const posterPiltover = ctex(512, 680, (g, w, h) => {
      g.fillStyle = '#0e2a2d'; g.fillRect(0, 0, w, h);
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,190,90,0.25)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.4)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      const cx = w / 2, cy = 250;
      for (let i = 0; i < 28; i++) { const a = (i / 28) * 6.28; g.strokeStyle = 'rgba(226,178,96,0.22)'; g.lineWidth = i % 2 ? 2 : 6; g.beginPath(); g.moveTo(cx + Math.cos(a) * 70, cy + Math.sin(a) * 70); g.lineTo(cx + Math.cos(a) * 320, cy + Math.sin(a) * 320); g.stroke(); }
      g.fillStyle = '#0e2a2d'; g.beginPath(); g.arc(cx, cy, 95, 0, 6.3); g.fill();
      g.strokeStyle = '#e2b260'; g.lineWidth = 7; g.beginPath(); g.arc(cx, cy, 95, 0, 6.3); g.stroke(); g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, 78, 0, 6.3); g.stroke();
      g.save(); g.translate(cx, cy); g.fillStyle = '#e2b260';
      for (let i = 0; i < 12; i++) { g.rotate(6.283 / 12); g.fillRect(-9, -100, 18, 22); }
      g.beginPath(); g.arc(0, 0, 62, 0, 6.3); g.fill(); g.fillStyle = '#0e2a2d'; g.beginPath(); g.arc(0, 0, 46, 0, 6.3); g.fill();
      g.fillStyle = '#e2b260'; g.font = `700 52px ${FONT_SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', 0, 4); g.restore();
      g.textAlign = 'center'; g.fillStyle = '#f0d8a8'; g.font = `700 82px ${FONT_SERIF}`; g.fillText('PILTOVER', cx, 418);
      g.fillStyle = '#e2b260'; g.font = `600 34px ${FONT_SERIF}`; g.fillText('PROGRESS DAY', cx, 476);
      g.fillStyle = 'rgba(240,216,168,0.8)'; g.font = `400 22px ${FONT_SERIF}`; g.fillText('THE CITY OF TOMORROW', cx, 522);
      g.strokeStyle = 'rgba(226,178,96,0.7)'; g.lineWidth = 4; g.strokeRect(18, 18, w - 36, h - 36); g.lineWidth = 1.5; g.strokeRect(30, 30, w - 60, h - 60);
      g.fillStyle = 'rgba(240,216,168,0.55)'; g.font = `400 18px ${FONT_SERIF}`; g.fillText('N I G H T   L O B B Y   ·   A R C H I V E   0 1', cx, 612);
    });
    const posterZaun = ctex(512, 680, (g, w, h) => {
      g.fillStyle = '#120c1f'; g.fillRect(0, 0, w, h);
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(80,200,160,0.2)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(180,60,160,0.25)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (const yy of [36, h - 72]) { g.save(); g.beginPath(); g.rect(30, yy, w - 60, 24); g.clip(); for (let x = -30; x < w; x += 34) { g.fillStyle = 'rgba(122,230,180,0.75)'; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + 14, yy); g.lineTo(x + 30, yy + 24); g.lineTo(x + 16, yy + 24); g.fill(); } g.restore(); }
      g.save(); g.translate(w / 2, 330);
      g.shadowColor = 'rgba(120,240,180,0.8)'; g.shadowBlur = 28; g.strokeStyle = '#8ef0b8'; g.lineWidth = 8; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(-22, -130); g.lineTo(22, -130); g.lineTo(22, -40); g.lineTo(78, 70); g.quadraticCurveTo(96, 110, 52, 110); g.lineTo(-52, 110); g.quadraticCurveTo(-96, 110, -78, 70); g.lineTo(-22, -40); g.closePath(); g.stroke();
      g.shadowBlur = 0; g.fillStyle = 'rgba(110,230,170,0.3)'; g.beginPath(); g.moveTo(-48, 40); g.lineTo(48, 40); g.lineTo(72, 100); g.quadraticCurveTo(86, 118, 48, 118); g.lineTo(-48, 118); g.quadraticCurveTo(-86, 118, -72, 100); g.closePath(); g.fill();
      g.shadowColor = 'rgba(120,240,180,0.8)'; g.shadowBlur = 16; g.strokeStyle = '#aef5c8'; g.lineWidth = 4;
      for (const [bx, by, r] of [[-22, 20, 10], [12, 56, 7], [-6, 78, 12], [30, -10, 6]]) { g.beginPath(); g.arc(bx, by, r, 0, 6.3); g.stroke(); }
      g.restore();
      g.textAlign = 'center'; g.shadowColor = 'rgba(255,90,200,0.85)'; g.shadowBlur = 24; g.fillStyle = '#ff7fd0'; g.font = `700 108px ${FONT_SERIF}`; g.fillText('ZAUN', w / 2, 520); g.shadowBlur = 0;
      g.fillStyle = 'rgba(142,240,184,0.9)'; g.font = `600 30px ${FONT_SERIF}`; g.fillText('THE UNDERCITY', w / 2, 566);
      g.fillStyle = 'rgba(240,216,168,0.7)'; g.font = `400 20px ${FONT_SERIF}`; g.fillText('B R E A T H E   T H E   N I G H T', w / 2, 606);
      g.strokeStyle = 'rgba(142,240,184,0.6)'; g.lineWidth = 3; g.strokeRect(20, 20, w - 40, h - 40);
    });
    const placePoster = (tex, x) => {
      const g = new THREE.Group();
      const frame = RBOX(1.34, 1.82, 0.06, woodDark, 0.02); g.add(frame);
      const liner = BOX(1.19, 1.67, 0.012, brass); liner.position.z = 0.034; g.add(liner);
      const art = new THREE.Mesh(new THREE.PlaneGeometry(1.13, 1.6), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.86, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.2 }));
      art.position.z = 0.044; g.add(art);
      g.position.set(x, 2.62, WALL_Z - 0.04); g.rotation.y = Math.PI; scene.add(g);
    };
    placePoster(posterPiltover, -4.55);
    placePoster(posterZaun, 4.55);
  }

  // ── 黄铜蒸汽管与阀门（工业装饰线）──────────────────────
  {
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x7a4a2c, roughness: 0.42, metalness: 0.8 });
    extraMetalMats.push(pipeMat);
    for (const [x1, x2] of [[-6.86, -2.35], [3.35, 6.86]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, x2 - x1, 12), pipeMat); p.rotation.z = Math.PI / 2; p.position.set((x1 + x2) / 2, 4.3, -5.32); scene.add(p);
    }
    for (const px of [-5.6, -3.6, 3.9, 5.4, 6.5]) { const fl = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.02, 8, 20), pipeMat); fl.rotation.y = Math.PI / 2; fl.position.set(px, 4.3, -5.32); scene.add(fl); }
    for (const px of [-6.86, 6.86]) {
      const pv = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.3, 12), pipeMat); pv.position.set(px, 2.15, -5.32); scene.add(pv);
      const el = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), pipeMat); el.position.set(px, 4.3, -5.32); scene.add(el);
    }
    // 阀门手轮
    const vx = -4.6, vy = 4.3, vz = -5.26;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.18, 8), pipeMat); stem.rotation.x = Math.PI / 2; stem.position.set(vx, vy, vz + 0.04); scene.add(stem);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 8, 24), pipeMat); wheel.position.set(vx, vy, vz + 0.13); scene.add(wheel);
    for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), pipeMat); sp.rotation.z = i * Math.PI / 3; sp.position.set(vx, vy, vz + 0.13); scene.add(sp); }
  }

  // ── 尘埃粒子 ─────────────────────────────────────────
  const dust = (() => {
    const N = 190; const arr = new Float32Array(N * 3); const rand = rng(61);
    for (let i = 0; i < N; i++) { arr[i * 3] = -6.5 + rand() * 13; arr[i * 3 + 1] = 0.3 + rand() * 4; arr[i * 3 + 2] = -5.1 + rand() * 10.2; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    // 圆形柔光贴图（避免无贴图时粒子呈灰白小方块）
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    const cg = cv.getContext('2d');
    const grd = cg.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,236,204,1)'); grd.addColorStop(0.35, 'rgba(255,224,178,0.55)'); grd.addColorStop(1, 'rgba(255,220,170,0)');
    cg.fillStyle = grd; cg.fillRect(0, 0, 32, 32);
    const sprite = new THREE.CanvasTexture(cv);
    const mat = new THREE.PointsMaterial({ color: 0xffd9a5, map: sprite, size: 0.02, transparent: true, opacity: 0.36, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    const pts = new THREE.Points(geo, mat); scene.add(pts); return pts;
  })();

  // ── 碰撞体 ───────────────────────────────────────────
  const boxes = [
    { minX: -5.25, maxX: -3.55, minZ: -5.5, maxZ: -4.85 }, // 边桌
    { minX: 6.3, maxX: 7, minZ: -4.2, maxZ: -1.1 },      // 电视柜
    { minX: -7, maxX: -6.45, minZ: -4.15, maxZ: -1.85 }  // 书架
  ];
  const circles = [];
  const PLAYER_R = 0.32;
  function collides(x, z) {
    if (x < -WALL_X + 0.55 || x > WALL_X - 0.55 || z < -WALL_Z + 0.55 || z > WALL_Z - 0.55) return true;
    for (const b of boxes) {
      if (x > b.minX - PLAYER_R && x < b.maxX + PLAYER_R && z > b.minZ - PLAYER_R && z < b.maxZ + PLAYER_R) return true;
    }
    for (const c of circles) { const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz < (c.r + PLAYER_R) * (c.r + PLAYER_R)) return true; }
    // 可移动陈设：按工坊里的当前摆放实时计算碰撞
    for (const id of SCENE_PROP_IDS) {
      const pm = PROP_COLLIDERS[id], st = propState[id];
      if (!pm || !st) continue;
      const p = sceneCfg.props[id];
      const px = st.bx + p.x, pz = st.bz + p.z;
      if (pm.circle) {
        const r = pm.circle * p.s + PLAYER_R, dx = x - px, dz = z - pz;
        if (dx * dx + dz * dz < r * r) return true;
      } else if (pm.hx) {
        const ry = st.bry + p.ry, c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
        const ex = (pm.hx * c + pm.hz * s) * p.s + PLAYER_R, ez = (pm.hx * s + pm.hz * c) * p.s + PLAYER_R;
        if (x > px - ex && x < px + ex && z > pz - ez && z < pz + ez) return true;
      }
    }
    return false;
  }

  // ── 动态状态 ─────────────────────────────────────────
  let lightsOn = true;
  let musicPlaying = false;
  let focusId = null;

  function applyLightState() {
    const on = sceneCfg.lights, k = sceneCfg.intensity;
    lightsOn = on;
    rigLights.forEach(({ light, base }) => { light.intensity = (on ? base : base * 0.34) * k; });
    rigEmissive.forEach(({ mat, base }) => { mat.emissiveIntensity = (on ? base : 0.1) * Math.sqrt(k); });
    // 窗外月光保留一点，不至于全黑
    windowLight.intensity = (on ? 11 : 8) * k;
  }

  function setLights(on) {
    sceneCfg.lights = !!on;
    applyLightState();
  }

  // 把工坊里的配色应用到材质、灯光和光晕
  function applyColors() {
    const c = sceneCfg.colors;
    rebuildWallTextures();
    brass.color.set(c.metal).lerp(new THREE.Color('#ffffff'), 0.06);
    for (const m of extraMetalMats) m.color.set(c.metal).multiplyScalar(0.72);
    velvetGreen.color.set(c.velvet);
    velvetDeep.color.set(c.velvetDeep);
    shadeMat.color.set(c.lamp).lerp(new THREE.Color('#4a3220'), 0.5);
    shadeMat.emissive.set(c.lamp);
    shadeGreen.color.set(c.velvet).multiplyScalar(0.65);
    shadeGreen.emissive.set(c.lamp);
    if (winTexMatRef) winTexMatRef.color.set(c.moon).lerp(new THREE.Color('#ffffff'), 0.45);
    for (const l of themeLights.lamp) l.color.set(c.lamp);
    for (const l of themeLights.moon) l.color.set(c.moon);
    for (const l of themeLights.candle) l.color.set(c.candle);
    for (const h of halos) {
      if (h.kind === 'moon') h.sprite.material.color.set(c.moon);
      else if (h.kind === 'candle') h.sprite.material.color.set(c.candle);
      else if (h.kind === 'lamp') h.sprite.material.color.set(c.lamp);
    }
  }

  function getSceneConfig() { return JSON.parse(JSON.stringify(sceneCfg)); }

  function applySceneConfig(raw) {
    sceneCfg = normalizeScene(raw);
    applyColors();
    applyProps();
    rebuildDecor();
    applyLightState();
    if (typeof hooks.onLook === 'function') hooks.onLook(sceneCfg.look);
    return getSceneConfig();
  }

  function setMusicPlaying(v) { musicPlaying = !!v; }

  function setFocus(id) {
    if (id === focusId) return;
    focusId = id;
    markers.forEach((m) => {
      const hot = m.id === id;
      m.sprite.material.opacity = hot ? 0.9 : 0.45;
      m.sprite.scale.setScalar(hot ? 0.26 : 0.18);
    });
  }

  const raycaster = new THREE.Raycaster();
  raycaster.far = 5.0;
  function pick(ray, maxDist) {
    // 兼容 main.js 传入的 Raycaster（rcCenter）或裸 Ray
    if (ray && ray.ray && ray.ray.origin) raycaster.set(ray.ray.origin, ray.ray.direction);
    else if (ray && ray.origin && ray.direction) raycaster.set(ray.origin, ray.direction);
    else return null;
    raycaster.far = maxDist || 5.0;
    const hits = raycaster.intersectObjects(hitables, true);
    if (!hits.length) return null;
    const hit = hits[0];
    let o = hit.object;
    while (o && !o.userData.interactId) o = o.parent;
    if (!o) return null;
    const id = o.userData.interactId;
    return interactables.find((e) => e.id === id) || null;
  }

  function update(dt, t) {
    const k = sceneCfg.intensity, on = sceneCfg.lights;
    // 烛光摇曳
    candleLight.intensity = (3.0 + Math.sin(t * 9.1) * 0.35 + Math.sin(t * 17.7) * 0.22 + Math.sin(t * 3.3) * 0.2) * k;
    // 唱片旋转
    if (recordDisc && musicPlaying) recordDisc.rotation.y -= dt * 2.6;
    // 尘埃
    dust.rotation.y += dt * 0.012;
    dust.material.opacity = 0.28 + Math.sin(t * 0.6) * 0.05;
    // 标记上下浮动
    markers.forEach((m) => { m.sprite.position.y = m.baseY + Math.sin(t * 1.8 + m.seed * 1.3) * 0.035; });
    // 电视冷光呼吸
    const tg = rigLights.find((l) => l.light === tvGlow);
    if (tg) tg.light.intensity = (on ? 1 : 0.6) * (tg.base + Math.sin(t * 2.3) * 0.8 + Math.sin(t * 7.1) * 0.3) * k;
    // 光晕呼吸
    for (const h of halos) {
      const hk = h.kind === 'tv' ? (on ? 1 : 0.6) : 1;
      h.sprite.material.opacity = h.baseOpacity * hk * (0.88 + Math.sin(t * 1.3 + h.baseOpacity * 40) * 0.12) * (0.8 + 0.2 * k);
    }
    // 装饰：海克斯水晶悬浮旋转、烛火明灭
    for (const d of decorAnimated) {
      d.obj.position.y = 0.01 + Math.sin(t * 1.1 + d.phase) * 0.015;
      if (d.spinObj) d.spinObj.rotation.y += dt * d.spin;
      if (d.crystals) {
        for (let i = 0; i < d.crystals.length; i++) {
          const c = d.crystals[i];
          c.rotation.y += dt * (0.35 + i * 0.2);
          c.position.y = (i === 0 ? 0.46 : i === 1 ? 0.37 : 0.34) + Math.sin(t * 1.6 + i * 2 + d.phase) * 0.02;
        }
      }
      if (d.light) {
        const fl = d.flicker ? (0.8 + 0.22 * Math.abs(Math.sin(t * 8.3 + d.phase)) + 0.1 * Math.sin(t * 13.7 + d.phase)) : (0.92 + 0.08 * Math.sin(t * 1.8 + d.phase));
        d.light.intensity = fl * d.baseIntensity * k * (on ? 1 : (d.flicker ? 1 : 0.55));
      }
    }
  }

  // 首次应用（default 配置）——必须在 return 之前
  applySceneConfig(sceneCfg);

  return {
    scene, interactables, pick, collides, update,
    setLights, setMusicPlaying, setFocus,
    getSceneConfig, applySceneConfig,
    get lightsOn() { return lightsOn; },
    bounds: { minX: -WALL_X + 0.55, maxX: WALL_X - 0.55, minZ: -WALL_Z + 0.55, maxZ: WALL_Z - 0.55 }
  };
}
