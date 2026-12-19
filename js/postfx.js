// postfx.js — 把整个 3D 场景做成一幅会呼吸的油画
// 一条全屏后期链：ACES 调色 → 青影金光的分离色调 → 墨线 → 笔触化色阶 → 画布/胶片颗粒 → 暗角
import * as THREE from 'three';

const VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAG = `
precision highp float;

uniform sampler2D tDiffuse;
uniform vec2 uRes;
uniform float uTime;
uniform float uExposure;
uniform float uStyle;     // 0 = clean, 1 = painterly
uniform float uGrain;     // 0..1 film grain
uniform float uInk;       // 0..1 ink outlines
uniform float uVignette;  // 0..1
uniform float uSat;       // 1 = normal
uniform float uWarm;      // warm highlight bias 0..1

varying vec2 vUv;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

vec3 RRTAndODTFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}

vec3 acesFilmic(vec3 color) {
  const mat3 ACESInputMat = mat3(
    vec3(0.59719, 0.07600, 0.02840),
    vec3(0.35458, 0.90834, 0.13383),
    vec3(0.04823, 0.01566, 0.83777)
  );
  const mat3 ACESOutputMat = mat3(
    vec3(1.60475, -0.10208, -0.00327),
    vec3(-0.53108, 1.10813, -0.07276),
    vec3(-0.07367, -0.00605, 1.07602)
  );
  color *= uExposure / 0.6;
  color = ACESInputMat * color;
  color = RRTAndODTFit(color);
  color = ACESOutputMat * color;
  return clamp(color, 0.0, 1.0);
}

vec3 linearToSRGB(vec3 c) {
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
  return mix(hi, lo, step(c, vec3(0.0031308)));
}

float hLinear(vec2 uv) {
  return luma(texture2D(tDiffuse, uv).rgb);
}

void main() {
  vec2 uv = vUv;
  vec2 px = 1.0 / uRes;
  vec2 d = uv - 0.5;

  vec3 col = texture2D(tDiffuse, uv).rgb;

  // 更厚重的手绘高光：从周围取样的廉价柔光（只加亮部，不冲淡暗部）
  vec3 blur = vec3(0.0);
  blur += texture2D(tDiffuse, uv + px * vec2( 2.0,  0.0)).rgb;
  blur += texture2D(tDiffuse, uv + px * vec2(-2.0,  0.0)).rgb;
  blur += texture2D(tDiffuse, uv + px * vec2( 0.0,  2.0)).rgb;
  blur += texture2D(tDiffuse, uv + px * vec2( 0.0, -2.0)).rgb;
  blur += texture2D(tDiffuse, uv + px * vec2( 1.5,  1.5)).rgb;
  blur += texture2D(tDiffuse, uv + px * vec2(-1.5,  1.5)).rgb;
  blur += texture2D(tDiffuse, uv + px * vec2( 1.5, -1.5)).rgb;
  blur += texture2D(tDiffuse, uv + px * vec2(-1.5, -1.5)).rgb;
  blur /= 8.0;
  vec3 glow = max(blur - 0.42, vec3(0.0));
  col += glow * 0.55 * uStyle;

  // 轻微色散：只在画面边缘出现，像老镜头/老画框
  float edgeR = smoothstep(0.28, 0.78, length(d));
  vec2 ca = d * 0.0034 * uStyle;
  col.r = mix(col.r, texture2D(tDiffuse, uv + ca).r, edgeR);
  col.b = mix(col.b, texture2D(tDiffuse, uv - ca).b, edgeR);

  // 色调映射（与原先 ACESFilmic + exposure 对齐）
  col = acesFilmic(col);
  col = linearToSRGB(col);

  // ── 电影调色：暗部偏青蓝，亮部偏暖金 ──
  float l = luma(col);
  vec3 shadowTint = vec3(0.88, 1.01, 1.10);
  vec3 highTint   = vec3(1.075, 1.025, 0.93);
  vec3 graded = col * mix(shadowTint, highTint, smoothstep(0.06, 0.72, l));
  graded = mix(vec3(luma(graded)), graded, mix(1.0, uSat, uStyle));
  // S 曲线：压暗部、提亮中高光
  vec3 sc = graded * graded * (3.0 - 2.0 * graded);
  graded = mix(graded, sc, 0.26 * uStyle);
  // 暖色高光
  graded.r += 0.030 * uWarm * smoothstep(0.30, 0.92, l) * uStyle;
  graded.b -= 0.022 * uWarm * smoothstep(0.30, 0.92, l) * uStyle;

  // ── 墨线：Sobel 边缘检测，把硬边压成手绘轮廓 ──
  float l00 = hLinear(uv + px * vec2(-1.2, -1.2));
  float l10 = hLinear(uv + px * vec2( 0.0, -1.2));
  float l20 = hLinear(uv + px * vec2( 1.2, -1.2));
  float l01 = hLinear(uv + px * vec2(-1.2,  0.0));
  float l21 = hLinear(uv + px * vec2( 1.2,  0.0));
  float l02 = hLinear(uv + px * vec2(-1.2,  1.2));
  float l12 = hLinear(uv + px * vec2( 0.0,  1.2));
  float l22 = hLinear(uv + px * vec2( 1.2,  1.2));
  float gx = -l00 - 2.0 * l10 - l20 + l02 + 2.0 * l12 + l22;
  float gy = -l00 - 2.0 * l01 - l02 + l20 + 2.0 * l21 + l22;
  float edge = smoothstep(0.055, 0.30, length(vec2(gx, gy)));
  // 暗部里少勾一点，亮部边缘更明显；避免全屏脏线
  edge *= smoothstep(0.015, 0.10, luma(col));
  graded = mix(graded, graded * vec3(0.26, 0.23, 0.30), edge * uInk * 0.85);

  // ── 笔触化色阶：用抖动把连续渐变切成油画式块面 ──
  float dith = (hash(floor(uv * uRes * 0.5) + fract(uTime) * 11.0) - 0.5) / 16.0;
  vec3 banded = floor(graded * 20.0 + dith * 20.0 + 0.5) / 20.0;
  graded = mix(graded, banded, 0.55 * uStyle);

  // ── 画布纹理 + 斜向笔刷痕 ──
  vec2 sc2 = uv * uRes;
  float weave = (sin(sc2.x * 1.35) * sin(sc2.y * 1.35)) * 0.5 + 0.5;
  float brush = hash(vec2(floor(uv.x * 190.0), floor(uv.y * 46.0)) + vec2(3.0, 7.0));
  float brush2 = hash(vec2(floor((uv.x + uv.y * 0.45) * 95.0), floor((uv.y - uv.x * 0.35) * 62.0)) + vec2(17.0, 2.0));
  graded *= 1.0 + ((weave - 0.5) * 0.030 + (brush - 0.5) * 0.075 + (brush2 - 0.5) * 0.055) * uStyle;

  // ── 胶片颗粒 ──
  float g = hash(sc2 * vec2(1.0, 1.0) + uTime * 19.0) - 0.5;
  graded += g * uGrain * 0.10 * uStyle;

  // ── 暗角 ──
  vec2 vv = d * vec2(1.06, 1.0);
  float vig = smoothstep(1.0, 0.35, length(vv));
  graded *= mix(1.0, vig, uVignette);

  gl_FragColor = vec4(clamp(graded, 0.0, 1.0), 1.0);
}
`;

