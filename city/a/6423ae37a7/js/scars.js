// 폭격 자국: 그을린 땅·부서진 아스팔트·구덩이. 규칙(어디가 얼마나 탔는가)은 world.js, 여기는 그림만.
// 구덩이는 진짜로 판 것이 아니라 '보는 방향의 선이 오목한 그릇에 닿는 점'을 식으로 풀어 칠한다 → 2D(craterSprite)와 3D(CRATER_GLSL)가 같은 식을 쓴다.
import { W, H, TW, TH, TERRAIN } from './config.js';
import { mulberry32 } from './world.js';

const HW = TW / 2, HH = TH / 2;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const DEEP = 0.4;            // 구덩이 깊이 ÷ 반지름
export const MAX3D = 10;            // 3D 에서 한 번에 그리는 구덩이 수 (가까운 것부터)
export const craterSeed = (c) => ((c.x * 12.9898 + c.y * 78.233) % 6.2832);

// 2D 맨땅 색에 그을음을 섞는다 (level 0~9): 마른 흙 → 재
export function burnMix(rgb, v) {
  const l = v & 15; if (!l) return rgb;
  const t = Math.min(1, l / 3.4), k = smooth(2.5, 8.5, l), to = [104 - 62 * k, 88 - 52 * k, 66 - 34 * k];
  return rgb.map((c, j) => c + (to[j] - c) * t);
}

