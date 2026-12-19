// art.js — 程序生成的占位照片（纯 canvas，无外部图片依赖）
// 以后换成真实照片时，这个文件可以完全不管。
const TAU = Math.PI * 2;

function R(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function fillGrad(c, x0, y0, x1, y1, stops) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s) => g.addColorStop(s[0], s[1]));
  c.fillStyle = g;
  c.fillRect(x0, y0, x1 - x0, y1 - y0);
}

function glow(c, x, y, r, rgb, a = 1) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(0.4, `rgba(${rgb},${a * 0.45})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}

function disc(c, x, y, r, fill) {
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = fill; c.fill();
}

function grain(c, w, h, seed, amt = 0.055) {
  const img = c.getImageData(0, 0, w, h);
  const d = img.data;
  const rr = R(seed * 131 + 7);
  const k = 255 * amt * 2;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rr() - 0.5) * k;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  c.putImageData(img, 0, 0);
}

function vignette(c, w, h, a = 0.5) {
  const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.22, w / 2, h / 2, Math.hypot(w, h) * 0.58);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${a})`);
  c.fillStyle = g; c.fillRect(0, 0, w, h);
}

function stars(c, w, h, r, n, maxY = 0.6) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h * maxY, rad = r() < 0.12 ? 1.8 : 1.1;
    c.fillStyle = `rgba(255,255,255,${0.25 + r() * 0.6})`;
    c.beginPath(); c.arc(x, y, rad, 0, TAU); c.fill();
    if (r() < 0.06) glow(c, x, y, rad * 9, '255,240,210', 0.35);
  }
}

function birds(c, w, h, r, n = 5, area = [0.2, 0.15, 0.6, 0.25]) {
  c.save();
  c.strokeStyle = 'rgba(15,14,24,0.7)';
  c.lineWidth = Math.max(1.2, Math.min(w, h) * 0.003);
  c.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = w * (area[0] + r() * area[2]), y = h * (area[1] + r() * area[3]);
    const s = Math.min(w, h) * (0.014 + r() * 0.018);
    c.beginPath();
    c.moveTo(x - s, y);
    c.quadraticCurveTo(x - s * 0.4, y - s * 0.7, x, y);
    c.quadraticCurveTo(x + s * 0.4, y - s * 0.7, x + s, y);
    c.stroke();
  }
  c.restore();
}