export class LobbyPostFX {
  constructor(renderer) {
    this.renderer = renderer;
    this.enabled = true;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.target = new THREE.WebGLRenderTarget(Math.max(2, size.x), Math.max(2, size.y), {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      samples: 4,
    });
    this.uniforms = {
      tDiffuse: { value: null },
      uRes: { value: new THREE.Vector2(Math.max(2, size.x), Math.max(2, size.y)) },
      uTime: { value: 0 },
      uExposure: { value: 1.75 },
      uStyle: { value: 1 },
      uGrain: { value: 0.5 },
      uInk: { value: 0.55 },
      uVignette: { value: 0.5 },
      uSat: { value: 1.08 },
      uWarm: { value: 0.5 },
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene();
    this.quadScene.add(this.quad);
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.uniforms.tDiffuse.value = this.target.texture;
    this.look = null;
  }

  setSize(width, height, pixelRatio) {
    const w = Math.max(2, Math.floor(width * pixelRatio));
    const h = Math.max(2, Math.floor(height * pixelRatio));
    this.target.setSize(w, h);
    this.uniforms.uRes.value.set(w, h);
  }

  setLook(look) {
    this.look = look || {};
    const l = this.look;
    const u = this.uniforms;
    const style = l.filter !== false ? 1 : 0;
    u.uStyle.value = style;
    u.uGrain.value = Number.isFinite(l.grain) ? l.grain : 0.5;
    u.uInk.value = Number.isFinite(l.ink) ? l.ink : 0.55;
    u.uVignette.value = Number.isFinite(l.vignette) ? l.vignette : 0.5;
    u.uSat.value = Number.isFinite(l.saturation) ? l.saturation : 1.08;
    u.uWarm.value = Number.isFinite(l.warm) ? l.warm : 0.5;
    u.uExposure.value = Number.isFinite(l.exposure) ? l.exposure : 1.75;
    this.enabled = true;
  }

  render(scene, camera, time) {
    const r = this.renderer;
    this.uniforms.uTime.value = time || 0;
    r.setRenderTarget(this.target);
    r.clear();
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCam);
  }
}