// ───────── 2D 무늬 ─────────
let charPat = null;
function charTile() { // 256px 로 되풀이되는 재·흙덩이·돌조각 (가장자리가 이어진다)
  if (charPat) return charPat;
  const S = 256, c = document.createElement('canvas'), g = c.getContext('2d'), rnd = mulberry32(5), R = (a, b) => a + rnd() * (b - a); c.width = c.height = S;
  const wrap = (x, y, r, f) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) if (x + dx > -r && x + dx < S + r && y + dy > -r && y + dy < S + r) { g.save(); g.translate(x + dx, y + dy); f(); g.restore(); } };
  for (let k = 0; k < 120; k++) { // 얼룩
    const r = R(9, 34), dark = rnd() < 0.62, a = R(0.12, 0.34), col = dark ? '16,13,11' : rnd() < 0.5 ? '128,116,100' : '104,82,58';
    wrap(R(0, S), R(0, S), r, () => { g.scale(1, 0.5); const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(0.55, `rgba(${col},${a * 0.6})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); });
  }
  for (let k = 0; k < 420; k++) { // 돌조각: 밝은 윗면 + 어두운 밑
    const s = R(0.5, rnd() < 0.12 ? 3 : 1.5), v = R(70, 150), x = R(0, S), y = R(0, S);
    wrap(x, y, 6, () => { g.fillStyle = 'rgba(8,6,5,0.55)'; g.fillRect(-s * 0.8, 0, s * 2, s * 0.9); g.fillStyle = `rgba(${v | 0},${(v * 0.93) | 0},${(v * 0.84) | 0},0.85)`; g.fillRect(-s, -s * 0.6, s * 1.8, s); });
  }
  return (charPat = c);
}
let off = null, pat = null;

// 지면 청크에 얹는다. each 는 칸을 도는 함수, scale = 월드 1px 당 픽셀 수
export function drawScars(R, g, each, scale) {
  const w = R.world;
  if (!w.burnt) return;
  const open = new Path2D(), roads = []; let n = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  each((i, sx, sy) => {
    if (w.terrain[i] === TERRAIN.WATER || w.road[i] || w.rail[i] || w.bld[i]) return;
    open.moveTo(sx, sy - 0.6); open.lineTo(sx + HW + 0.6, sy + HH); open.lineTo(sx, sy + TH + 0.6); open.lineTo(sx - HW - 0.6, sy + HH); open.closePath();
    if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
    if (w.burn[i]) { n++; if (w.burn[i] & 16) roads.push(i, sx, sy); }
  });
  x0 -= HW + 1; x1 += HW + 1; y0 -= 1; y1 += TH + 1;
  if (R.q.textures && n) {
    const cw = g.canvas.width, ch = g.canvas.height, m = g.getTransform();
    off = off || document.createElement('canvas'); if (off.width < cw || off.height < ch) { off.width = Math.max(off.width, cw); off.height = Math.max(off.height, ch); pat = null; }
    const o = off.getContext('2d'); o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, off.width, off.height); o.setTransform(m);
    R.drawTex(o, R.tex.burn, true);
    o.globalCompositeOperation = 'source-in'; o.fillStyle = pat = pat || o.createPattern(charTile(), 'repeat'); o.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.save(); g.clip(open); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(off, 0, 0, cw, ch, 0, 0, cw, ch); g.restore();
  }
  // 끊긴 길: 깨진 아스팔트 조각
  if (scale > 0.3) for (let k = 0; k < roads.length; k += 3) {
    const rnd = mulberry32(roads[k] * 31 + 7), a = Math.min(1, (w.burn[roads[k]] & 15) / 3), sx = roads[k + 1], sy = roads[k + 2];
    for (let j = 0; j < 7; j++) {
      const u = 0.1 + rnd() * 0.8, v = 0.1 + rnd() * 0.8, r = 0.07 + rnd() * 0.13, m = 4 + ((rnd() * 3) | 0), t = rnd() * 6.28, l = 46 + rnd() * 26, pts = [];
      for (let q = 0; q < m; q++) { const b = t + (q / m) * 6.283, e = r * (0.65 + rnd() * 0.5), px = u + Math.cos(b) * e, py = v + Math.sin(b) * e; pts.push([sx + (px - py) * HW, sy + (px + py) * HH]); }
      const path = (dy) => { g.beginPath(); pts.forEach((p, q) => (q ? g.lineTo(p[0], p[1] + dy) : g.moveTo(p[0], p[1] + dy))); g.closePath(); g.fill(); };
      g.fillStyle = `rgba(14,12,11,${0.6 * a})`; path(1.3); g.fillStyle = `rgba(${l | 0},${(l * 1.02) | 0},${(l * 1.06) | 0},${a})`; path(0);
      if (rnd() < 0.28) { g.strokeStyle = `rgba(196,168,84,${0.6 * a})`; g.lineWidth = 0.9; g.beginPath(); g.moveTo(...pts[0]); g.lineTo(...pts[2]); g.stroke(); }
    }
  }
  // 구덩이
  let clip = false;
  for (const c of w.craters) {
    const sx = (c.x - c.y) * HW, sy = (c.x + c.y) * HH, e = c.r * OUT;
    if (sx + e * 46 < x0 || sx - e * 46 > x1 || sy + e * 23 < y0 || sy - e * 23 > y1) continue;
    if (!clip) { g.save(); g.clip(open); clip = true; }
    const s = craterSprite(c); g.globalAlpha = craterFade(w, c); g.drawImage(s, sx - s.hw, sy - s.hw / 2, s.hw * 2, s.hw);
  }
  if (clip) g.restore();
}
export const craterFade = (w, c) => clamp01((w.burn[w.idx(c.x | 0, c.y | 0)] & 15) / 4);

const OUT = 2.1, sprites = new Map();
// 테두리의 들쭉날쭉함 (각도의 함수. GLSL 과 같은 식)
const wob = (a, s) => 0.055 * Math.sin(3 * a + s) + 0.04 * Math.sin(5 * a + s * 2.3) + 0.022 * Math.sin(11 * a + s * 4.1);
const L0 = [-0.38, 0.52, 0.76]; // 2D 의 햇빛 (왼쪽 앞이 밝다)
function craterSprite(c) {
  const seed = craterSeed(c), key = `${c.r.toFixed(2)}|${seed.toFixed(3)}`;
  let cv = sprites.get(key); if (cv) return cv;
  if (sprites.size > 60) sprites.delete(sprites.keys().next().value);
  const hw = c.r * OUT * 45.25, k = Math.min(2, 760 / (hw * 2)), w = Math.ceil(hw * 2 * k), h = Math.ceil(hw * k);
  cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.hw = hw;
  const g = cv.getContext('2d'), im = g.createImageData(w, h), d = im.data, rnd = mulberry32((seed * 1e4) | 0), N = 64, gr = Float32Array.from({ length: N * N }, rnd);
  const noise = (x, y) => { const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, f = (p, q) => gr[((q & 63) << 6) | (p & 63)]; return (f(a, b) * (1 - u) + f(a + 1, b) * u) * (1 - v) + (f(a, b + 1) * (1 - u) + f(a + 1, b + 1) * u) * v; };
  const R = c.r, D = R * DEEP, sl = 1.2247;
  for (let j = 0, o = 0; j < h; j++) for (let i = 0; i < w; i++, o += 4) {
    const sx = (i + 0.5) / k - hw, sy = (j + 0.5) / k - hw / 2, x = (sx / HW + sy / HH) / 2, y = (sy / HH - sx / HW) / 2, r = Math.hypot(x, y), a = Math.atan2(y, x), Q = R * (1 + wob(a, seed)), u = r / Q;
    if (u > OUT) continue;
    const n = noise(x * 5 + 9, y * 5 + 9) * 0.6 + noise(x * 17, y * 17) * 0.4, ray = noise(a * 5.1 + 20, 3.5 + u * 0.7);
    let nx, ny, nz, col, al = 1, sh = 1;
    if (u < 1) {
      const A = D * 2 * sl * sl / (Q * Q), B = 1 - 2 * D * sl * (x + y) / (Q * Q), C = D * (1 - u * u), s = (-B + Math.sqrt(B * B + 4 * A * C)) / (2 * A), qx = x - sl * s, qy = y - sl * s, v = Math.hypot(qx, qy) / Q;
      nx = -2 * D * qx / (Q * Q); ny = -2 * D * qy / (Q * Q); nz = 1;
      sh = 1 - 0.6 * smooth(0.96, 1.08, Math.hypot(qx + L0[0] / L0[2] * s, qy + L0[1] / L0[2] * s) / Q);
      const st = 0.86 + 0.14 * Math.sin(s / D * 16 + n * 4), ch = smooth(0.75, 0.1, v + (n - 0.5) * 0.4);
      col = [118 * st, 95 * st, 70 * st].map((q, z) => q + ([44, 37, 32][z] - q) * ch * 0.8);
    } else {
      const e = (u - 1.05) / 0.15, hh = 0.2 * DEEP * Math.exp(-e * e), gx = hh * (-2 * e / 0.15);
      nx = -gx * x / r; ny = -gx * y / r; nz = 1; col = [112, 93, 70];
      al = smooth(OUT, 1.05, u + (ray - 0.5) * 1.1) * (0.35 + 0.65 * smooth(1.5, 1.05, u));
    }
    const m = 1 / Math.hypot(nx, ny, nz), li = (0.34 + 0.86 * Math.max(0, (nx * L0[0] + ny * L0[1] + nz * L0[2]) * m) * sh) * (0.72 + 0.5 * n);
    d[o] = col[0] * li; d[o + 1] = col[1] * li; d[o + 2] = col[2] * li; d[o + 3] = 255 * al;
  }
  g.putImageData(im, 0, 0); sprites.set(key, cv);
  return cv;
}

// ───────── 3D ─────────
export const CRATER_GLSL = `
uniform sampler2D uBurn; uniform vec4 uCr[${MAX3D}]; uniform int uCrN;
float wob(float a, float s){ return .055 * sin(3. * a + s) + .04 * sin(5. * a + s * 2.3) + .022 * sin(11. * a + s * 4.1); }
// 구덩이 하나를 칠한다. dh = 1 만큼 깊어질 때 시선이 옆으로 가는 거리
void crater(vec4 c, float fade, vec2 p, vec2 dh, vec3 sun, float n2, float n3, inout vec3 alb, inout vec3 n, inout float ao){
  vec2 q = p - c.xy; float r = length(q); if (r > c.z * ${OUT.toFixed(1)}) return;
  float a = atan(q.y, q.x), Q = c.z * (1. + wob(a, c.w)), u = r / Q, D = c.z * ${DEEP.toFixed(2)};
  if (u < 1.) {
    float A = D * dot(dh, dh) / (Q * Q) + 1e-4, B = 1. - 2. * D * dot(q, dh) / (Q * Q), s = (-B + sqrt(max(B * B + 4. * A * D * (1. - u * u), 0.))) / (2. * A);
    vec2 h = q - dh * s; float v = length(h) / Q;
    float st = .86 + .14 * sin(s / D * 16. + n2 * 4.), sh = 1. - .55 * smoothstep(.96, 1.1, length(h + sun.xz / max(sun.y, .12) * s) / Q);
    vec3 col = mix(vec3(.33, .285, .23) * st, vec3(.12, .105, .095), smoothstep(.8, .1, v + (n2 - .5) * .5) * .85) * (.86 + .28 * n3) * (.8 + .4 * n2);
    alb = mix(alb, col * sh, fade); n = normalize(mix(vec3(0., 1., 0.), normalize(vec3(-2. * D * h.x / (Q * Q), 1., -2. * D * h.y / (Q * Q))), fade)); ao = mix(ao, .62 + .38 * v, fade);
  } else {
    float e = (u - 1.05) / .15, g = .2 * ${DEEP.toFixed(2)} * exp(-e * e) * (-2. * e / .15), ray = vnoise(vec2(a * 5.1 + 40., 3.5 + u * .7));
    float al = (1. - smoothstep(1.05, ${OUT.toFixed(1)}, u + (ray - .5) * 1.1)) * (.35 + .65 * (1. - smoothstep(1.05, 1.5, u))) * fade;
    alb = mix(alb, vec3(.32, .275, .22) * (.84 + .3 * n3) * (.8 + .4 * n2), al); n = normalize(mix(n, normalize(vec3(-g * q.x / r, 1., -g * q.y / r)), al));
  }
}`;
// 가까운 구덩이 몇 개를 유니폼으로. [x, z, 반지름 × 옅어짐 부호 없이, 씨앗], 옅어짐은 따로
export function craterUniforms(w, cx, cz, out, fade) {
  const near = w.craters.length > MAX3D ? [...w.craters].sort((a, b) => Math.hypot(a.x - cx, a.y - cz) - a.r * 2 - Math.hypot(b.x - cx, b.y - cz) + b.r * 2).slice(0, MAX3D) : w.craters;
  near.forEach((c, k) => { out[k * 4] = c.x; out[k * 4 + 1] = c.y; out[k * 4 + 2] = c.r; out[k * 4 + 3] = craterSeed(c); fade[k] = craterFade(w, c); });
  return near.length;
}