const SCENES = {
  // ── 城市夜景 ─────────────────────────────────────────
  city(c, w, h, r, seed) {
    fillGrad(c, 0, 0, 0, h, [[0, '#050a1c'], [0.45, '#182a4a'], [0.72, '#79464b'], [0.85, '#2a1d2b'], [1, '#0a0c16']]);
    glow(c, w * 0.7, h * 0.2, h * 0.55, '255,210,160', 0.25);
    disc(c, w * 0.7, h * 0.2, h * 0.043, '#f4e6c4');
    stars(c, w, h, r, 60, 0.45);
    const farY = h * 0.64;
    c.fillStyle = '#14233e';
    for (let x = -8; x < w;) {
      const bw = w * (0.035 + r() * 0.06), bh = h * (0.05 + r() * 0.15);
      c.fillRect(x, farY - bh, bw, bh + h);
      x += bw + w * 0.004;
    }
    const nearY = h * 0.8;
    for (let x = -20; x < w;) {
      const bw = w * (0.06 + r() * 0.1), bh = h * (0.12 + r() * 0.28);
      c.fillStyle = r() > 0.5 ? '#0a1426' : '#0c162b';
      c.fillRect(x, nearY - bh, bw, bh + h);
      const cols = Math.floor(bw / 11), rows = Math.floor(bh / 13);
      for (let cx = 0; cx < cols; cx++) for (let cy = 0; cy < rows; cy++) {
        if (r() < 0.3) {
          c.fillStyle = r() < 0.25 ? '#bfe3ff' : r() < 0.55 ? '#ffd27a' : '#ffad60';
          c.globalAlpha = 0.45 + r() * 0.5;
          c.fillRect(x + 6 + cx * 11, nearY - bh + 7 + cy * 13, 4.5, 5.5);
          c.globalAlpha = 1;
        }
      }
      x += bw + w * 0.014;
    }
    glow(c, w * 0.5, h * 0.84, h * 0.28, '255,150,90', 0.22);
    c.fillStyle = '#05090f';
    c.beginPath();
    c.moveTo(0, h); c.lineTo(0, h * 0.93); c.lineTo(w * 0.27, h * 0.9);
    c.lineTo(w * 0.31, h * 0.86); c.lineTo(w * 0.39, h * 0.86);
    c.lineTo(w * 0.42, h * 0.92); c.lineTo(w, h * 0.95); c.lineTo(w, h); c.closePath(); c.fill();
    // 楼顶水塔
    c.fillRect(w * 0.065, h * 0.76, w * 0.018, h * 0.16);
    c.beginPath(); c.ellipse(w * 0.074, h * 0.745, w * 0.03, h * 0.045, 0, 0, TAU); c.fill();
    c.fillRect(w * 0.06, h * 0.79, w * 0.028, h * 0.012);
    grain(c, w, h, seed, 0.055); vignette(c, w, h, 0.5);
  },

  // ── 海上日落 ─────────────────────────────────────────
  sunset(c, w, h, r, seed) {
    fillGrad(c, 0, 0, 0, h, [[0, '#211e4b'], [0.32, '#703f68'], [0.58, '#d66f55'], [0.72, '#f8a866'], [0.78, '#ffd493']]);
    glow(c, w * 0.58, h * 0.66, h * 0.6, '255,190,120', 0.5);
    // 云
    for (let i = 0; i < 7; i++) {
      c.fillStyle = `rgba(55,32,72,${0.18 + r() * 0.18})`;
      c.beginPath();
      c.ellipse(w * r(), h * (0.18 + r() * 0.32), w * (0.1 + r() * 0.22), h * (0.012 + r() * 0.02), 0, 0, TAU); c.fill();
    }
    disc(c, w * 0.58, h * 0.645, h * 0.11, '#ffe6b4');
    glow(c, w * 0.58, h * 0.645, h * 0.22, '255,230,180', 0.5);
    const seaY = h * 0.64;
    fillGrad(c, 0, seaY, 0, h, [[0, '#c17358'], [0.22, '#6d3b56'], [0.6, '#252c4e'], [1, '#101a31']]);
    // 太阳倒影
    for (let i = 0; i < 34; i++) {
      const y = seaY + i * (h * 0.011);
      const ww = w * (0.1 - i * 0.0022) + r() * w * 0.025;
      c.fillStyle = `rgba(255,221,160,${Math.max(0, 0.55 - i * 0.014)})`;
      c.fillRect(w * 0.58 - ww / 2 + (r() - 0.5) * w * 0.02, y, ww, Math.max(1.4, h * 0.003));
    }
    for (let i = 0; i < 16; i++) {
      c.strokeStyle = 'rgba(255,255,255,0.06)';
      c.lineWidth = 1.4;
      const y = seaY + h * (0.08 + r() * 0.32);
      c.beginPath(); c.moveTo(w * r() * 0.3, y); c.lineTo(w * (0.3 + r() * 0.7), y + 2); c.stroke();
    }
    // 左前景礁石
    c.fillStyle = '#150f1d';
    c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * 0.76);
    c.quadraticCurveTo(w * 0.14, h * 0.77, w * 0.22, h * 0.88);
    c.quadraticCurveTo(w * 0.3, h * 0.95, w * 0.34, h); c.closePath(); c.fill();
    birds(c, w, h, r, 5, [0.15, 0.2, 0.4, 0.22]);
    grain(c, w, h, seed, 0.05); vignette(c, w, h, 0.45);
  },

  // ── 山路 ─────────────────────────────────────────────
  mountain(c, w, h, r, seed) {
    fillGrad(c, 0, 0, 0, h, [[0, '#172b4c'], [0.4, '#557996'], [0.68, '#d3a98d'], [0.82, '#f1c9a0'], [1, '#3c4a5a']]);
    glow(c, w * 0.72, h * 0.35, h * 0.45, '255,205,150', 0.42);
    disc(c, w * 0.72, h * 0.35, h * 0.04, '#ffe0b0');
    stars(c, w, h, r, 20, 0.3);
    const layers = [
      { y: 0.5, amp: 0.11, col: '#5d7891' },
      { y: 0.6, amp: 0.13, col: '#3a566f' },
      { y: 0.71, amp: 0.12, col: '#21384d' },
      { y: 0.84, amp: 0.1, col: '#0e1d2b' }
    ];
    layers.forEach((L, li) => {
      c.beginPath(); c.moveTo(0, h);
      const phase = r() * TAU;
      let x = 0;
      while (x <= w + 4) {
        const peak = Math.abs(Math.sin(x * 0.007 + phase)) * h * L.amp;
        const jag = (r() - 0.5) * h * L.amp * 0.35;
        c.lineTo(x, h * L.y - peak + jag);
        x += w * 0.045;
      }
      c.lineTo(w, h); c.closePath(); c.fillStyle = L.col; c.fill();
      if (li < 2) { // 山脊薄雾
        const g = c.createLinearGradient(0, h * L.y, 0, h * (L.y + 0.1));
        g.addColorStop(0, 'rgba(240,220,210,0)'); g.addColorStop(1, 'rgba(240,210,190,0.12)');
        c.fillStyle = g; c.fillRect(0, h * L.y, w, h * 0.12);
      }
    });
    // 前景松树剪影
    c.fillStyle = '#08121c';
    for (let i = 0; i < 8; i++) {
      const bx = w * (i < 4 ? r() * 0.22 : 0.78 + r() * 0.22), by = h;
      const th = h * (0.18 + r() * 0.2), tw = th * 0.3;
      for (let k = 0; k < 4; k++) {
        const ty = by - th + k * th * 0.2, ww = tw * (0.35 + k * 0.25);
        c.beginPath(); c.moveTo(bx, ty); c.lineTo(bx - ww, ty + th * 0.32); c.lineTo(bx + ww, ty + th * 0.32); c.closePath(); c.fill();
      }
    }
    birds(c, w, h, r, 4, [0.3, 0.25, 0.4, 0.18]);
    grain(c, w, h, seed, 0.055); vignette(c, w, h, 0.42);
  },

  // ── 雨窗 ─────────────────────────────────────────────
  rain(c, w, h, r, seed) {
    fillGrad(c, 0, 0, 0, h, [[0, '#06121b'], [0.5, '#122733'], [1, '#091319']]);
    const cols = ['255,176,96', '255,228,180', '226,96,86', '108,204,200', '134,164,255', '255,150,90'];
    for (let i = 0; i < 26; i++) {
      const x = r() * w, y = h * (0.35 + r() * 0.38), rad = h * (0.025 + r() * 0.09);
      const col = cols[Math.floor(r() * cols.length)];
      glow(c, x, y, rad * 2.2, col, 0.5);
      c.fillStyle = `rgba(${col},0.45)`;
      c.beginPath(); c.arc(x, y, rad * 0.3, 0, TAU); c.fill();
    }
    // 灯光在湿玻璃上的竖向拖影
    for (let i = 0; i < 18; i++) {
      const x = r() * w, y = h * (0.6 + r() * 0.12), ww = w * (0.008 + r() * 0.024), hh = h * (0.12 + r() * 0.18);
      const col = cols[Math.floor(r() * cols.length)];
      const g = c.createLinearGradient(0, y, 0, y + hh);
      g.addColorStop(0, `rgba(${col},0.16)`); g.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = g; c.fillRect(x, y, ww, hh);
    }
    // 窗框与窗棂
    c.fillStyle = '#040b10';
    c.fillRect(w * 0.0, 0, w * 0.06, h); c.fillRect(w * 0.94, 0, w * 0.06, h);
    c.fillRect(0, 0, w, h * 0.035); c.fillRect(0, h * 0.965, w, h * 0.035);
    c.fillRect(w * 0.46, 0, w * 0.025, h); c.fillRect(0, h * 0.44, w, h * 0.02);
    // 雨珠
    for (let i = 0; i < 70; i++) {
      const x = w * (0.07 + r() * 0.86), y = h * (0.06 + r() * 0.9), rad = 1.5 + r() * 3.4;
      c.strokeStyle = 'rgba(205,230,255,0.28)'; c.lineWidth = 1;
      c.beginPath(); c.ellipse(x, y, rad * 0.7, rad, 0, 0, TAU); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.14)';
      c.beginPath(); c.arc(x - rad * 0.2, y - rad * 0.3, rad * 0.25, 0, TAU); c.fill();
      if (r() < 0.4) { c.strokeStyle = 'rgba(200,230,255,0.10)'; c.beginPath(); c.moveTo(x, y + rad); c.lineTo(x + (r() - 0.5) * 6, y + rad + 18 + r() * 40); c.stroke(); }
    }
    // 斜雨
    c.strokeStyle = 'rgba(200,225,255,0.08)'; c.lineWidth = 1;
    for (let i = 0; i < 60; i++) {
      const x = r() * w, y = r() * h, len = 14 + r() * 30;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x - len * 0.25, y + len); c.stroke();
    }
    grain(c, w, h, seed, 0.05); vignette(c, w, h, 0.5);
  },

  // ── 书桌一角 ─────────────────────────────────────────
  desk(c, w, h, r, seed) {
    fillGrad(c, 0, 0, 0, h, [[0, '#140e0c'], [0.5, '#261811'], [1, '#0c0807']]);
    glow(c, w * 0.22, h * 0.22, h * 0.75, '255,170,90', 0.5);
    // 台灯灯罩
    c.fillStyle = '#0a0807';
    c.beginPath(); c.moveTo(w * 0.04, 0); c.lineTo(w * 0.36, 0); c.lineTo(w * 0.44, h * 0.23);
    c.lineTo(w * 0.2, h * 0.3); c.closePath(); c.fill();
    c.fillStyle = '#d89955'; c.beginPath(); c.ellipse(w * 0.32, h * 0.265, w * 0.12, h * 0.035, -0.2, 0, TAU); c.fill();
    c.fillStyle = '#14100e';
    c.fillRect(w * 0.44, h * 0.14, w * 0.02, h * 0.55);
    c.fillRect(w * 0.39, h * 0.68, w * 0.12, h * 0.025);
    // 桌面
    fillGrad(c, 0, h * 0.63, 0, h, [[0, '#3d2a1f'], [0.4, '#2c1d15'], [1, '#150e0b']]);
    c.fillStyle = 'rgba(255,220,170,0.05)'; c.fillRect(0, h * 0.63, w, 2);
    // 打开的书
    c.save();
    c.translate(w * 0.5, h * 0.73); c.rotate(-0.07);
    c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 24;
    c.fillStyle = '#e7d7b8'; c.fillRect(-w * 0.17, -h * 0.105, w * 0.34, h * 0.195);
    c.shadowBlur = 0;
    c.fillStyle = '#d4c19f'; c.fillRect(-w * 0.155, -h * 0.09, w * 0.15, h * 0.165);
    c.fillStyle = '#eee0c6'; c.fillRect(w * 0.005, -h * 0.09, w * 0.15, h * 0.165);
    c.strokeStyle = 'rgba(80,55,35,0.45)'; c.lineWidth = 1.3;
    for (let i = 0; i < 8; i++) {
      c.beginPath();
      c.moveTo(-w * 0.14, -h * 0.07 + i * h * 0.017);
      c.lineTo(-w * 0.015, -h * 0.07 + i * h * 0.017);
      c.moveTo(w * 0.02, -h * 0.07 + i * h * 0.017);
      c.lineTo(w * 0.14, -h * 0.07 + i * h * 0.017);
      c.stroke();
    }
    c.restore();
    // 马克杯
    c.fillStyle = '#cdbb9a'; c.beginPath(); c.ellipse(w * 0.83, h * 0.73, w * 0.06, h * 0.024, 0, 0, TAU); c.fill();
    c.fillStyle = '#b8a483'; c.fillRect(w * 0.77, h * 0.73, w * 0.12, h * 0.1);
    c.beginPath(); c.ellipse(w * 0.83, h * 0.83, w * 0.06, h * 0.024, 0, 0, TAU); c.fill();
    c.strokeStyle = '#b8a483'; c.lineWidth = Math.max(4, w * 0.012);
    c.beginPath(); c.arc(w * 0.895, h * 0.78, w * 0.034, -1.25, 1.25); c.stroke();
    c.fillStyle = '#24150f'; c.beginPath(); c.ellipse(w * 0.83, h * 0.73, w * 0.052, h * 0.02, 0, 0, TAU); c.fill();
    // 热气
    c.strokeStyle = 'rgba(255,240,220,0.14)'; c.lineWidth = 2;
    for (let k = 0; k < 3; k++) {
      c.beginPath();
      for (let y = 0; y < h * 0.22; y += 6) c.lineTo(w * (0.815 + k * 0.015) + Math.sin(y * 0.06 + k * 2) * 7, h * 0.7 - y);
      c.stroke();
    }
    // 散落的照片
    for (let i = 0; i < 4; i++) {
      c.save();
      c.translate(w * (0.08 + i * 0.065), h * (0.86 + (i % 2) * 0.035));
      c.rotate(-0.3 + i * 0.22);
      c.fillStyle = 'rgba(232,218,192,0.9)'; c.fillRect(0, 0, w * 0.065, h * 0.085);
      c.fillStyle = ['#516271', '#8a5c4b', '#3e5a52', '#6b596f'][i]; c.fillRect(w * 0.006, h * 0.007, w * 0.053, h * 0.06);
      c.restore();
    }
    grain(c, w, h, seed, 0.06); vignette(c, w, h, 0.5);
  },

  // ── 夏夜星空 ─────────────────────────────────────────
  stars(c, w, h, r, seed) {
    fillGrad(c, 0, 0, 0, h, [[0, '#020512'], [0.45, '#131336'], [0.75, '#352957'], [1, '#4c3558']]);
    // 银河
    c.save();
    c.translate(w * 0.5, h * 0.48); c.rotate(-0.52); c.scale(1, 0.28);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, w * 0.66);
    g.addColorStop(0, 'rgba(190,175,255,0.32)'); g.addColorStop(0.4, 'rgba(120,125,220,0.13)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, w * 0.66, 0, TAU); c.fill();
    c.restore();
    for (let i = 0; i < 260; i++) {
      const t = r();
      const x = w * (0.05 + 0.9 * t) + (r() - 0.5) * w * 0.1;
      const y = h * (0.72 - 0.48 * t) + (r() - 0.5) * h * 0.19;
      c.fillStyle = `rgba(235,230,255,${0.18 + r() * 0.65})`;
      c.beginPath(); c.arc(x, y, r() < 0.1 ? 1.9 : 0.9 + r() * 0.6, 0, TAU); c.fill();
    }
    stars(c, w, h, r, 180, 0.78);
    // 流星
    const sx = w * 0.68, sy = h * 0.12;
    const gr = c.createLinearGradient(sx, sy, sx - w * 0.16, sy + h * 0.1);
    gr.addColorStop(0, 'rgba(255,244,220,0.95)'); gr.addColorStop(1, 'rgba(255,244,220,0)');
    c.strokeStyle = gr; c.lineWidth = 2.2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx - w * 0.16, sy + h * 0.1); c.stroke();
    glow(c, sx, sy, h * 0.035, '255,245,225', 0.9);
    // 远山
    c.fillStyle = '#050711';
    c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * 0.83);
    c.quadraticCurveTo(w * 0.18, h * 0.76, w * 0.36, h * 0.85);
    c.quadraticCurveTo(w * 0.58, h * 0.93, w * 0.76, h * 0.82);
    c.quadraticCurveTo(w * 0.9, h * 0.78, w, h * 0.86); c.lineTo(w, h); c.closePath(); c.fill();
    // 小小的帐篷与篝火
    const fx = w * 0.44, fy = h * 0.9;
    glow(c, fx, fy, h * 0.14, '255,140,70', 0.55);
    c.fillStyle = '#0a0912';
    c.beginPath(); c.moveTo(fx - w * 0.055, fy); c.lineTo(fx - w * 0.02, fy - h * 0.075); c.lineTo(fx + w * 0.02, fy); c.closePath(); c.fill();
    c.fillStyle = '#ffb45e'; c.beginPath(); c.ellipse(fx + w * 0.03, fy - h * 0.012, w * 0.006, h * 0.015, 0, 0, TAU); c.fill();
    grain(c, w, h, seed, 0.045); vignette(c, w, h, 0.5);
  },

  // ── 黄昏铁轨 ─────────────────────────────────────────
  train(c, w, h, r, seed) {
    fillGrad(c, 0, 0, 0, h, [[0, '#1b2646'], [0.35, '#66506f'], [0.58, '#dc8864'], [0.7, '#ffc27b'], [0.76, '#564058'], [1, '#0d1118']]);
    glow(c, w * 0.5, h * 0.58, h * 0.5, '255,180,110', 0.45);
    disc(c, w * 0.5, h * 0.585, h * 0.065, '#ffe2ab');
    fillGrad(c, 0, h * 0.57, 0, h, [[0, '#3d2c33'], [0.35, '#211a22'], [1, '#090c11']]);
    // 枕木
    for (let i = 0; i < 26; i++) {
      const t = (i / 26) ** 2.1;
      const y = h * (0.575 + 0.425 * t);
      const half = w * (0.012 + 0.5 * t);
      c.strokeStyle = `rgba(7,9,12,${0.35 + t * 0.55})`;
      c.lineWidth = 1.5 + 7 * t;
      c.beginPath(); c.moveTo(w * 0.5 - half, y); c.lineTo(w * 0.5 + half, y); c.stroke();
    }
    // 铁轨
    c.strokeStyle = '#05070a'; c.lineWidth = 3.2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(w * 0.23, h); c.lineTo(w * 0.497, h * 0.575); c.moveTo(w * 0.77, h); c.lineTo(w * 0.503, h * 0.575); c.stroke();
    c.strokeStyle = 'rgba(255,180,110,0.22)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(w * 0.228, h); c.lineTo(w * 0.495, h * 0.575); c.stroke();
    // 电线杆
    for (let i = 0; i < 6; i++) {
      const t = i / 6;
      const x = w * (0.76 - 0.24 * t), top = h * (0.36 + 0.19 * t), bot = h * (0.6 + 0.36 * t);
      c.strokeStyle = '#080a0f'; c.lineWidth = 2 + 3 * t;
      c.beginPath(); c.moveTo(x, bot); c.lineTo(x, top); c.stroke();
      c.lineWidth = 1.6 + 2 * t;
      c.beginPath(); c.moveTo(x - w * (0.02 + 0.025 * t), top + h * 0.02); c.lineTo(x + w * (0.02 + 0.025 * t), top + h * 0.02); c.stroke();
    }
    // 电线
    c.strokeStyle = 'rgba(8,10,14,0.65)'; c.lineWidth = 1.3;
    for (let k = 0; k < 2; k++) {
      c.beginPath(); c.moveTo(w * 0.5, h * 0.55);
      c.bezierCurveTo(w * 0.6, h * (0.34 + k * 0.05), w * 0.72, h * (0.37 + k * 0.06), w * 0.94, h * (0.5 + k * 0.08));
      c.stroke();
    }
    // 野草
    c.strokeStyle = '#05070a'; c.lineWidth = 1.6;
    for (let i = 0; i < 50; i++) {
      const x = r() * w, base = h;
      if (Math.abs(x - w * 0.5) < w * 0.1) continue;
      const len = h * (0.05 + r() * 0.12);
      c.beginPath(); c.moveTo(x, base); c.lineTo(x + (r() - 0.5) * 20, base - len); c.stroke();
    }
    birds(c, w, h, r, 5, [0.2, 0.18, 0.5, 0.2]);
    grain(c, w, h, seed, 0.055); vignette(c, w, h, 0.45);
  },

  // ── 花店 ─────────────────────────────────────────────
  flowers(c, w, h, r, seed) {
    fillGrad(c, 0, 0, 0, h, [[0, '#0b1c18'], [0.6, '#16322a'], [1, '#081411']]);
    glow(c, w * 0.5, h * 0.25, w * 0.8, '255,225,180', 0.25);
    // 背景光斑
    for (let i = 0; i < 12; i++) glow(c, r() * w, r() * h * 0.6, w * (0.03 + r() * 0.07), '255,214,160', 0.25);
    const cols = ['#f5e8d2', '#e9b0a6', '#eac371', '#c65a5a', '#c5b1d8', '#f1c9a8'];
    const stems = [];
    for (let i = 0; i < 11; i++) {
      const fx = w * (0.18 + r() * 0.64), fy = h * (0.18 + r() * 0.4);
      const bx = w * (0.38 + r() * 0.24), by = h * 0.82;
      stems.push([bx, by, fx, fy, w * (0.22 + r() * 0.25)]);
    }
    // 花瓶
    c.fillStyle = '#0d201d';
    c.beginPath();
    c.moveTo(w * 0.38, h * 0.72);
    c.bezierCurveTo(w * 0.3, h * 0.8, w * 0.33, h * 0.95, w * 0.41, h);
    c.lineTo(w * 0.59, h);
    c.bezierCurveTo(w * 0.67, h * 0.95, w * 0.7, h * 0.8, w * 0.62, h * 0.72);
    c.closePath(); c.fill();
    c.strokeStyle = 'rgba(160,200,180,0.16)'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(w * 0.42, h * 0.78); c.quadraticCurveTo(w * 0.37, h * 0.9, w * 0.43, h * 0.98); c.stroke();
    // 茎和叶
    stems.forEach(([bx, by, fx, fy, bend], i) => {
      c.strokeStyle = '#2c5238'; c.lineWidth = Math.max(2.4, w * 0.006); c.lineCap = 'round';
      c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo((bx + fx) / 2 + bend, (by + fy) / 2, fx, fy); c.stroke();
      for (let k = 0; k < 2; k++) {
        const t = 0.35 + k * 0.25;
        const lx = bx + (fx - bx) * t + (k ? 1 : -1) * w * 0.035, ly = by + (fy - by) * t;
        c.save(); c.translate(lx, ly); c.rotate((k ? 0.7 : -0.7) + r() * 0.3);
        c.fillStyle = '#234a33';
        c.beginPath(); c.ellipse(w * 0.035, 0, w * 0.04, w * 0.014, 0, 0, TAU); c.fill();
        c.restore();
      }
    });
    // 花朵
    stems.forEach(([, , fx, fy], i) => {
      const col = cols[i % cols.length];
      const rad = w * (0.025 + r() * 0.022);
      glow(c, fx, fy, rad * 3, '255,225,190', 0.25);
      const petals = 7 + Math.floor(r() * 4);
      for (let p = 0; p < petals; p++) {
        const ang = (p / petals) * TAU + r() * 0.25;
        c.save(); c.translate(fx, fy); c.rotate(ang);
        c.fillStyle = col; c.globalAlpha = 0.88;
        c.beginPath(); c.ellipse(rad * 0.85, 0, rad * 0.62, rad * 0.36, 0, 0, TAU); c.fill();
        c.restore();
      }
      c.globalAlpha = 1;
      disc(c, fx, fy, rad * 0.32, '#d9a557');
    });
    grain(c, w, h, seed, 0.05); vignette(c, w, h, 0.5);
  },

  // ── 霓虹街 ───────────────────────────────────────────
  neon(c, w, h, r, seed) {
    fillGrad(c, 0, 0, 0, h, [[0, '#050611'], [0.55, '#0c1022'], [1, '#070810']]);
    glow(c, w * 0.2, h * 0.18, w * 0.55, '40,200,230', 0.25);
    glow(c, w * 0.82, h * 0.34, w * 0.55, '255,60,160', 0.22);
    // 远处的楼
    c.fillStyle = '#0c1224';
    for (let x = 0; x < w;) { const bw = w * (0.08 + r() * 0.12), bh = h * (0.2 + r() * 0.35); c.fillRect(x, h * 0.55 - bh, bw, bh); x += bw; }
    for (let i = 0; i < 45; i++) { c.fillStyle = r() < 0.5 ? 'rgba(255,200,130,0.5)' : 'rgba(120,220,240,0.4)'; c.fillRect(r() * w, h * (0.22 + r() * 0.33), 3 + r() * 4, 4 + r() * 4); }
    // 霓虹字：夜行
    c.save();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `700 ${Math.round(h * 0.15)}px "Microsoft YaHei", "SimHei", "SimSun", sans-serif`;
    const neonText = (txt, x, y, color, glowColor) => {
      c.save();
      c.shadowColor = glowColor; c.shadowBlur = Math.round(h * 0.045);
      c.strokeStyle = color; c.lineWidth = Math.max(2, h * 0.006);
      c.strokeText(txt, x, y);
      c.shadowBlur = Math.round(h * 0.012);
      c.fillStyle = 'rgba(255,255,255,0.85)'; c.fillText(txt, x, y);
      c.restore();
    };
    c.strokeStyle = 'rgba(90,220,240,0.75)'; c.lineWidth = 3;
    c.shadowColor = '#2fa6c8'; c.shadowBlur = 20;
    c.strokeRect(w * 0.08, h * 0.14, w * 0.21, h * 0.47);
    c.shadowBlur = 0;
    neonText('夜', w * 0.185, h * 0.265, '#58e4ff', '#33c7ef');
    neonText('行', w * 0.185, h * 0.445, '#58e4ff', '#33c7ef');
    c.save();
    c.strokeStyle = 'rgba(255,120,180,0.7)'; c.lineWidth = 2.4; c.shadowColor = '#ff3d8e'; c.shadowBlur = 22;
    c.strokeRect(w * 0.7, h * 0.2, w * 0.17, h * 0.2);
    c.restore();
    c.save();
    c.font = `700 ${Math.round(h * 0.085)}px Georgia, "Times New Roman", serif`;
    neonText('BAR', w * 0.785, h * 0.3, '#ff9ac2', '#ff3d8e');
    c.restore();
    // 湿路面
    fillGrad(c, 0, h * 0.68, 0, h, [[0, '#0c1020'], [0.3, '#080b16'], [1, '#05060c']]);
    c.fillStyle = 'rgba(255,210,235,0.04)'; c.fillRect(0, h * 0.69, w, 2);
    for (let i = 0; i < 22; i++) {
      const x = r() * w, y = h * (0.7 + r() * 0.28), ww = w * (0.01 + r() * 0.05), hh = h * (0.006 + r() * 0.02);
      c.fillStyle = ['rgba(88,228,255,0.12)', 'rgba(255,90,160,0.12)', 'rgba(255,180,100,0.1)'][i % 3];
      c.beginPath(); c.ellipse(x, y, ww, hh, 0, 0, TAU); c.fill();
    }
    // 霓虹倒影
    const reflGrad = c.createLinearGradient(0, h * 0.68, 0, h);
    reflGrad.addColorStop(0, 'rgba(88,228,255,0.2)'); reflGrad.addColorStop(0.5, 'rgba(88,228,255,0.04)'); reflGrad.addColorStop(1, 'rgba(88,228,255,0)');
    c.fillStyle = reflGrad; c.fillRect(w * 0.11, h * 0.68, w * 0.15, h * 0.32);
    const refl2 = c.createLinearGradient(0, h * 0.68, 0, h);
    refl2.addColorStop(0, 'rgba(255,80,160,0.18)'); refl2.addColorStop(0.6, 'rgba(255,80,160,0.03)'); refl2.addColorStop(1, 'rgba(255,80,160,0)');
    c.fillStyle = refl2; c.fillRect(w * 0.71, h * 0.68, w * 0.16, h * 0.32);
    // 雨丝
    c.strokeStyle = 'rgba(200,225,255,0.1)'; c.lineWidth = 1.1;
    for (let i = 0; i < 80; i++) { const x = r() * w, y = r() * h, len = 12 + r() * 26; c.beginPath(); c.moveTo(x, y); c.lineTo(x - len * 0.2, y + len); c.stroke(); }
    // 前景剪影（撑伞的人）
    c.fillStyle = '#03040a';
    c.beginPath(); c.arc(w * 0.55, h * 0.72, w * 0.04, Math.PI, TAU); c.fill();
    c.fillRect(w * 0.55 - w * 0.001, h * 0.72, w * 0.002, h * 0.17);
    c.beginPath(); c.ellipse(w * 0.56, h * 0.83, w * 0.026, h * 0.1, 0, 0, TAU); c.fill();
    grain(c, w, h, seed, 0.045); vignette(c, w, h, 0.5);
  },

  // ── 月升 ─────────────────────────────────────────────
  moon(c, w, h, r, seed) {
    fillGrad(c, 0, 0, 0, h, [[0, '#050a18'], [0.45, '#13233f'], [1, '#2c3854']]);
    stars(c, w, h, r, 110, 0.65);
    glow(c, w * 0.5, h * 0.4, h * 0.65, '245,225,190', 0.28);
    disc(c, w * 0.5, h * 0.4, h * 0.235, '#f2e4c4');
    c.save(); c.beginPath(); c.arc(w * 0.5, h * 0.4, h * 0.235, 0, TAU); c.clip();
    const shade = c.createRadialGradient(w * 0.42, h * 0.33, h * 0.05, w * 0.5, h * 0.4, h * 0.25);
    shade.addColorStop(0, 'rgba(255,250,235,0.55)'); shade.addColorStop(0.6, 'rgba(200,180,140,0.1)'); shade.addColorStop(1, 'rgba(70,60,45,0.35)');
    c.fillStyle = shade; c.fillRect(w * 0.25, h * 0.15, w * 0.5, h * 0.5);
    for (let i = 0; i < 12; i++) { c.fillStyle = `rgba(90,75,55,${0.05 + r() * 0.06})`; c.beginPath(); c.ellipse(w * (0.38 + r() * 0.24), h * (0.28 + r() * 0.24), h * (0.01 + r() * 0.035), h * (0.008 + r() * 0.024), r() * 3, 0, TAU); c.fill(); }
    c.restore();
    // 薄云
    for (let i = 0; i < 8; i++) {
      const cy = h * (0.42 + r() * 0.2);
      c.fillStyle = `rgba(16,26,46,${0.3 + r() * 0.3})`;
      c.beginPath(); c.ellipse(w * (0.15 + r() * 0.7), cy, w * (0.12 + r() * 0.2), h * (0.012 + r() * 0.022), 0, 0, TAU); c.fill();
    }
    // 山丘与小屋
    c.fillStyle = '#050812';
    c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * 0.82);
    c.quadraticCurveTo(w * 0.25, h * 0.72, w * 0.5, h * 0.84);
    c.quadraticCurveTo(w * 0.78, h * 0.94, w, h * 0.8); c.lineTo(w, h); c.closePath(); c.fill();
    c.fillStyle = '#060913';
    c.beginPath(); c.moveTo(w * 0.62, h * 0.88); c.lineTo(w * 0.62, h * 0.8); c.lineTo(w * 0.69, h * 0.74); c.lineTo(w * 0.77, h * 0.8); c.lineTo(w * 0.77, h * 0.88); c.closePath(); c.fill();
    c.fillStyle = '#f6c477'; c.fillRect(w * 0.685, h * 0.815, w * 0.022, h * 0.026);
    glow(c, w * 0.696, h * 0.828, h * 0.05, '255,190,110', 0.4);
    birds(c, w, h, r, 4, [0.15, 0.55, 0.6, 0.1]);
    grain(c, w, h, seed, 0.05); vignette(c, w, h, 0.5);
  },

  // ── 老唱片 ───────────────────────────────────────────
  vinyl(c, w, h, r, seed) {
    fillGrad(c, 0, 0, 0, h, [[0, '#2c1c15'], [0.5, '#1f130e'], [1, '#0b0706']]);
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = `rgba(255,215,170,${0.015 + r() * 0.035})`; c.lineWidth = 1 + r() * 3;
      const y = r() * h; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + (r() - 0.5) * 12); c.stroke();
    }
    glow(c, w * 0.46, h * 0.48, w * 0.55, '255,170,90', 0.3);
    const cx = w * 0.5, cy = h * 0.52, rad = Math.min(w, h) * 0.38;
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(cx + rad * 0.06, cy + rad * 0.09, rad * 1.04, rad, 0, 0, TAU); c.fill();
    disc(c, cx, cy, rad, '#09090b');
    for (let i = 0; i < 46; i++) {
      c.strokeStyle = `rgba(255,240,220,${0.02 + r() * 0.06})`; c.lineWidth = 1;
      c.beginPath(); c.arc(cx, cy, rad * (0.36 + i * 0.013), r() * TAU, r() * TAU + 1.6 + r() * 1.8); c.stroke();
    }
    c.save(); c.globalCompositeOperation = 'screen';
    c.strokeStyle = 'rgba(255,205,150,0.22)'; c.lineWidth = rad * 0.075; c.lineCap = 'round';
    c.beginPath(); c.arc(cx, cy, rad * 0.72, -2.35, -1.05); c.stroke();
    c.strokeStyle = 'rgba(150,200,230,0.08)'; c.lineWidth = rad * 0.045;
    c.beginPath(); c.arc(cx, cy, rad * 0.7, 0.85, 1.9); c.stroke();
    c.restore();
    disc(c, cx, cy, rad * 0.26, '#d8a25c');
    c.strokeStyle = 'rgba(30,18,10,0.45)'; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, rad * 0.2, 0, TAU); c.stroke();
    c.fillStyle = '#2a160e'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `700 ${Math.round(rad * 0.085)}px Georgia, serif`;
    c.fillText('MIDNIGHT', cx, cy - rad * 0.065);
    c.fillText('RADIO', cx, cy + rad * 0.055);
    c.font = `${Math.round(rad * 0.05)}px Georgia, serif`; c.fillText('· NIGHT SESSIONS ·', cx, cy + rad * 0.145);
    disc(c, cx, cy, rad * 0.026, '#0a0808');
    // 唱臂
    c.save(); c.strokeStyle = '#b7b3a8'; c.lineCap = 'round'; c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 16;
    c.lineWidth = rad * 0.035; c.beginPath(); c.moveTo(cx + rad * 1.22, cy - rad * 0.98); c.lineTo(cx + rad * 0.95, cy - rad * 0.98); c.lineTo(cx + rad * 0.56, cy - rad * 0.42); c.stroke();
    c.restore();
    disc(c, cx + rad * 1.22, cy - rad * 0.98, rad * 0.11, '#26221f');
    disc(c, cx + rad * 1.22, cy - rad * 0.98, rad * 0.045, '#cfc8b8');
    c.save(); c.translate(cx + rad * 0.56, cy - rad * 0.42); c.rotate(0.6);
    c.fillStyle = '#171412'; c.fillRect(-rad * 0.07, -rad * 0.035, rad * 0.15, rad * 0.07);
    c.restore();
    grain(c, w, h, seed, 0.055); vignette(c, w, h, 0.52);
  },

  // ── 天台黄昏 ─────────────────────────────────────────
  dusk(c, w, h, r, seed) {
    fillGrad(c, 0, 0, 0, h, [[0, '#181a3e'], [0.32, '#58396a'], [0.58, '#c86466'], [0.74, '#f49b5d'], [0.84, '#facb8f']]);
    glow(c, w * 0.67, h * 0.68, h * 0.5, '255,190,110', 0.5);
    disc(c, w * 0.67, h * 0.68, h * 0.065, '#ffe3b0');
    for (let i = 0; i < 7; i++) {
      c.fillStyle = `rgba(70,35,75,${0.12 + r() * 0.2})`;
      c.beginPath(); c.ellipse(w * r(), h * (0.16 + r() * 0.34), w * (0.12 + r() * 0.22), h * (0.012 + r() * 0.025), 0, 0, TAU); c.fill();
    }
    // 城市天际线
    const base = h * 0.8;
    for (let x = -10; x < w;) {
      const bw = w * (0.04 + r() * 0.07), bh = h * (0.06 + r() * 0.23);
      c.fillStyle = r() < 0.5 ? '#251c38' : '#1a162c';
      c.fillRect(x, base - bh, bw, bh + 10);
      for (let k = 0; k < Math.floor(bw / 9); k++) for (let j = 0; j < Math.floor(bh / 11); j++) {
        if (r() < 0.22) { c.fillStyle = 'rgba(255,205,120,0.75)'; c.fillRect(x + 4 + k * 9, base - bh + 5 + j * 11, 3.5, 4.5); }
      }
      x += bw + w * 0.01;
    }
    // 天台地台
    c.fillStyle = '#0d0c1a'; c.fillRect(0, h * 0.82, w, h * 0.18);
    c.fillStyle = 'rgba(255,170,100,0.12)'; c.fillRect(0, h * 0.82, w, 2.5);
    // 栏杆
    c.strokeStyle = '#07070f'; c.lineWidth = Math.max(2, h * 0.01);
    c.beginPath(); c.moveTo(0, h * 0.82); c.lineTo(w, h * 0.82); c.stroke();
    c.lineWidth = Math.max(1.4, h * 0.006);
    for (let x = -10; x < w; x += w * 0.075) { c.beginPath(); c.moveTo(x, h * 0.82); c.lineTo(x, h); c.stroke(); }
    // 两个坐着的人
    c.fillStyle = '#080812';
    const person = (x, y, s, lean) => {
      c.beginPath(); c.arc(x, y - h * 0.018 * s, w * 0.024 * s, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(x + lean, y + h * 0.055 * s, w * 0.036 * s, h * 0.075 * s, lean * 0.004, 0, TAU); c.fill();
      c.fillRect(x - w * 0.035 * s + lean, y + h * 0.085 * s, w * 0.018 * s, h * 0.075 * s);
      c.fillRect(x + w * 0.012 * s + lean, y + h * 0.085 * s, w * 0.018 * s, h * 0.075 * s);
    };
    person(w * 0.26, h * 0.755, 1.15, 0);
    person(w * 0.36, h * 0.762, 1.1, w * 0.006);
    birds(c, w, h, r, 6, [0.12, 0.18, 0.55, 0.24]);
    grain(c, w, h, seed, 0.05); vignette(c, w, h, 0.45);
  },

  // ── 看海 ─────────────────────────────────────────────
  sea(c, w, h, r, seed) {
    fillGrad(c, 0, 0, 0, h, [[0, '#111c3b'], [0.4, '#3c4d7a'], [0.6, '#bb8891'], [0.68, '#f0bd9e'], [0.72, '#e9c6ac']]);
    const hor = h * 0.68;
    glow(c, w * 0.62, hor, h * 0.4, '255,220,190', 0.4);
    disc(c, w * 0.62, hor, h * 0.05, '#ffe9cc');
    fillGrad(c, 0, hor, 0, h, [[0, '#5e6894'], [0.15, '#31456c'], [0.55, '#162747'], [1, '#0a1428']]);
    // 海面碎光
    for (let i = 0; i < 170; i++) {
      const t = r();
      const y = hor + Math.pow(t, 1.5) * (h - hor) * 0.95;
      const x = w * (0.5 + (r() - 0.5) * (0.5 + t * 0.5));
      const len = w * (0.004 + 0.035 * t);
      c.fillStyle = `rgba(255,232,205,${0.1 + r() * 0.35 * (1 - t * 0.6)})`;
      c.fillRect(x, y, len, 1 + t * 2.6);
    }
    // 浪
    for (let i = 0; i < 9; i++) {
      const y = hor + (h - hor) * (0.2 + r() * 0.7);
      c.strokeStyle = 'rgba(230,240,255,0.12)'; c.lineWidth = 1.5 + r() * 2;
      c.beginPath();
      for (let x = 0; x <= w; x += 16) c.lineTo(x, y + Math.sin(x * 0.02 + i) * 3 + Math.sin(x * 0.005 + i) * 4);
      c.stroke();
    }
    // 远处的船
    c.fillStyle = '#0c1428';
    c.beginPath(); c.moveTo(w * 0.3, hor - 3); c.lineTo(w * 0.35, hor - 3); c.lineTo(w * 0.335, hor + 4); c.lineTo(w * 0.315, hor + 4); c.closePath(); c.fill();
    c.fillRect(w * 0.323, hor - 17, 1.5, 14);
    c.beginPath(); c.moveTo(w * 0.325, hor - 17); c.lineTo(w * 0.325 + 13, hor - 6); c.lineTo(w * 0.325, hor - 6); c.closePath(); c.fill();
    birds(c, w, h, r, 4, [0.15, 0.25, 0.35, 0.18]);
    grain(c, w, h, seed, 0.05); vignette(c, w, h, 0.45);
  },

  // ── 生日蛋糕 ─────────────────────────────────────────
  cake(c, w, h, r, seed) {
    fillGrad(c, 0, 0, 0, h, [[0, '#1b1015'], [0.6, '#2b191c'], [1, '#0b0708']]);
    for (let i = 0; i < 16; i++) {
      const x = r() * w, y = r() * h * 0.6;
      glow(c, x, y, w * (0.04 + r() * 0.1), i % 3 ? '255,190,120' : '255,120,120', 0.2);
    }
    c.fillStyle = '#3a2620'; c.fillRect(0, h * 0.76, w, h * 0.24);
    c.fillStyle = '#d4c6b0'; c.beginPath(); c.ellipse(w * 0.5, h * 0.775, w * 0.36, h * 0.06, 0, 0, TAU); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(w * 0.5, h * 0.795, w * 0.31, h * 0.04, 0, 0, TAU); c.fill();
    // 蛋糕体
    const bx = w * 0.3, bw = w * 0.4, by = h * 0.45, bh = h * 0.31;
    c.fillStyle = '#6f3b2a'; c.fillRect(bx, by, bw, bh);
    fillGrad(c, bx, by, bx + bw, by, [[0, 'rgba(0,0,0,0.35)'], [0.3, 'rgba(255,220,180,0.12)'], [0.7, 'rgba(0,0,0,0.05)'], [1, 'rgba(0,0,0,0.45)']]);
    // 奶油夹层
    c.fillStyle = '#f3e4cd'; c.fillRect(bx, by + bh * 0.28, bw, bh * 0.11);
    c.fillStyle = '#e7b3a7'; c.fillRect(bx, by + bh * 0.58, bw, bh * 0.1);
    // 顶部糖霜与滴落
    c.fillStyle = '#eec3b4';
    c.beginPath(); c.ellipse(w * 0.5, by, bw * 0.5, h * 0.04, 0, 0, TAU); c.fill();
    c.fillRect(bx, by, bw, h * 0.035);
    for (let i = 0; i < 9; i++) {
      const dx = bx + bw * (i + 0.5) / 9, len = h * (0.03 + r() * 0.11), ww = bw / 9 * 0.82;
      c.beginPath(); c.ellipse(dx, by + h * 0.035 + len, ww / 2, len, 0, Math.PI, 0); c.fill();
      c.fillRect(dx - ww / 2, by + h * 0.035, ww, len);
    }
    // 彩色糖针
    const spCols = ['#f4d06f', '#e76f51', '#67b7c2', '#f4f1e8', '#c78bc9'];
    for (let i = 0; i < 40; i++) {
      c.save(); c.translate(bx + r() * bw, by + h * (0.04 + r() * 0.25)); c.rotate(r() * 3);
      c.fillStyle = spCols[i % spCols.length]; c.fillRect(-3, -1, 6 + r() * 3, 2.4); c.restore();
    }
    // 蜡烛
    for (let k = 0; k < 3; k++) {
      const cx = w * (0.41 + k * 0.09), baseY = by + h * 0.005, ch = h * (0.13 + (k === 1 ? 0.03 : 0));
      c.fillStyle = ['#e8dcc4', '#dd9b9b', '#c6d5c2'][k]; c.fillRect(cx - 4, baseY - ch, 8, ch);
      c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 1; c.beginPath(); c.moveTo(cx, baseY - ch); c.lineTo(cx, baseY - ch - 7); c.stroke();
      const fy = baseY - ch - 26 - k * 2;
      glow(c, cx, fy, h * 0.17, '255,170,90', 0.6);
      c.fillStyle = '#ffc36b'; c.beginPath(); c.ellipse(cx, fy, 7.5, 17, 0, 0, TAU); c.fill();
      c.fillStyle = '#fff2c8'; c.beginPath(); c.ellipse(cx, fy + 3, 3.2, 9, 0, 0, TAU); c.fill();
    }
    grain(c, w, h, seed, 0.055); vignette(c, w, h, 0.52);
  }
};

