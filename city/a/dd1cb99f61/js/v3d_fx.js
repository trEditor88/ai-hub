// 3D 보기의 연기·불·폭발·먼지·미사일·전투기·소방차 물줄기. 규칙은 건드리지 않고 보여 주기만 한다.
// 입자는 전부 한 버퍼(인스턴스)에 담아 먼 것부터 한 번에 그린다. 연기의 결은 2D 와 같은 그림(fx_art.js)이고, 여기서는 해와 불빛을 받아 음영이 진다.
import { TYPES as CAR } from './vehicles.js';
import { ZS } from './cap3d.js';
import { buildingProto } from './v3d_mesh.js';
import { PN, puffField, flameFrames, fireSpots, topOf, FRAMES, FW, FH } from './fx_art.js';

const TAU = Math.PI * 2, RS = 45.25, STRIDE = 12, NL = 6;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rnd = (a, b) => a + Math.random() * (b - a);
// 그리기 종류 (셰이더의 vK)
const PUFF = 0, FLAME = 1, GLOW = 2, RING = 3, SCORCH = 4, STREAK = 5, AIM = 6, FLASH = 7;
const COL = { smoke: [0.075, 0.07, 0.068], grey: [0.2, 0.19, 0.185], white: [0.78, 0.8, 0.83], dust: [0.5, 0.41, 0.29], mist: [0.74, 0.86, 0.93], ash: [0.36, 0.33, 0.3] };

