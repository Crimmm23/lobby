// 场景工坊 —— 把大厅当成一幅可以随手调整的画
// 配色、灯光、油画后期、唱片机摆位、装饰小物都可以改，改完自动记在这台设备里。
import { PROP_META, DECOR_META, DEFAULT_SCENE } from './world.js';

export const STORE_KEY = 'nightlobby.scene.v2';

export function loadStoredScene() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return undefined;
    const obj = JSON.parse(raw);
    return obj && typeof obj === 'object' ? obj : undefined;
  } catch (e) {
    return undefined;
  }
}

const PRESETS = [
  {
    id: 'midnight', name: '午夜大厅', desc: '青绿墙纸 · 暖金吊灯',
    colors: { wall: '#2e5250', metal: '#b79055', velvet: '#2b4a43', velvetDeep: '#203a35', lamp: '#ffb070', moon: '#86a8ff', candle: '#ff9a55' },
    look: { exposure: 1.82, saturation: 1.08, warm: 0.5, grain: 0.4, ink: 0.48, vignette: 0.45 },
    intensity: 1.04, lights: true
  },
  {
    id: 'piltover', name: '皮城金辉', desc: '象牙墙纸 · 鎏金与香槟光',
    colors: { wall: '#6f6047', metal: '#d8b25c', velvet: '#6b2f2c', velvetDeep: '#3d1e20', lamp: '#ffd9a0', moon: '#bcd4ff', candle: '#ffb060' },
    look: { exposure: 1.66, saturation: 1.12, warm: 0.68, grain: 0.34, ink: 0.4, vignette: 0.38 },
    intensity: 1.06, lights: true
  },
  {
    id: 'zaun', name: '祖安霓虹', desc: '深青暗墙 · 海克斯绿与紫月',
    colors: { wall: '#2c4644', metal: '#7cc3a5', velvet: '#3c2b5e', velvetDeep: '#1c1433', lamp: '#93e6bd', moon: '#9a7ce0', candle: '#f07a9e' },
    look: { exposure: 1.70, saturation: 1.08, warm: 0.42, grain: 0.46, ink: 0.52, vignette: 0.46 },
    intensity: 1.0, lights: true
  },
  {
    id: 'mist', name: '雾港清晨', desc: '灰蓝墙纸 · 柔和晨光',
    colors: { wall: '#5b6b6e', metal: '#c9b27a', velvet: '#4a5a63', velvetDeep: '#2c3a42', lamp: '#ffe0b0', moon: '#bcd8ff', candle: '#ffc080' },
    look: { exposure: 1.92, saturation: 1.02, warm: 0.46, grain: 0.32, ink: 0.4, vignette: 0.34 },
    intensity: 1.02, lights: true
  }
];

const COLOR_META = [
  ['wall', '墙纸'],
  ['metal', '金属'],
  ['velvet', '丝绒'],
  ['velvetDeep', '丝绒暗部'],
  ['lamp', '灯光'],
  ['moon', '月光 / 窗']
];

const LOOK_SLIDERS = [
  ['exposure', '曝光', 1.0, 2.6, 0.01],
  ['saturation', '色彩浓度', 0.7, 1.6, 0.01],
  ['grain', '笔触颗粒', 0, 1, 0.01],
  ['ink', '墨线勾边', 0, 1, 0.01],
  ['vignette', '四周暗角', 0, 1, 0.01],
  ['warm', '暖调', 0, 1, 0.01]
];

const fmt = (k, v) => (['grain', 'ink', 'vignette', 'warm'].includes(k) ? Math.round(v * 100) + '%' : Number(v).toFixed(2));

