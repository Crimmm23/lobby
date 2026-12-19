// museum.js — 白厅：纯白美术馆里的 3DGS 展品
// 从大厅南墙的「天堂之门」走进来；馆内只有白色、光，和一件悬浮在白色展台上的记忆。
import * as THREE from 'three';
import { SparkRenderer, SplatMesh } from '@sparkjsdev/spark';

const HALF_X = 8.6;
const HALF_Z = 7.6;
const HEIGHT = 8.6;

// 3DGS 胸像：从 model.ply 里只保留「人」的连通簇（裁掉周围房间碎片），
// 导出 person.spz 时已烘焙好翻转（绕 X 180°）与 2.2 倍放大；这里再放大到约 2.8 倍并摆到台座中央。
const MODEL = {
  url: './assets/models/person.spz',
  scale: 1.2727,
  position: [-0.175, 2.159, 3.223],
};
const SRGB = THREE.SRGBColorSpace;

function texFrom(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  draw(g, w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = SRGB;
  tex.anisotropy = 4;
  return tex;
}

export async function createMuseum({ renderer, onProgress, modelBytes } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xffffff);

  // 先等字体就绪，墙上和展签上的字才不会是系统默认字体
  try {
    await Promise.all([
      document.fonts.load("500 78px 'Cormorant Garamond'"),
      document.fonts.load("italic 500 60px 'Cormorant Garamond'"),
      document.fonts.load("400 36px 'ZCOOL XiaoWei'"),
      document.fonts.load("400 30px 'Noto Serif SC'"),
    ]);
  } catch (e) { /* 字体加载失败也不影响进馆 */ }

  // ── 墙：从顶部的白过渡到底部极浅的暖灰，让空间有体积感 ──
  const wallTex = texFrom(64, 512, (g, w, h) => {
    const lg = g.createLinearGradient(0, 0, 0, h);
    lg.addColorStop(0, '#ffffff');
    lg.addColorStop(0.55, '#fcfbf9');
    lg.addColorStop(1, '#eae8e3');
    g.fillStyle = lg; g.fillRect(0, 0, w, h);
  });
  const wallMat = new THREE.MeshBasicMaterial({ map: wallTex, fog: false });
  function wall(w, h, x, y, z, ry) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
    m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m;
  }
  wall(HALF_X * 2, HEIGHT, 0, HEIGHT / 2, -HALF_Z, 0);            // 北墙，朝 +z
  wall(HALF_X * 2, HEIGHT, 0, HEIGHT / 2, HALF_Z, Math.PI);        // 南墙，朝 -z
  wall(HALF_Z * 2, HEIGHT, -HALF_X, HEIGHT / 2, 0, Math.PI / 2);   // 西墙，朝 +x
  wall(HALF_Z * 2, HEIGHT, HALF_X, HEIGHT / 2, 0, -Math.PI / 2);   // 东墙，朝 -x

  // 天花：纯白
  const ceil = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false })
  );
  ceil.rotation.x = Math.PI / 2; ceil.position.y = HEIGHT; scene.add(ceil);

  // ── 地面：中央最白，向四周极缓地变灰 ──
  const floorTex = texFrom(1024, 1024, (g, w, h) => {
    g.fillStyle = '#f4f2ee'; g.fillRect(0, 0, w, h);
    const rg = g.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * 0.62);
    rg.addColorStop(0, '#ffffff');
    rg.addColorStop(0.36, '#fdfcfa');
    rg.addColorStop(0.68, '#f1efeb');
    rg.addColorStop(1, '#e4e1dc');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
    // 极淡的大理石纹：只在你仔细看时才出现
    g.globalAlpha = 0.05; g.strokeStyle = '#b9b4aa'; g.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const y = h * (0.18 + i * 0.11) + Math.sin(x * 0.006 + i * 1.7) * 26 + Math.sin(x * 0.017 + i) * 9;
        if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  });
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2),
    new THREE.MeshBasicMaterial({ map: floorTex, fog: false })
  );
  floor.rotation.x = -Math.PI / 2; scene.add(floor);

  // 踢脚线：一条极浅的灰，交代墙与地的交线
  const trimMat = new THREE.MeshBasicMaterial({ color: 0xe5e2dc, fog: false });
  const bbN = new THREE.Mesh(new THREE.BoxGeometry(HALF_X * 2, 0.09, 0.07), trimMat); bbN.position.set(0, 0.045, -HALF_Z + 0.035);
  const bbS = bbN.clone(); bbS.position.z = HALF_Z - 0.035;
  const bbW = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, HALF_Z * 2), trimMat); bbW.position.set(-HALF_X + 0.035, 0.045, 0);
  const bbE = bbW.clone(); bbE.position.x = HALF_X - 0.035;
  bbN.renderOrder = 1; bbS.renderOrder = 1; bbW.renderOrder = 1; bbE.renderOrder = 1;
  scene.add(bbN, bbS, bbW, bbE);

  // ── 光：白色环境光 + 前方上方的白光，让展台有柔和的明暗 ──
  scene.add(new THREE.HemisphereLight(0xffffff, 0xdcd8d0, 2.1));
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(2.5, 9, 5.5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xf3f0ea, 0.8);
  rim.position.set(-3, 6, -6); scene.add(rim);

  // ── 展台：一个贴着地面的白色圆台 ──
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0xf6f4ef, roughness: 0.86, metalness: 0.0 });
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 3.12, 0.085, 72), plinthMat);
  plinth.position.set(0, 0.0425, -0.6); scene.add(plinth);
  const plinthRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.065, 0.012, 8, 96),
    new THREE.MeshBasicMaterial({ color: 0xd9d5ce, fog: false })
  );
  plinthRing.rotation.x = Math.PI / 2; plinthRing.position.set(0, 0.086, -0.6); scene.add(plinthRing);

  // 展台上再立一层小圆座，把胸像的腰部截口收进去
  const riser = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 1.38, 0.34, 64), plinthMat);
  riser.position.set(0, 0.085 + 0.17, -0.6); scene.add(riser);
  const contactTex = texFrom(256, 256, (g, w, h) => {
    const rg = g.createRadialGradient(w / 2, h / 2, w * 0.06, w / 2, h / 2, w * 0.5);
    rg.addColorStop(0, 'rgba(52, 48, 40, 0.42)'); rg.addColorStop(0.55, 'rgba(52, 48, 40, 0.16)'); rg.addColorStop(1, 'rgba(52, 48, 40, 0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  });
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 2.7),
    new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, fog: false })
  );
  contact.rotation.x = -Math.PI / 2; contact.position.set(0, 0.427, -0.6); contact.renderOrder = 1; scene.add(contact);

  // 展台周围的柔和落影
  const shadowTex = texFrom(512, 512, (g, w, h) => {
    const rg = g.createRadialGradient(w / 2, h / 2, w * 0.18, w / 2, h / 2, w * 0.5);
    rg.addColorStop(0, 'rgba(70, 66, 58, 0.22)');
    rg.addColorStop(0.55, 'rgba(70, 66, 58, 0.08)');
    rg.addColorStop(1, 'rgba(70, 66, 58, 0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  });
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(8.4, 8.0),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, fog: false })
  );
  shadow.rotation.x = -Math.PI / 2; shadow.position.set(0, 0.008, -0.6); scene.add(shadow);

  // ── 墙上标题：W H I T E   H A L L ──
  const titleTex = texFrom(1024, 320, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#d2cfc7';
    g.font = "500 84px 'Cormorant Garamond', Georgia, serif";
    g.fillText('W H I T E   H A L L', w / 2, 150);
    g.fillStyle = '#b9b5ab';
    g.font = "400 36px 'ZCOOL XiaoWei', 'Noto Serif SC', serif";
    g.fillText('白 厅 · 展 品 0 1', w / 2, 244);
  });
  const title = new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 1.5),
    new THREE.MeshBasicMaterial({ map: titleTex, transparent: true, depthWrite: false, fog: false })
  );
  title.position.set(0, 5.55, -HALF_Z + 0.035); title.renderOrder = 2; scene.add(title);

  // ── 入口：南墙上一扇很淡的拱门，回望时知道从哪儿来 ──
  const doorTex = texFrom(512, 900, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const glow = g.createRadialGradient(w / 2, h * 0.55, 16, w / 2, h * 0.55, w * 0.55);
    glow.addColorStop(0, 'rgba(255, 238, 205, 0.95)'); glow.addColorStop(1, 'rgba(255, 238, 205, 0)');
    g.fillStyle = glow; g.fillRect(0, 0, w, h);
    const x0 = w * 0.18, x1 = w * 0.82, top = h * 0.14, bottom = h * 0.96, r = (x1 - x0) / 2;
    g.beginPath();
    g.moveTo(x0, bottom); g.lineTo(x0, top + r); g.arc(w / 2, top + r, r, Math.PI, 0); g.lineTo(x1, bottom); g.closePath();
    g.fillStyle = 'rgba(242, 236, 223, 0.98)'; g.fill();
    g.lineWidth = 9; g.strokeStyle = '#b9b09e'; g.stroke();
    g.beginPath(); g.moveTo(w / 2, top + 70); g.lineTo(w / 2, bottom);
    g.lineWidth = 3; g.strokeStyle = 'rgba(140, 132, 118, 0.45)'; g.stroke();
    g.textAlign = 'center'; g.fillStyle = '#7f7767';
    g.font = "400 44px 'ZCOOL XiaoWei', serif";
    g.fillText('归 途', w / 2, top + r + 76);
    g.fillStyle = '#8e8778';
    g.font = "italic 400 26px 'Cormorant Garamond', serif";
    g.fillText('the way back', w / 2, top + r + 114);
  });
  const door = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 6.0),
    new THREE.MeshBasicMaterial({ map: doorTex, transparent: true, depthWrite: false, fog: false })
  );
  door.position.set(0, 3.0, HALF_Z - 0.045); door.rotation.y = Math.PI; door.renderOrder = 2; scene.add(door);

  // 展签（平放在展台前的地面上）
  const labelTex = texFrom(1024, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#8f8a80';
    g.font = "500 88px 'Cormorant Garamond', Georgia, serif";
    g.fillText('0 1', w / 2, 108);
    g.fillStyle = '#7d786e';
    g.font = "400 44px 'ZCOOL XiaoWei', 'Noto Serif SC', serif";
    g.fillText('未 命 名 的 人', w / 2, 180);
    g.fillStyle = '#a39d92';
    g.font = "italic 400 26px 'Cormorant Garamond', Georgia, serif";
    g.fillText('a digital being, remembered in light — 2026', w / 2, 232);
  });
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 0.575),
    new THREE.MeshBasicMaterial({ map: labelTex, transparent: true, depthWrite: false, fog: false })
  );
  label.rotation.x = -Math.PI / 2; label.position.set(0, 0.016, 3.45); label.renderOrder = 2; scene.add(label);

  // ── 3DGS 展品：从 model.ply 转换来的 model.spz ──
  const spark = new SparkRenderer({ renderer });
  scene.add(spark);
  let splat;
  try {
    const bytes = modelBytes ? await modelBytes : null;
    splat = bytes
      ? new SplatMesh({ fileBytes: bytes, fileName: 'person.spz' })
      : new SplatMesh({ url: MODEL.url, onProgress: (ev) => { try { if (onProgress) onProgress(ev); } catch (e) {} } });
  } catch (e) {
    console.warn('3DGS 预下载数据不可用，回退到 URL 加载', e);
    splat = new SplatMesh({ url: MODEL.url, onProgress: (ev) => { try { if (onProgress) onProgress(ev); } catch (e) {} } });
  }
  scene.add(splat);
  await splat.initialized;

  // 翻转与 2.2 倍缩放已经烘焙进 person.spz；这里再放大并把它摆到小圆座上（腰部截口埋进台面 4.5cm）
  splat.scale.setScalar(MODEL.scale);
  splat.position.set(MODEL.position[0], MODEL.position[1], MODEL.position[2]);

  // ── 碰撞：房间边界 + 圆形展台 ──
  const PED = { x: 0, z: -0.6, r: 3.05 };
  const PLAYER_R = 0.3;
  function collides(x, z) {
    const BX = HALF_X - 0.35, BZ = HALF_Z - 0.35;
    if (x < -BX || x > BX || z < -BZ || z > BZ) return true;
    if (Math.hypot(x - PED.x, z - PED.z) < PED.r + PLAYER_R) return true;
    return false;
  }

  function update() { /* 展品是静止的；留给以后加呼吸光效 */ }

  return {
    scene, collides, update, loaded: true, splat, spark,
    bounds: { minX: -HALF_X + 0.35, maxX: HALF_X - 0.35, minZ: -HALF_Z + 0.35, maxZ: HALF_Z - 0.35 },
  };
}