// 불빛(점 광원): COMMON 의 lit() 이 건물·땅·차에 더한다
export const LIGHT_GLSL = `
uniform int uPN; uniform vec4 uPL[${NL}]; uniform vec3 uPC[${NL}];
vec3 glowAt(vec3 wp, vec3 n){ vec3 s = vec3(0.);
  for (int i = 0; i < uPN; i++) { vec3 d = uPL[i].xyz - wp; float q = dot(d, d) / (uPL[i].w * uPL[i].w); if (q < 1.) s += uPC[i] * (1. - q) * (1. - q) / (1. + 7. * q) * (.3 + .7 * max(dot(n, normalize(d)), 0.)); }
  return s; }
`;
const VS = `#version 300 es
layout(location=0) in vec2 aP; layout(location=1) in vec4 iP; layout(location=2) in vec4 iC; layout(location=3) in vec4 iK;
uniform mat4 uVP; uniform vec3 uRight, uUp, uCam;
out vec2 vP; out vec2 vT; out vec3 vW; flat out vec4 vC; flat out vec4 vK; out float vNear;
void main(){
  int k = int(iK.x + .5); vec3 p = iP.xyz; float s = iP.w; vP = aP; vT = vec2(0.); vC = iC; vK = iK; vNear = 1.;
  if (k == ${FLASH}) { vW = uCam; gl_Position = vec4(aP, 0., 1.); return; }
  if (k == ${RING} || k == ${SCORCH} || k == ${AIM}) p += vec3(aP.x, 0., aP.y) * s;
  else if (k == ${STREAK}) { // 꼬리가 달린 불똥·물줄기: 카메라를 향해 눕힌 띠
    vec3 a = iC.rgb, v = normalize(p - uCam), w = cross(a, v); w *= s / max(length(w), 1e-5); p += a * (aP.x * .5 + .5) + w * aP.y; }
  else if (k == ${FLAME}) { vec3 up = normalize(mix(vec3(0., 1., 0.), uUp, .3)); p += uRight * aP.x * s * iK.w + up * (aP.y * .94 + .86) * s; vT = vec2(aP.x * .5 + .5, .5 - aP.y * .5); }
  else { p += (uRight * aP.x + uUp * aP.y) * s; float c = cos(iK.z), n = sin(iK.z); vT = vec2(aP.x * c - aP.y * n, aP.x * n + aP.y * c); }
  vW = p; gl_Position = uVP * vec4(p, 1.);
  if (k <= ${GLOW}) { // 깊이만 카메라 쪽으로 당겨, 벽·지붕에 칼로 자른 듯 잘리지 않게 한다
    vec3 d = uCam - iP.xyz; float l = length(d); vec4 q = uVP * vec4(p + d / l * min(s * .8, l * .4), 1.); gl_Position.z = q.z / q.w * gl_Position.w;
    vNear = smoothstep(s * .9, s * 2.4, l);
  }
}`;
const FS = `
uniform sampler2D uPuff, uFlame; uniform vec3 uRight, uUp, uFwd;
in vec2 vP; in vec2 vT; in vec3 vW; flat in vec4 vC; flat in vec4 vK; in float vNear; out vec4 o;
vec3 ramp(float t){ return t < .3 ? mix(vec3(.03, .004, .001), vec3(.62, .07, .01), t / .3) : t < .62 ? mix(vec3(.62, .07, .01), vec3(2.6, .72, .07), (t - .3) / .32) : mix(vec3(2.6, .72, .07), vec3(6., 4.6, 2.2), (t - .62) / .38); }
void main(){
  int k = int(vK.x + .5); float a = vC.a;
  if (k == ${PUFF}) {
    if (max(abs(vT.x), abs(vT.y)) > 1.) discard;
    vec4 t = texture(uPuff, vec2((vT.x * .49 + .5 + vK.y) * .25, .5 - vT.y * .49));
    a *= t.a * vNear * smoothstep(-.02, .16, vW.y); if (a < .004) discard;
    vec2 q = t.rg * 2. - 1.; q.y = -q.y; float c = cos(vK.z), n = sin(vK.z); q = vec2(q.x * c + q.y * n, -q.x * n + q.y * c);
    vec3 N = normalize(uRight * q.x + uUp * q.y - uFwd * sqrt(max(.05, 1. - dot(q, q))));
    float d = dot(N, uSun) * .62 + .38, thick = .62 + .5 * t.b;
    vec3 col = vC.rgb * (mix(uAmbGnd, uAmbSky, N.y * .5 + .5) * 1.15 + uSunCol * max(d, 0.) * .8 + glowAt(vW, N)) * thick;
    if (vK.w > .01) { float h = clamp(t.b * 1.15 + (vnoise(vT * 5. + vK.y * 7. + uTime * .6) - .5) * .7, 0., 1.) * vK.w; col = mix(col, ramp(h), smoothstep(.12, .5, h)); }
    o = vec4(tone(fogged(col, vW)) * a, a);
  } else if (k == ${FLAME}) {
    float f = floor(vK.y + .5); vec2 c = vec2(mod(f, 8.), floor(f / 8.)), u = vec2(vK.z > 0. ? vT.x : 1. - vT.x, vT.y);
    vec4 t = texture(uFlame, (c + clamp(u, vec2(.02), vec2(.98))) / vec2(8., ${FRAMES / 8}.)); a *= vNear;
    o = vec4(t.rgb * a * 1.12, t.a * a * .55); // 반쯤 더해지게: 속은 밝고 가장자리는 비친다
  } else if (k == ${GLOW}) { float r = length(vP), g = max(0., 1. - r); o = vec4(vC.rgb * (g * g * .55 + pow(g, 6.) * 1.6) * a * vNear, 0.); }
  else if (k == ${RING}) { float r = length(vP), w = vK.w, b = smoothstep(1. - w, 1. - w * .3, r) * (1. - smoothstep(1. - w * .3, 1., r)); o = vec4(vC.rgb * b * a, b * a * .3); }
  else if (k == ${SCORCH}) {
    float r = length(vP), th = atan(vP.y, vP.x), j = vnoise(vec2(th * 5. + vK.z * 9., vK.z)) * .5 + vnoise(vec2(th * 15. + vK.z, 3.)) * .3 + vnoise(vW.xz * 5.) * .3;
    a *= (1. - smoothstep(.2, .5 + .5 * j, r)) * (.72 + .28 * vnoise(vW.xz * 9.)); o = vec4(tone(fogged(vec3(.012, .01, .009) * (uAmbSky + uSunCol * .6), vW)) * a, a);
  } else if (k == ${STREAK}) { float w = 1. - vP.y * vP.y, l = vK.z > .5 ? 1. : 1. - (vP.x * .5 + .5), i = w * l * a;
    vec3 c = vK.y < .5 ? mix(vec3(1., .3, .06), vec3(1., .86, .5), vK.w) : vK.y < 1.5 ? vec3(.78, .9, 1.) * (.45 + .55 * (1. - uNight)) : vec3(.7, .9, 1.);
    o = vec4(c * i, vK.y > .5 && vK.y < 1.5 ? i * .75 : 0.);
  } else if (k == ${AIM}) { float r = length(vP), th = atan(vP.y, vP.x) + uTime * 1.6, b = smoothstep(.035, .0, abs(r - .72)) + step(abs(sin(th * 2.)), .07 / max(r, .1)) * step(.45, r) * step(r, .98); b = min(b, 1.) * a; o = vec4(vec3(1., .2, .13) * b, b); }
  else o = vec4(vec3(1., .965, .886) * a, a);
}`;
// 미사일·전투기·폭탄: 작은 고정 모형 하나씩
const SOLID_VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC;
uniform mat4 uVP, uM; out vec3 vW; out vec3 vN; out vec3 vC;
void main(){ vec4 p = uM * vec4(aP, 1.); vW = p.xyz; vN = mat3(uM) * aN; vC = aC; gl_Position = uVP * p; }`;
const SOLID_FS = `
uniform vec3 uTintC; in vec3 vW; in vec3 vN; in vec3 vC; out vec4 o;
void main(){ vec3 n = normalize(vN); if (dot(n, uCam - vW) < 0.) n = -n; o = vec4(tone(fogged(lit(lin(vC.r < 0. ? uTintC : vC), n, vW, 1., .15), vW)), 1.); }`;

function model(parts) { // x = 앞, y = 위, z = 오른쪽
  const v = [], tri = (a, b, c, col) => { const u = b.map((q, k) => q - a[k]), w = c.map((q, k) => q - a[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; for (const p of [a, b, c]) v.push(...p, n[0] / l, n[1] / l, n[2] / l, ...col); };
  const lathe = (pts, col, sy = 1, y0 = 0, seg = 10) => { for (let k = 0; k + 1 < pts.length; k++) for (let j = 0; j < seg; j++) { // [x, 반지름] 을 잇는 회전체
    const q = (i, m) => { const a = (m / seg) * TAU; return [pts[i][0], y0 + Math.cos(a) * pts[i][1] * sy, Math.sin(a) * pts[i][1]]; };
    if (pts[k][1] > 0) tri(q(k, j), q(k + 1, j), q(k, j + 1), col); if (pts[k + 1][1] > 0) tri(q(k + 1, j), q(k + 1, j + 1), q(k, j + 1), col); } };
  const flat = (p, col) => { for (let k = 1; k + 1 < p.length; k++) tri(p[0], p[k], p[k + 1], col); };
  parts({ lathe, flat }); return new Float32Array(v);
}
const MARK = [-1, -1, -1]; // 도색(uTintC)
const MISSILE = () => model(({ lathe, flat }) => {
  lathe([[-0.34, 0], [-0.34, 0.052], [-0.28, 0.066], [0.16, 0.066]], [0.86, 0.88, 0.9]); lathe([[0.16, 0.066], [0.27, 0.052], [0.35, 0.026], [0.39, 0]], MARK); lathe([[-0.2, 0.069], [-0.15, 0.069]], MARK);
  for (const [y, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) flat([[-0.1, y * 0.06, z * 0.06], [-0.3, y * 0.18, z * 0.18], [-0.4, y * 0.18, z * 0.18], [-0.32, y * 0.06, z * 0.06]], [0.4, 0.43, 0.47]);
});
const PLANE = () => model(({ lathe, flat }) => {
  const g = [0.42, 0.46, 0.48], d = [0.33, 0.37, 0.39];
  lathe([[-0.52, 0.02], [-0.3, 0.06], [0.05, 0.085], [0.3, 0.06], [0.5, 0.02], [0.56, 0]], g, 1); lathe([[0.1, 0], [0.18, 0.045], [0.28, 0.045], [0.38, 0]], [0.1, 0.16, 0.22], 1, 0.055, 8);
  for (const s of [1, -1]) {
    flat([[0.14, 0.06, s * 0.05], [-0.1, 0.02, s * 0.44], [-0.2, 0.02, s * 0.44], [-0.2, 0.06, s * 0.05]], d); flat([[-0.36, 0.03, s * 0.03], [-0.48, 0, s * 0.2], [-0.55, 0, s * 0.2], [-0.52, 0.03, s * 0.02]], d);
    lathe([[-0.06, 0.03], [0.02, 0.05], [0.12, 0.05]], d, 1.2, 0.01, 8); flat([[0, 0.02, s * 0.24], [-0.14, 0.02, s * 0.24], [-0.14, -0.05, s * 0.24], [0.02, -0.05, s * 0.24]], [0.22, 0.27, 0.22]);
  }
  flat([[-0.3, 0.05, 0], [-0.5, 0.24, 0], [-0.58, 0.24, 0], [-0.52, 0.03, 0]], MARK);
});
const BOMB = () => model(({ lathe }) => lathe([[-0.12, 0.012], [-0.07, 0.035], [0.05, 0.035], [0.1, 0]], [0.24, 0.29, 0.24], 1, 0, 8));

export class FX3D {
  constructor(view, gl, program, common) {
    this.v = view; this.gl = gl; this.cap = view.lite ? 700 : 2600; this.rate = view.lite ? 0.45 : 1;
    this.prog = program(gl, VS, common + FS); this.solid = program(gl, SOLID_VS, common + SOLID_FS);
    const buf = (d, u = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, u); return b; };
    this.max = this.cap + 1400; this.raw = new Float32Array(this.max * STRIDE); this.out = new Float32Array(this.max * STRIDE); this.key = new Float32Array(this.max); this.ord = [];
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    buf(new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1])); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.vb = buf(this.out, gl.DYNAMIC_DRAW);
    for (const l of [1, 2, 3]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, STRIDE * 4, (l - 1) * 16); gl.vertexAttribDivisor(l, 1); }
    this.mesh = {};
    for (const [k, make] of Object.entries({ missile: MISSILE, plane: PLANE, bomb: BOMB })) {
      const d = make(), vao = gl.createVertexArray(); gl.bindVertexArray(vao); buf(d);
      for (const l of [0, 1, 2]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 36, l * 12); }
      this.mesh[k] = { vao, n: d.length / 9 };
    }
    gl.bindVertexArray(null);
    const tex = (mips) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, q] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAX_LEVEL, mips]]) gl.texParameteri(gl.TEXTURE_2D, k, q); return t; };
    const d = new Uint8Array(PN * 4 * PN * 4); // 뭉게구름 네 장: 면의 기울기 x·y, 두께, 짙기
    for (let k = 0; k < 4; k++) { const f = puffField(k + 1); for (let y = 0; y < PN; y++) for (let x = 0; x < PN; x++) { const i = y * PN + x, o = (y * PN * 4 + k * PN + x) * 4; d[o] = f.nx[i] * 127 + 128; d[o + 1] = f.ny[i] * 127 + 128; d[o + 2] = clamp(f.h[i], 0, 1) * 255; d[o + 3] = f.a[i] * 255; } }
    this.tPuff = tex(4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, PN * 4, PN, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_2D);
    const c = document.createElement('canvas'), F = flameFrames(); c.width = FW * 8; c.height = FH * (FRAMES / 8); const g = c.getContext('2d'); F.forEach((f, k) => g.drawImage(f, (k % 8) * FW, ((k / 8) | 0) * FH));
    this.tFlame = tex(2); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
    this.reset();
  }
  reset() { this.P = []; this.sparks = []; this.rings = []; this.flares = []; this.vents = []; this.shots = []; this.fires = []; this.hot = []; this.scan = 0; this.t = 0; this.ease = 1; this.lights = []; this.n = 0; }
  num(n) { return Math.max(1, Math.round(n * this.rate)); }

  // ───────── 입자 ─────────
  puff(col, x, y, z, vx, vy, vz, o) {
    if (this.P.length >= this.cap * (o.must ? 1 : 0.8)) return;
    this.P.push({ c: COL[col], x, y, z, vx, vy, vz, t: -(o.delay || 0), max: o.max, r: o.r, gr: o.gr || 0, drag: o.drag || 0, a: o.a ?? 1, fire: o.fire || 0, wind: o.wind ?? 0.16, rot: Math.random() * TAU, vr: rnd(-0.4, 0.4), v: (Math.random() * 4) | 0, ph: Math.random() * TAU });
  }
  ember(x, y, z, k) { if (this.sparks.length < this.cap * 0.3) this.sparks.push({ x, y, z, vx: rnd(-0.25, 0.4) * k, vy: rnd(0.6, 1.5) * k, vz: rnd(-0.25, 0.3) * k, g: 0.1, t: 0, max: rnd(0.8, 2), w: rnd(0.008, 0.016) * k, tail: 0.05 }); }

  // 폭발 (strikes.js 의 boom 과 같은 짜임). S: 1 = 미사일, 0.2~0.5 = 포탄·폭탄
  boom(x, z, S, water, land) {
    const q = Math.sqrt(S), n = (k) => this.num(k * q), big = S > 0.8, sp = (k, f) => { for (let i = 0; i < n(k); i++) f(Math.random() * TAU); };
    this.flares.push({ x, y: 0.7 * S, z, r: 9 * S, c: [1, 0.55, 0.2], k: 9, t: 0, max: 2 * q }, { x, y: 0.6 * S, z, r: 5 * S, c: [1, 0.9, 0.7], k: 10, t: 0, max: 0.3, spr: 1 });
    this.rings.push({ x, z, r: 4.1 * S, w: 0.24, t: 0, max: 0.75, a: 0.8 }); if (big) this.rings.push({ x, z, r: 6.4 * S, w: 0.1, t: -0.08, max: 1.3, a: 0.5 });
    if (!water || !big) {
      sp(28, (a) => { const v = rnd(0.4, 3.6) * q; this.puff('smoke', x + rnd(-0.15, 0.15) * S, rnd(0.1, 0.45) * S, z + rnd(-0.15, 0.15) * S, Math.cos(a) * v, rnd(0.6, 2.6) * q, Math.sin(a) * v, { fire: 1, r: rnd(0.32, 0.58) * S, gr: rnd(0.4, 0.7) * S, max: rnd(1.4, 2.8) * q, drag: 2.7, must: 1 }); });
      if (big) {
        sp(26, () => this.puff('smoke', x + rnd(-0.2, 0.2), 0.2, z + rnd(-0.2, 0.2), rnd(-0.15, 0.15), rnd(1.5, 3.4) * q, rnd(-0.15, 0.15), { fire: 1, r: rnd(0.28, 0.44) * S, gr: rnd(0.12, 0.22) * S, max: rnd(2.6, 4.4), drag: 0.55, delay: rnd(0.02, 0.85), must: 1 }));
        sp(34, (a) => { const v = rnd(0.25, 1.4) * q; this.puff('smoke', x + Math.cos(a) * 0.2, 0.5, z + Math.sin(a) * 0.2, Math.cos(a) * v, rnd(2.7, 3.7) * q, Math.sin(a) * v, { fire: 1, r: rnd(0.45, 0.7) * S, gr: rnd(0.2, 0.34) * S, max: rnd(3, 5), drag: 0.72, delay: rnd(0.05, 0.4), must: 1 }); });
        this.vents.push({ x, z, t: 0, max: 9, next: 0.8, k: S });
      }
    }
    if (water) {
      sp(56, (a) => { const v = rnd(0, 1.1) * q; this.puff('mist', x + rnd(-0.3, 0.3) * S, 0.1, z + rnd(-0.3, 0.3) * S, Math.cos(a) * v, rnd(1, 6.4) * q, Math.sin(a) * v, { r: rnd(0.22, 0.42) * S, gr: rnd(0.25, 0.4) * S, max: rnd(1.6, 3), drag: 1.5, a: 0.8, delay: rnd(0, 0.25), must: 1 }); });
      sp(34, (a) => { const v = rnd(2.4, 4.4) * q; this.puff('mist', x, 0.08, z, Math.cos(a) * v, 0.15, Math.sin(a) * v, { r: rnd(0.2, 0.34) * S, gr: rnd(0.36, 0.6) * S, max: rnd(1.6, 2.9), drag: 2.3, a: 0.6, must: 1 }); });
      for (let k = 0; k < 3; k++) this.rings.push({ x, z, r: (2.9 + k * 1.1) * S, w: 0.08, t: -0.18 * k - 0.1, max: 2.6, a: 0.5 });
    } else if (land) sp(36, (a) => { const v = rnd(2.8, 5.2) * q; this.puff('dust', x + Math.cos(a) * 0.2 * S, 0.12, z + Math.sin(a) * 0.2 * S, Math.cos(a) * v, rnd(0.05, 0.4), Math.sin(a) * v, { r: rnd(0.18, 0.32) * S, gr: rnd(0.4, 0.7) * S, max: rnd(1.5, 3), drag: 2.2, a: 0.7, must: 1 }); });
    sp(40, (a) => { const v = rnd(1, 5) * q; this.sparks.push({ x, y: 0.15, z, vx: Math.cos(a) * v, vy: rnd(2, 8) * q, vz: Math.sin(a) * v, g: -8.4 * q, t: 0, max: rnd(0.8, 1.9), w: rnd(0.012, 0.035) * q, tail: 0.06, wet: water }); });
    if (!water) sp(36, () => this.ember(x + rnd(-0.6, 0.6) * S, rnd(0.1, 1) * S, z + rnd(-0.6, 0.6) * S, q * 1.2));
  }
  nuke(x, z, water) {
    const c = water ? 'ash' : 'smoke', d = water ? 'mist' : 'dust', R = (k, f) => { const m = this.num(k); for (let i = 0; i < m; i++) f((i / m) * TAU + rnd(-0.08, 0.08)); };
    this.flares.push({ x, y: 4, z, r: 44, c: [1, 0.72, 0.4], k: 16, t: 0, max: 6 }, { x, y: 2, z, r: 22, c: [1, 0.92, 0.75], k: 10, t: 0, max: 1, spr: 1 });
    this.rings.push({ x, z, r: 25, w: 0.16, t: 0, max: 2.6, a: 0.9 }, { x, z, r: 29, w: 0.05, t: -0.35, max: 3.4, a: 0.7 });
    R(110, (a) => { const v = rnd(9, 17); this.puff(d, x + Math.cos(a), 0.4, z + Math.sin(a), Math.cos(a) * v, rnd(0.1, 0.5), Math.sin(a) * v, { r: rnd(0.7, 1.2), gr: rnd(0.6, 1), max: rnd(3, 5.4), drag: 1.15, a: 0.8, must: 1 }); });
    R(60, (a) => { const v = rnd(2.6, 7.3); this.puff(d, x, 0.6, z, Math.cos(a) * v, 0.4, Math.sin(a) * v, { r: rnd(0.9, 1.4), gr: rnd(0.5, 0.8), max: rnd(4, 7), drag: 1, a: 0.85, delay: rnd(0.1, 0.7), must: 1 }); });
    R(64, () => { const a = Math.random() * TAU, v = rnd(0.6, 7); this.puff(c, x, rnd(0.4, 1.4), z, Math.cos(a) * v, rnd(1.4, 4.4), Math.sin(a) * v, { fire: 1, r: rnd(1, 1.8), gr: rnd(0.8, 1.5), max: rnd(2, 3.6), drag: 1.6, must: 1 }); });
    R(120, () => { const e = Math.random(); this.puff(c, x + rnd(-0.8, 0.8) * (1.5 - e), 0.4, z + rnd(-0.8, 0.8) * (1.5 - e), rnd(-0.25, 0.25), rnd(2.7, 7), rnd(-0.25, 0.25), { fire: 1, r: rnd(0.7, 1.1), gr: rnd(0.18, 0.34), max: rnd(5, 8.5), drag: 0.42, delay: rnd(0.1, 3.4), must: 1 }); });
    R(170, () => { const a = Math.random() * TAU, e = Math.sqrt(Math.random()); this.puff(c, x + Math.cos(a) * 0.7, 1.3, z + Math.sin(a) * 0.7, Math.cos(a) * e * 2.9, rnd(5.7, 7.4) + e * 0.6, Math.sin(a) * e * 2.9, { fire: 1, r: rnd(1.1, 1.9), gr: rnd(0.35, 0.6), max: rnd(6, 10), drag: 0.55, delay: rnd(0, 0.5), must: 1 }); });
    R(90, () => { const a = Math.random() * TAU, v = rnd(3, 14); this.sparks.push({ x, y: 0.4, z, vx: Math.cos(a) * v, vy: rnd(5, 19), vz: Math.sin(a) * v, g: -10.7, t: 0, max: rnd(1.4, 3.2), w: rnd(0.03, 0.08), tail: 0.06, wet: water }); });
    R(110, () => this.ember(x + rnd(-6, 6), rnd(0, 5), z + rnd(-6, 6), 2));
    this.vents.push({ x, z, t: 0, max: 16, next: 3, k: 3 });
  }
  // 발사대에서 뿜는 김
  launch(x, z) { for (let k = 0; k < this.num(30); k++) { const a = Math.random() * TAU, v = rnd(0.4, 1.8); this.puff('white', x, 0.12, z, Math.cos(a) * v, rnd(0, 0.3), Math.sin(a) * v, { r: rnd(0.11, 0.22), gr: rnd(0.2, 0.38), max: rnd(1.6, 3.4), drag: 2, delay: rnd(0, 0.9), a: 0.75, must: 1 }); } this.flares.push({ x, y: 0.3, z, r: 3, c: [1, 0.6, 0.25], k: 5, t: 0, max: 1.5 }); }
  tracer(a, b, heavy, rebel) { if (this.shots.length < 60) this.shots.push({ a, b, t: 0, max: heavy ? 0.16 : 0.12, heavy, rebel }); }
  dust(x, z, w, h, kind) {
    const fall = kind === 'fall';
    for (let k = 0; k < this.num((fall ? 16 : 7) * Math.sqrt(w * h)); k++) { const a = Math.random() * TAU, v = rnd(0.15, fall ? 0.9 : 0.4); this.puff('dust', x + w * rnd(0.12, 0.88), rnd(0.05, fall ? 0.7 : 0.15), z + h * rnd(0.12, 0.88), Math.cos(a) * v, rnd(0.05, fall ? 0.5 : 0.22), Math.sin(a) * v, { r: rnd(0.14, 0.24), gr: rnd(0.2, 0.36) * (fall ? 1 : 0.6), max: rnd(1.4, fall ? 3.8 : 2), drag: 1.3, wind: 0.08, a: 0.62, delay: rnd(0, fall ? 0.35 : 0.1), must: 1 }); }
  }

  boxes(b) { const p = buildingProto(b); return p.boxes; }

  // ───────── 갱신 ─────────
  step(dt, speed) {
    const V = this.v, w = V.world, R = V.app.renderer, S = R.strikes, E = R.emergency, cam = V.cam, reach = cam.dist * 2.2 + 20, near = (x, z) => Math.hypot(x - cam.x, z - cam.z) < reach;
    this.t += dt;
    for (const [x, y, ww, h, kind] of w.fell.splice(0)) if (near(x, y)) this.dust(x, y, ww, h, kind);
    if ((this.scan -= dt) <= 0) { // 불난 집과 갓 무너진 자리를 다시 찾는다
      this.scan = 0.2; this.fires.length = 0; this.hot.length = 0;
      for (const b of w.buildings) if (b.burning && near(b.x, b.y)) this.fires.push(b);
      for (const r of w.ruins) if (r.burnt && !r.lean && r.age < 9 && near(r.x, r.y)) this.hot.push(r);
      const d = (b) => Math.hypot(b.x + b.w / 2 - V.eye[0], b.y + b.h / 2 - V.eye[2]); this.fires.sort((a, b) => d(a) - d(b)); if (this.fires.length > 40) this.fires.length = 40;
    }
    const go = (rate) => Math.random() < dt * rate * this.rate;
    // 굴뚝: 보이는 굴뚝이 많으면 저절로 성기게
    if (!V.emitters) { V.emitters = []; for (const c of V.chunks.values()) if (c.emit) V.emitters.push(...c.emit); this.chim = null; }
    if (!this.chim || Math.hypot(cam.x - this.cx, cam.z - this.cz) > 4 || Math.abs(cam.dist / this.cd - 1) > 0.2) { this.chim = V.emitters.filter((e) => near(e[0], e[2])); this.cx = cam.x; this.cz = cam.z; this.cd = cam.dist; }
    if (speed > 0) { const n = this.chim.length, q = Math.min(3.4, this.cap * 0.45 / 5.5 / Math.max(1, n)); for (const e of this.chim) if (Math.random() < dt * q) this.puff(e[3] ? 'grey' : 'white', e[0], e[1] + 0.03, e[2], rnd(0, 0.04), rnd(0.34, 0.5), rnd(0, 0.03), { r: rnd(0.055, 0.09), gr: rnd(0.085, 0.13), max: rnd(4.5, 6.5), drag: 0.25, a: e[3] ? 0.6 : 0.5 }); }
    for (const b of this.fires) {
      const lv = E.level(b), s = b._fs3 && b._fs3.k === buildingProto(b) ? b._fs3 : this.spots(b), q = 0.75 + 0.1 * (b.w + b.h), few = Math.min(1, 14 / this.fires.length);
      if (go((4 + 2.4 * Math.min(4, b.w * b.h)) * (0.4 + 0.6 * lv) * few)) { const p = s.at[(Math.random() * s.at.length) | 0]; this.puff('smoke', b.x + p.x, p.z / ZS + 0.4 * q, b.y + p.y, rnd(0, 0.12), rnd(0.65, 1), rnd(0, 0.08), { r: rnd(0.13, 0.2) * q, gr: rnd(0.15, 0.23), max: rnd(3.4, 5.6), drag: 0.2, a: 0.82, must: 1 }); }
      if (go(5 * lv * few)) { const p = s.at[(Math.random() * s.at.length) | 0]; this.ember(b.x + p.x, p.z / ZS + 0.2, b.y + p.y, 0.8); }
    }
    for (const r of this.hot) if (speed > 0 && go(1.5 * (1 - r.age / 9) * Math.min(4, r.w * r.h))) this.puff('grey', r.x + r.w * rnd(0.25, 0.75), 0.15, r.y + r.h * rnd(0.25, 0.75), 0.02, rnd(0.3, 0.45), 0.02, { r: rnd(0.07, 0.11), gr: 0.12, max: rnd(3.5, 5.5), drag: 0.25, a: 0.5 });
    for (const c of E.calls.values()) if (c.wet && near(c.b.x, c.b.y) && go(9)) { const s = this.spots(c.b), p = s.at[(Math.random() * s.at.length) | 0]; this.puff('white', c.b.x + p.x, p.z / ZS + 0.1, c.b.y + p.y, 0.05, rnd(0.5, 0.8), 0.03, { r: 0.13, gr: 0.26, max: rnd(1.6, 2.8), drag: 0.3, a: 0.55, must: 1 }); }
    // 미사일이 지나온 길의 연기
    for (const m of S.missiles) {
      if (m.t < 0) { m.p3 = null; continue; }
      const p = this.pos(m, m.t); if (!m.p3) { m.p3 = p; continue; }
      const d = Math.hypot(p[0] - m.p3[0], p[1] - m.p3[1], p[2] - m.p3[2]), n = Math.min(40, Math.ceil(d / 0.16));
      for (let i = 0; i < n; i++) { const u = (i + Math.random()) / n; this.puff('white', m.p3[0] + (p[0] - m.p3[0]) * u, m.p3[1] + (p[1] - m.p3[1]) * u, m.p3[2] + (p[2] - m.p3[2]) * u, rnd(-0.08, 0.08), rnd(-0.08, 0.05), rnd(-0.08, 0.08), { r: rnd(0.07, 0.11) * m.k, gr: rnd(0.09, 0.16) * m.k, max: rnd(1.8, 3.2), a: 0.7, must: 1 }); }
      m.p3 = p;
    }
    for (const v of this.vents) { v.t += dt; if (v.t < v.next) continue; v.next = v.t + 0.13 / this.rate; const u = v.t / v.max, k = v.k; this.puff('smoke', v.x + rnd(-0.25, 0.25) * k, 0.12, v.z + rnd(-0.25, 0.25) * k, 0, rnd(0.6, 1.1) * (1 - u * 0.4) * Math.sqrt(k), 0, { fire: u < 0.35 && Math.random() < 0.6 ? 0.9 : 0, r: rnd(0.17, 0.26) * (1 - u * 0.4) * k, gr: rnd(0.15, 0.24) * Math.sqrt(k), max: rnd(2.6, 4.6), drag: 0.15, a: 0.8 * (1 - u * 0.6), must: 1 }); }
    const keep = (L) => { let n = 0; for (const p of L) { p.t += dt; if (p.t < p.max) L[n++] = p; } L.length = n; };
    keep(this.P); keep(this.sparks); keep(this.rings); keep(this.flares); keep(this.shots); this.vents = this.vents.filter((v) => v.t < v.max);
    for (const p of this.P) {
      if (p.t < 0) continue;
      const k = Math.exp(-p.drag * dt), u = p.t / p.max, wd = Math.min(1, p.t * 0.6) * p.wind; p.vx *= k; p.vy *= k; p.vz *= k;
      p.x += (p.vx + wd + Math.sin(this.t * 1.7 + p.ph) * 0.05 * u) * dt; p.y += p.vy * dt; p.z += (p.vz + wd * 0.45 + Math.cos(this.t * 1.3 + p.ph) * 0.05 * u) * dt; p.r += p.gr * dt * (1 - 0.6 * u); p.rot += p.vr * dt;
    }
    for (const p of this.sparks) { p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.02 && p.vy < 0) { p.y = 0.02; p.vy *= -0.25; p.vx *= 0.4; p.vz *= 0.4; } }
  }
  spots(b) { const k = buildingProto(b); if (!b._fs3 || b._fs3.k !== k) Object.defineProperty(b, '_fs3', { value: { k, at: fireSpots(k.boxes, b.w, b.h, b.seed), top: topOf(k.boxes) / ZS }, configurable: true, writable: true, enumerable: false }); return b._fs3; }
  pos(m, t) { const [x, y, z] = this.v.app.renderer.strikes.at(m, t); return [x, z / ZS, y]; }
  // 전투기는 지나는 길의 가장 높은 건물보다 위로 난다
  planeY(p) {
    if (p.y3 === undefined) { let top = 0; const w = this.v.world; for (let k = -18; k <= 18; k++) for (const j of [-1, 0, 1]) { const x = Math.floor(p.x + k), y = Math.floor(p.y + j); if (!w.inb(x, y)) continue; const b = w.bld[w.idx(x, y)]; if (b) top = Math.max(top, topOf(buildingProto(b).boxes) / ZS); } p.y3 = Math.max(2.6, top + 0.9); }
    const u = p.t - p.T / 2; return p.y3 + u * u * 0.13;
  }

  // ───────── 그릴 것 모으기 ─────────
  add(depth, x, y, z, s, r, g, b, a, k, v, rot, ex) {
    if (this.n >= this.max) return;
    const d = this.raw, o = this.n * STRIDE; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = s; d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = a; d[o + 8] = k; d[o + 9] = v; d[o + 10] = rot; d[o + 11] = ex;
    this.key[this.n] = depth; this.ord[this.n] = this.n++;
  }
  collect() {
    const V = this.v, R = V.app.renderer, S = R.strikes, E = R.emergency, e = V.eye, f = V.fwd, t = this.t, night = V.L.night, far = V.cam.dist * 5 + 60;
    this.n = 0; const dep = (x, y, z) => (x - e[0]) * f[0] + (y - e[1]) * f[1] + (z - e[2]) * f[2], lights = [], line = (x, y, z, tx, ty, tz, w, a, kind, solid, h) => this.add(dep(x, y, z), x, y, z, w, tx, ty, tz, a, STREAK, kind, solid, h);
    for (const m of S.marks) { if (!m.r) continue; const a = m.x / 32, b = m.y / 16; this.add(9e5, (a + b) / 2, 0.012, (b - a) / 2, m.r / RS, 0, 0, 0, Math.min(1, m.t * 5) * (1 - sm(0.75, 1, m.t / m.max)) * 0.9, SCORCH, 0, m.rot, 0); }
    for (const r of this.rings) { if (r.t < 0) continue; const u = r.t / r.max, q = 1 - (1 - u) ** 2.6; this.add(8e5, r.x, 0.03, r.z, Math.max(0.05, r.r * q), 1, 0.93, 0.8, (1 - u) * r.a, RING, 0, 0, r.w); }
    for (const p of this.P) {
      if (p.t < 0) continue; const d = dep(p.x, p.y, p.z); if (d < 0.05 || d > far) continue;
      const u = p.t / p.max, a = p.a * Math.min(1, p.t * (p.fire ? 14 : 5)) * (p.fire ? 1 - sm(0.45, 1, u) : (1 - u) ** 1.2), heat = p.fire ? p.fire * 1.15 * (1 - sm(0.06, 0.62, u)) : 0;
      if (a > 0.01) this.add(d, p.x, p.y, p.z, p.r, p.c[0], p.c[1], p.c[2], a, PUFF, p.v, p.rot, heat);
    }
    for (const p of this.sparks) { const u = p.t / p.max; line(p.x, p.y, p.z, -p.vx * p.tail, -p.vy * p.tail, -p.vz * p.tail, p.w * (1 + V.cam.dist * 0.02), 1 - u * u, p.wet ? 1 : 0, 0, 1 - u); }
    for (const b of this.fires) {
      const s = this.spots(b), lv = E.level(b), q = Math.min(1.6, 0.8 + 0.12 * (b.w + b.h)) * (0.3 + 0.7 * lv), cx = b.x + b.w / 2, cz = b.y + b.h / 2;
      for (let k = 0; k < s.at.length; k++) { const p = s.at[k], x = b.x + p.x, y = p.z / ZS, z = b.y + p.y, h = 0.38 * p.s * q * (0.94 + 0.06 * Math.sin(t * 9 + k * 2)); this.add(dep(x, y, z) - 0.2, x, y, z, h, 1, 1, 1, 0.97, FLAME, Math.floor(t * 21 + k * 7.3 + b.seed) % FRAMES, k & 1 ? 1 : -1, 0.8); }
      const fl = 0.92 + 0.08 * Math.sin(t * 17 + b.seed) + 0.05 * Math.sin(t * 31), y = s.top + 0.25;
      this.add(dep(cx, y, cz) - 0.3, cx, y, cz, (0.7 + 0.25 * (b.w + b.h)) * fl, 1, 0.42, 0.12, (0.2 + 0.5 * night) * lv, GLOW, 0, 0, 0);
      lights.push([cx, y + 0.3, cz, (2.2 + 0.5 * (b.w + b.h)) * fl + s.top * 0.6, 2.4 * lv * fl, 0.95 * lv * fl, 0.24 * lv * fl]);
    }
    for (const q of this.flares) { const u = q.t / q.max, a = (1 - u) ** 2; this.add(dep(q.x, q.y, q.z) - 1, q.x, q.y, q.z, q.r * (q.spr ? 0.5 + 0.5 * u : 0.32), ...q.c, a * (q.spr ? 1 : 0.7), GLOW, 0, 0, 0); if (!q.spr) lights.unshift([q.x, q.y + 0.4, q.z, q.r, q.c[0] * q.k * a, q.c[1] * q.k * a, q.c[2] * q.k * a]); }
    for (const m of S.missiles) {
      const u = clamp(m.t / m.T, 0, 1); this.add(7e5, m.x1, 0.04, m.y1, 0.8 + (1 - u) * 1.7, 0, 0, 0, Math.sin(t * (8 + u * 22)) > -0.3 ? 0.95 : 0.4, AIM, 0, 0, 0);
      if (m.t < 0) continue; const p = this.pos(m, m.t), k = 0.9 + 0.1 * Math.sin(t * 70); this.add(dep(...p), ...p, 0.75 * m.k * k, 1, 0.62, 0.26, 1, GLOW, 0, 0, 0); lights.unshift([...p, 4.5, 3, 1.7, 0.7]);
    }
    for (const s of this.shots) { const u = s.t / s.max, h = Math.min(1, u * 1.6), d = [s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]], x = s.a[0] + d[0] * h, y = s.a[1] + d[1] * h, z = s.a[2] + d[2] * h; line(x, y, z, -d[0] * 0.4 * h, -d[1] * 0.4 * h, -d[2] * 0.4 * h, s.heavy ? 0.03 : 0.015, 1 - u * 0.4, s.rebel ? 0 : 2, 0, 0.6); }
    this.water(E, line, dep, lights, night);
    if (S.flash > 0.01 && !S.calm) this.add(-1e5, 0, 0, 0, 1, 0, 0, 0, S.long ? Math.min(1, S.flash) * 0.96 : S.flash * 0.55, FLASH, 0, 0, 0);
    // 점 광원: 세고 가까운 것 몇 개만
    const pw = (l) => (l[4] * l[3]) / (6 + Math.hypot(l[0] - V.cam.x, l[2] - V.cam.z)); this.lights = lights.sort((a, b) => pw(b) - pw(a)).slice(0, V.lite ? 2 : NL);
    const L = this.ord, K = this.key, n = this.n; L.length = n; L.sort((a, b) => K[b] - K[a]);
    for (let k = 0; k < n; k++) { const o = L[k] * STRIDE; for (let j = 0; j < STRIDE; j++) this.out[k * STRIDE + j] = this.raw[o + j]; }
  }
  // 소방차가 뿌리는 물줄기와 경광등
  water(E, line, dep, lights, night) {
    const t = this.t;
    for (const u of E.units) {
      if (u.wait > 0) continue;
      const p = E.pose(u), T = CAR[u.type], beat = (E.t * 5 + u.id * 0.37) % 1, c = u.call, b = c && c.b;
      if (u.siren) { const l = beat < 0.5, r = l ? 1 : 0.2, y = T.h / ZS * 1.2 + 0.03, f = T.L * 0.6, x = p.x + p.hx * f + p.hy * (l ? 0.03 : -0.03), z = p.y + p.hy * f - p.hx * (l ? 0.03 : -0.03); this.add(dep(x, y, z) - 0.05, x, y, z, 0.2 + night * 0.2, r, 0.22, l ? 0.15 : 1, 0.9, GLOW, 0, 0, 0); }
      if (!c || !c.wet || u.phase !== 'work' || u.type === 'ambulance' || u.t < 0.5) continue;
      const s = this.spots(b), tx = b.x + b.w / 2, tz = b.y + b.h / 2, ty = Math.min(s.top + 0.1, 3.2), x = p.x, y = T.h / ZS + 0.08, z = p.y, d = Math.hypot(tx - x, tz - z), grow = clamp((u.t - 0.5) * 1.8, 0, 1), up = 0.35 + d * 0.3 + Math.max(0, ty - y) * 0.35, N = 14;
      const at = (q) => [x + (tx - x) * q, y + (ty - y) * q + 4 * up * q * (1 - q), z + (tz - z) * q];
      for (let k = 0; k < N; k++) { const a = at(k / N * grow), e = at((k + 1.15) / N * grow); line(...a, e[0] - a[0], e[1] - a[1], e[2] - a[2], 0.026 + k * 0.0026, 0.8 - k * 0.02, 1, 1, 0); }
      for (let k = 0; k < 9; k++) { const q = ((t * 1.5 + k / 9) % 1) * grow, a = at(q); line(a[0] + Math.sin(k * 12.9) * 0.06 * q, a[1], a[2] + Math.cos(k * 7.7) * 0.06 * q, 0.02, -0.05, 0.02, 0.016, 0.9, 1, 1, 0); }
    }
  }

  // ───────── 그리기 ─────────
  lightUniforms(P) { const gl = this.gl, L = this.lights; gl.uniform1i(P.u('uPN'), L.length); if (L.length) { gl.uniform4fv(P.u('uPL'), L.flatMap((l) => l.slice(0, 4))); gl.uniform3fv(P.u('uPC'), L.flatMap((l) => l.slice(4, 7))); } }
  drawSolids(common) {
    const S = this.v.app.renderer.strikes, gl = this.gl; if (!S.missiles.length && !S.planes.length) return;
    common(this.solid);
    const put = (mesh, p, d, s, tint, roll = 0) => { // d = 앞 방향
      const l = Math.hypot(...d) || 1, f = d.map((v) => v / l); let r = [-f[2], 0, f[0]]; const rl = Math.hypot(...r); r = rl < 0.01 ? [0, 0, 1] : r.map((v) => v / rl);
      const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], c = Math.cos(roll), n = Math.sin(roll), U = u.map((v, k) => v * c + r[k] * n), Q = r.map((v, k) => v * c - u[k] * n);
      gl.uniformMatrix4fv(this.solid.u('uM'), false, [...f.map((v) => v * s), 0, ...U.map((v) => v * s), 0, ...Q.map((v) => v * s), 0, ...p, 1]); gl.uniform3fv(this.solid.u('uTintC'), tint); gl.bindVertexArray(mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, mesh.n);
    };
    for (const m of S.missiles) { if (m.t < 0) continue; const a = this.pos(m, m.t), b = this.pos(m, Math.min(m.T, m.t + 0.03)), c = this.pos(m, Math.max(0, m.t - 0.03)); put(this.mesh.missile, a, [b[0] - c[0], b[1] - c[1] + 1e-4, b[2] - c[2]], 1.25 * m.k, m.nuke ? [0.95, 0.7, 0.05] : [0.75, 0.1, 0.08]); }
    for (const p of S.planes) {
      if (p.t < 0) continue; const u = p.t - p.T / 2, dir = p.rebel ? -1 : 1, y = this.planeY(p), x = p.x + u * 7.2 * dir;
      put(this.mesh.plane, [x, y, p.y], [dir, u * 0.05, 0], 1.6, p.rebel ? [0.8, 0.12, 0.08] : [0.2, 0.36, 0.62], Math.sin(u * 1.3) * 0.16);
      if (p.drop && u < 0 && u > -0.62) { const q = 1 + u / 0.62; put(this.mesh.bomb, [p.x + u * 7.2 * dir * (1 - q * 0.3), y * (1 - q * q), p.y], [dir, -q * 2, 0], 1.5, [0, 0, 0]); }
    }
  }
  draw(common) {
    if (!this.n) return;
    const gl = this.gl, P = this.prog, V = this.v;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.out, 0, this.n * STRIDE);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.tPuff); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.tFlame);
    common(P); gl.uniform1i(P.u('uPuff'), 3); gl.uniform1i(P.u('uFlame'), 4); gl.uniform3fv(P.u('uRight'), V.right); gl.uniform3fv(P.u('uUp'), V.up); gl.uniform3fv(P.u('uFwd'), V.fwd);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    gl.bindVertexArray(this.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.n);
    gl.disable(gl.BLEND); gl.depthMask(true);
  }
}