export function createStudio({ world, toast, canOpen, onOpen, onClose }) {
  const panel = document.getElementById('studio');
  if (!panel) return null;
  const $ = (sel) => panel.querySelector(sel);
  let cfg = world.getSceneConfig();
  let saveTimer = 0;
  let statusTimer = 0;

  panel.innerHTML = `
    <div class="st-head">
      <div>
        <div class="st-kicker">THE SCENE WORKSHOP</div>
        <h2>场景工坊</h2>
        <p class="st-sub">配色、灯光、滤镜、唱片机和小摆设都可以随手改。改动会自动记在这台设备上。</p>
      </div>
      <button id="studio-close" class="st-close" type="button" title="关闭工坊 (Esc)" aria-label="关闭工坊">×</button>
    </div>
    <div class="st-body">
      <section class="st-section">
        <h3>预设画风</h3>
        <div id="st-presets" class="st-presets"></div>
      </section>
      <section class="st-section">
        <h3>配色</h3>
        <div id="st-colors" class="st-colors"></div>
      </section>
      <section class="st-section">
        <h3>光与后期</h3>
        <div id="st-look"></div>
      </section>
      <section class="st-section">
        <h3>陈设摆位</h3>
        <p class="st-note">大厅里只留了唱片机；挪动它时，你走进大厅后也会被它挡住。</p>
        <div id="st-props"></div>
      </section>
      <section class="st-section">
        <h3>装饰小物</h3>
        <p class="st-note">海克斯水晶、烛台、旧书、地球仪和花瓶，最多 24 件。</p>
        <div class="st-decor-add">
          <select id="st-decor-type" aria-label="装饰小物类型"></select>
          <button id="st-decor-add" class="btn small primary" type="button">放入一件</button>
          <button id="st-decor-rand" class="btn small ghost" type="button">随机点缀</button>
        </div>
        <div id="st-decor-list"></div>
      </section>
    </div>
    <div class="st-foot">
      <div class="st-foot-btns">
        <button id="st-save" class="btn small primary" type="button">保存到本机</button>
        <button id="st-export" class="btn small" type="button">导出 JSON</button>
        <button id="st-import-btn" class="btn small" type="button">导入 JSON</button>
        <input id="st-import" type="file" accept=".json,application/json" hidden>
        <button id="st-reset" class="btn small ghost" type="button">恢复默认</button>
      </div>
      <div id="st-status" class="st-status">改动会保存在这台设备的浏览器里</div>
    </div>`;

  function setStatus(text, sticky) {
    const el = $('#st-status');
    if (!el) return;
    el.textContent = text;
    clearTimeout(statusTimer);
    if (!sticky) {
      statusTimer = setTimeout(() => {
        const e = $('#st-status');
        if (e) e.textContent = '改动会保存在这台设备的浏览器里';
      }, 5000);
    }
  }

  function buildControls() {
    $('#st-presets').innerHTML = PRESETS.map((p) =>
      `<button class="st-preset" data-preset="${p.id}" type="button"><b>${p.name}</b><span>${p.desc}</span></button>`).join('');

    $('#st-colors').innerHTML = COLOR_META.map(([k, label]) =>
      `<label class="st-color"><span class="st-name">${label}</span><input type="color" data-color="${k}" aria-label="${label}"><code data-cval="${k}"></code></label>`).join('');

    $('#st-look').innerHTML = `
      <div class="st-toggle-row">
        <label class="st-check"><input type="checkbox" data-look="filter"><span>油画后期（笔触墨线）</span></label>
        <label class="st-check"><input type="checkbox" data-lights><span>大厅灯光</span></label>
      </div>
      ${LOOK_SLIDERS.map(([k, label, min, max, step]) =>
        `<label class="st-row"><span class="st-name">${label}</span><input type="range" data-look="${k}" min="${min}" max="${max}" step="${step}"><output data-oval="${k}"></output></label>`).join('')}
      <label class="st-row"><span class="st-name">光量强度</span><input type="range" data-cfg="intensity" min="0.6" max="1.5" step="0.01"><output data-oval="intensity"></output></label>`;

    $('#st-props').innerHTML = PROP_META.map((p) => `
      <div class="st-prop" data-prop-card="${p.id}">
        <div class="st-prop-head"><b>${p.label}</b><button class="st-mini" type="button" data-prop-reset="${p.id}">复位</button></div>
        <div class="st-grid">
          <label><span>左右 x</span><input type="range" data-prop="${p.id}" data-k="x" min="-2.6" max="2.6" step="0.05"></label>
          <label><span>前后 z</span><input type="range" data-prop="${p.id}" data-k="z" min="-2.6" max="2.6" step="0.05"></label>
          ${p.rotatable ? `<label><span>朝向</span><input type="range" data-prop="${p.id}" data-k="ry" min="-3.14" max="3.14" step="0.02"></label>` : ''}
          <label><span>大小</span><input type="range" data-prop="${p.id}" data-k="s" min="0.55" max="1.5" step="0.01"></label>
        </div>
      </div>`).join('');

    $('#st-decor-type').innerHTML = DECOR_META.map((d) => `<option value="${d.id}">${d.label}</option>`).join('');

    const imp = $('#st-import');
    imp.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const rd = new FileReader();
      rd.onload = () => {
        try {
          const raw = JSON.parse(String(rd.result));
          cfg = world.applySceneConfig(raw);
          syncFromConfig();
          scheduleSave();
          toast('已导入场景配置');
        } catch (err) {
          toast('这不是有效的场景 JSON 文件');
        }
        e.target.value = '';
      };
      rd.readAsText(file);
    });
  }

  function syncProp(id) {
    panel.querySelectorAll(`[data-prop="${id}"]`).forEach((el) => {
      el.value = cfg.props[id][el.dataset.k];
    });
  }

  function renderDecorList() {
    const list = cfg.decor;
    $('#st-decor-list').innerHTML = list.length ? list.map((it, i) => {
      const meta = DECOR_META.find((m) => m.id === it.type);
      return `<div class="st-decor" data-decor-card="${i}">
        <div class="st-prop-head"><b>${i + 1}. ${meta ? meta.label : it.type}</b><button class="st-mini" type="button" data-decor-del="${i}">移除</button></div>
        <div class="st-grid">
          <label><span>左右 x</span><input type="range" data-decor="${i}" data-dk="x" min="-6.2" max="6.2" step="0.05"></label>
          <label><span>前后 z</span><input type="range" data-decor="${i}" data-dk="z" min="-4.8" max="4.8" step="0.05"></label>
          <label><span>朝向</span><input type="range" data-decor="${i}" data-dk="ry" min="-3.14" max="3.14" step="0.02"></label>
          <label><span>大小</span><input type="range" data-decor="${i}" data-dk="s" min="0.4" max="2" step="0.01"></label>
        </div>
      </div>`;
    }).join('') : '<p class="st-empty">还空着。挑一件海克斯小物，找个角落放下吧。</p>';
    panel.querySelectorAll('[data-decor]').forEach((el) => {
      const it = cfg.decor[+el.dataset.decor];
      if (it) el.value = it[el.dataset.dk];
    });
  }

  function syncFromConfig() {
    panel.querySelectorAll('[data-color]').forEach((el) => {
      const k = el.dataset.color;
      el.value = cfg.colors[k];
      const c = panel.querySelector(`[data-cval="${k}"]`);
      if (c) c.textContent = String(cfg.colors[k]).toUpperCase();
    });
    panel.querySelectorAll('[data-look]').forEach((el) => {
      const k = el.dataset.look;
      if (el.type === 'checkbox') el.checked = !!cfg.look[k];
      else {
        el.value = cfg.look[k];
        const o = panel.querySelector(`[data-oval="${k}"]`);
        if (o) o.textContent = fmt(k, cfg.look[k]);
      }
    });
    const inten = $('[data-cfg="intensity"]');
    if (inten) {
      inten.value = cfg.intensity;
      const o = $('[data-oval="intensity"]');
      if (o) o.textContent = Number(cfg.intensity).toFixed(2);
    }
    const lchk = $('[data-lights]');
    if (lchk) lchk.checked = !!cfg.lights;
    panel.querySelectorAll('[data-prop]').forEach((el) => { el.value = cfg.props[el.dataset.prop][el.dataset.k]; });
    panel.querySelectorAll('.st-preset').forEach((b) => b.classList.toggle('on', b.dataset.preset === cfg.mood));
    renderDecorList();
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    setStatus('正在记下这版布置…');
    saveTimer = setTimeout(saveNow, 350);
  }

  function saveNow() {
    clearTimeout(saveTimer);
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(cfg));
      const d = new Date();
      setStatus('已自动保存 · ' + d.toLocaleTimeString('zh-CN', { hour12: false }));
    } catch (e) {
      setStatus('浏览器不允许本地存储，请用「导出 JSON」备份', true);
    }
  }

  function applyNow() {
    cfg = world.applySceneConfig(cfg);
    scheduleSave();
  }

  function applyPreset(id) {
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    cfg = {
      ...cfg,
      mood: p.id,
      colors: { ...cfg.colors, ...p.colors },
      look: { ...cfg.look, ...p.look },
      intensity: p.intensity,
      lights: p.lights
    };
    applyNow();
    syncFromConfig();
  }

  function addDecor(type, silent) {
    if (cfg.decor.length >= 24) {
      if (!silent) toast('最多放 24 件摆件');
      return false;
    }
    const idx = cfg.decor.length;
    cfg.decor.push({
      type,
      x: +(-5.4 + ((idx * 2.1) % 10.8)).toFixed(2),
      z: +(4.45 - (idx % 3) * 0.5).toFixed(2),
      ry: 0,
      s: 1
    });
    applyNow();
    if (!silent) {
      renderDecorList();
      const meta = DECOR_META.find((m) => m.id === type);
      toast('已放入 ' + (meta ? meta.label : type) + ' · 拖动滑块把它摆到喜欢的位置');
    }
    return true;
  }

  function randomDecor() {
    const types = DECOR_META.map((d) => d.id);
    let added = 0;
    for (let i = 0; i < 3; i++) {
      const t = types[Math.floor(Math.random() * types.length)];
      if (addDecor(t, true)) added++;
      else break;
    }
    if (added) {
      renderDecorList();
      toast('已随机点缀 ' + added + ' 件小物');
    } else {
      toast('最多放 24 件摆件');
    }
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'night-lobby-scene.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 800);
    toast('已导出 night-lobby-scene.json');
  }

  function open() {
    if (canOpen && !canOpen()) return;
    if (!panel.classList.contains('hidden')) return;
    cfg = world.getSceneConfig();
    syncFromConfig();
    setStatus('改动会保存在这台设备的浏览器里', true);
    panel.classList.remove('hidden');
    panel.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => panel.classList.add('show'));
    if (onOpen) onOpen();
  }

  function close() {
    if (panel.classList.contains('hidden')) return;
    saveNow();
    panel.classList.remove('show');
    panel.classList.add('hidden');
    panel.setAttribute('aria-hidden', 'true');
    if (onClose) onClose();
  }

  function toggle() {
    if (panel.classList.contains('hidden')) open();
    else close();
  }

  function refresh() {
    cfg = world.getSceneConfig();
    syncFromConfig();
  }

  buildControls();

  panel.addEventListener('input', (e) => {
    const t = e.target;
    if (t.matches('[data-color]')) {
      const k = t.dataset.color;
      cfg.colors[k] = t.value.toUpperCase();
      const c = panel.querySelector(`[data-cval="${k}"]`);
      if (c) c.textContent = t.value.toUpperCase();
      cfg.mood = 'custom';
      panel.querySelectorAll('.st-preset').forEach((b) => b.classList.remove('on'));
      applyNow();
      return;
    }
    if (t.matches('[data-look]')) {
      const k = t.dataset.look;
      if (t.type === 'checkbox') {
        cfg.look[k] = t.checked;
      } else {
        cfg.look[k] = Number(t.value);
        const o = panel.querySelector(`[data-oval="${k}"]`);
        if (o) o.textContent = fmt(k, cfg.look[k]);
      }
      cfg.mood = 'custom';
      panel.querySelectorAll('.st-preset').forEach((b) => b.classList.remove('on'));
      applyNow();
      return;
    }
    if (t.matches('[data-cfg="intensity"]')) {
      cfg.intensity = Number(t.value);
      const o = $('[data-oval="intensity"]');
      if (o) o.textContent = Number(t.value).toFixed(2);
      applyNow();
      return;
    }
    if (t.matches('[data-lights]')) {
      cfg.lights = t.checked;
      applyNow();
      return;
    }
    if (t.matches('[data-prop]')) {
      cfg.props[t.dataset.prop][t.dataset.k] = Number(t.value);
      applyNow();
      return;
    }
    if (t.matches('[data-decor]')) {
      const it = cfg.decor[+t.dataset.decor];
      if (it) {
        it[t.dataset.dk] = Number(t.value);
        applyNow();
      }
    }
  });

  panel.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.preset) { applyPreset(b.dataset.preset); return; }
    if (b.id === 'st-save') {
      saveNow();
      toast('已保存到这台设备');
      return;
    }
    if (b.id === 'st-export') { exportJson(); return; }
    if (b.id === 'st-import-btn') { $('#st-import').click(); return; }
    if (b.id === 'st-reset') {
      if (window.confirm('恢复默认的「午夜大厅」？你现在的配色与摆件会被替换（可以先用「导出 JSON」备份）。')) {
        cfg = world.applySceneConfig(JSON.parse(JSON.stringify(DEFAULT_SCENE)));
        syncFromConfig();
        scheduleSave();
        toast('已恢复默认场景');
      }
      return;
    }
    if (b.id === 'st-decor-add') { addDecor($('#st-decor-type').value); return; }
    if (b.id === 'st-decor-rand') { randomDecor(); return; }
    if (b.dataset.propReset) {
      const id = b.dataset.propReset;
      cfg.props[id] = { x: 0, z: 0, ry: 0, s: 1 };
      applyNow();
      syncProp(id);
      return;
    }
    if (b.dataset.decorDel !== undefined) {
      cfg.decor.splice(+b.dataset.decorDel, 1);
      applyNow();
      renderDecorList();
      return;
    }
    if (b.id === 'studio-close') close();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !panel.classList.contains('hidden')) {
      close();
    }
  });

  return { open, close, toggle, refresh };
}