// ── 油画化：在画好的场景上叠一层取色笔触，让占位照片也有手绘质感 ──
function paintify(c, w, h, seed) {
  const rr = R(seed * 977 + 51);
  let src;
  try { src = c.getImageData(0, 0, w, h).data; } catch (e) { return; }
  c.save();
  c.lineCap = 'round';
  const n = Math.round((w * h) / 240);
  const s = w / 760;
  for (let i = 0; i < n; i++) {
    const x = rr() * w, y = rr() * h;
    const idx = ((Math.floor(y) * w) + Math.floor(x)) * 4;
    let r = src[idx], g = src[idx + 1], b = src[idx + 2];
    // 提一点饱和度、抖一点明暗，笔触才不是复读机
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const sat = 1.14 + rr() * 0.22;
    r = clamp(lum + (r - lum) * sat + (rr() - 0.5) * 22, 0, 255);
    g = clamp(lum + (g - lum) * sat + (rr() - 0.5) * 22, 0, 255);
    b = clamp(lum + (b - lum) * sat + (rr() - 0.5) * 22, 0, 255);
    const ang = -0.85 + (rr() - 0.5) * 1.15 + (rr() < 0.14 ? 1.3 : 0);
    const len = (10 + rr() * 26) * s;
    const wid = (2.2 + rr() * 5.6) * s;
    const dx = Math.cos(ang) * len, dy = Math.sin(ang) * len;
    c.strokeStyle = `rgba(${r | 0},${g | 0},${b | 0},${0.26 + rr() * 0.34})`;
    c.lineWidth = wid;
    c.beginPath();
    c.moveTo(x - dx * 0.5, y - dy * 0.5);
    c.quadraticCurveTo(x - dy * 0.18 + (rr() - 0.5) * len * 0.25, y + dx * 0.18 + (rr() - 0.5) * len * 0.25, x + dx * 0.5, y + dy * 0.5);
    c.stroke();
    // 偶发一笔高光
    if (rr() < 0.035 && lum > 110) {
      c.strokeStyle = 'rgba(255,236,198,0.30)';
      c.lineWidth = Math.max(1, wid * 0.35);
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx * 0.28, y + dy * 0.28); c.stroke();
    }
  }
  // 薄薄一层画布编织纹
  c.globalCompositeOperation = 'overlay';
  c.strokeStyle = 'rgba(255,255,255,0.035)';
  c.lineWidth = 1;
  const step = Math.max(4, Math.round(w / 160));
  for (let x = 0; x < w; x += step) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
  for (let y = 0; y < h; y += step) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  c.restore();
}

// 同一张占位照片只画一次（墙上的画、弹窗里的大图共用）
const _photoCache = new Map();

// 返回一张绘制好的占位照片 canvas
export function drawPlaceholder(kind, aspect = 1.2, seed = 1) {
  aspect = clamp(aspect || 1.2, 0.55, 1.9);
  const key = `${kind}|${aspect}|${seed}`;
  const hit = _photoCache.get(key);
  if (hit) return hit;
  let w = 760, h = Math.round(w / aspect);
  if (h > 980) { h = 980; w = Math.round(h * aspect); }
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const fn = SCENES[kind] || SCENES.city;
  fn(ctx, w, h, R(seed * 7919 + 13), seed);
  paintify(ctx, w, h, seed);
  _photoCache.set(key, canvas);
  return canvas;
}
