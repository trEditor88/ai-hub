// 진짜처럼 보이게 하는 효과 묶음: 재질 결·요철·광택, 틈새 그늘, 번지는 그림자, 바닥에 비친 창, 빛줄기.
// 원칙 두 가지. ① 난수는 전부 "교실 안 자리"로만 정해서 같은 물건은 어제와 오늘이 똑같이 나온다. ② 세 단계(2 전부, 1 가볍게, 0 예전 화면)라 느린 기기는 내려간다.
import * as T from 'three';

// 색마다 어떤 재질인지. kit.js 가 꼭짓점에 적어 둔다. 0 플라스틱, 1 니스 칠한 나무, 2 벽, 3 유광 벽, 4 칠한 철판, 5 천
export const KIND = new Map();
export const kinds = (n, ...cs) => cs.forEach(c => KIND.set(c, n));

/* ---------- 결 그림 한 장(256, 이어 붙는 무늬). r 굵은 얼룩, g 나뭇결, b 고운 알갱이, a 천 ---------- */
function noiseTex() {
  const s = 256, d = new Uint8Array(s * s * 4); let seed = 20261229; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const field = (nx, ny) => { const g = Float32Array.from({ length: nx * ny }, R); return (u, v) => { const x = u * nx, y = v * ny, i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const q = (m, n) => g[((n % ny + ny) % ny) * nx + (m % nx + nx) % nx]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; }; };
  const f1 = field(5, 5), f2 = field(11, 11), f3 = field(23, 23), w1 = field(3, 40), w2 = field(6, 96), w3 = field(14, 200), g1 = field(90, 90), g2 = field(190, 190);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const u = x / s, v = y / s, k = (y * s + x) * 4, warp = (f1(u, v) - .5) * .05;
    d[k] = 255 * (f1(u, v) * .5 + f2(u, v) * .3 + f3(u, v) * .2); d[k + 1] = 255 * (w1(u, v + warp) * .4 + w2(u, v + warp) * .35 + w3(u, v) * .25);
    d[k + 2] = 255 * (g1(u, v) * .5 + g2(u, v) * .5); d[k + 3] = 255 * (.5 + .25 * Math.sin(u * Math.PI * 128) + .25 * Math.sin(v * Math.PI * 128));
  }
  const t = new T.DataTexture(d, s, s); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 1; t.needsUpdate = true; return t;
}

/* ---------- 교실을 작은 칸으로 나눈 지도(칸 하나 6cm 남짓). r 가까운 막힘, g 넓은 막힘, b 햇빛이 닿는지, a 튕긴 빛 ---------- */
export const GRID = { n: [112, 48, 104], o: [-3.65, -.15, -3.35], s: [7.3, 3, 6.7] }, SUN = [-9, 6.1, -2.6];
const [NX, NY, NZ] = GRID.n, N = NX * NY * NZ, SX = NX, SY = NX * NY; // 칸 번호 = x + y*NX + z*NX*NY
let A, B, C2; // 다시 쓰는 작업 칸
function boxBlur(src, dst, r) { // 세 방향으로 한 번씩
  const w = 1 / (2 * r + 1), run = (a, b, len, st, n1, s1, n2, s2) => { for (let i = 0; i < n1; i++) for (let j = 0; j < n2; j++) { const o = i * s1 + j * s2, e = o + (len - 1) * st; let sum = a[o] * (r + 1); for (let k = 1; k <= r; k++) sum += a[o + Math.min(k, len - 1) * st]; for (let k = 0, p = o; k < len; k++, p += st) { b[p] = sum * w; sum += a[k + r + 1 < len ? p + (r + 1) * st : e] - a[k - r >= 0 ? p - r * st : o]; } } };
  run(src, dst, NX, 1, NY, SX, NZ, SY); run(dst, C2, NY, SX, NX, 1, NZ, SY); run(C2, dst, NZ, SY, NX, 1, NY, SX);
}
export function volume(root, old) {
  A ??= new Float32Array(N); B ??= new Float32Array(N); C2 ??= new Float32Array(N); A.fill(0);
  const kx = NX / GRID.s[0], ky = NY / GRID.s[1], kz = NZ / GRID.s[2], [ox, oy, oz] = GRID.o, step = .042;
  root.traverse(m => { // 겉면을 촘촘히 찍어 칸을 채운다
    if (!m.isMesh || !m.userData.solid) return; const p = m.geometry.attributes.position.array, ix = m.geometry.index.array;
    for (let t = 0; t < ix.length; t += 3) {
      let a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3; const L = (i, j) => (p[i] - p[j]) ** 2 + (p[i + 1] - p[j + 1]) ** 2 + (p[i + 2] - p[j + 2]) ** 2, l0 = L(a, b), l1 = L(b, c), l2 = L(c, a);
      if (l1 > l0 && l1 >= l2) [a, b, c] = [b, c, a]; else if (l2 > l0) [a, b, c] = [c, a, b]; const len = Math.sqrt(Math.max(l0, l1, l2)); // a-b 를 가장 긴 변으로. 가늘고 긴 세모를 헛되이 많이 찍지 않게
      const ax = p[a], ay = p[a + 1], az = p[a + 2], ux = p[b] - ax, uy = p[b + 1] - ay, uz = p[b + 2] - az, vx = p[c] - ax, vy = p[c + 1] - ay, vz = p[c + 2] - az;
      const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; if (area < 1e-7) continue;
      const n = Math.ceil(len / step), k = Math.ceil(area * 2 / len / step), w = area / (n * k) * kx * ky;
      for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) {
        let u = (i + .5) / n, v = (j + .5) / k; if (u + v > 1) { u = 1 - u; v = 1 - v; } // 네모로 찍고 접으면 세모에 고르게 놓인다
        const x = (ax + ux * u + vx * v - ox) * kx - .5, y = (ay + uy * u + vy * v - oy) * ky - .5, z = (az + uz * u + vz * v - oz) * kz - .5, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
        if (X < 0 || Y < 0 || Z < 0 || X > NX - 2 || Y > NY - 2 || Z > NZ - 2) continue; const fx = x - X, fy = y - Y, fz = z - Z, q = X + Y * SX + Z * SY, a0 = w * (1 - fz), a1 = w * fz, e00 = (1 - fx) * (1 - fy), e10 = fx * (1 - fy), e01 = (1 - fx) * fy, e11 = fx * fy;
        A[q] += a0 * e00; A[q + 1] += a0 * e10; A[q + SX] += a0 * e01; A[q + SX + 1] += a0 * e11; A[q + SY] += a1 * e00; A[q + SY + 1] += a1 * e10; A[q + SY + SX] += a1 * e01; A[q + SY + SX + 1] += a1 * e11;
      }
    }
  });
  for (let i = 0; i < N; i++) if (A[i] > 1) A[i] = 1;
  const out = old ? old.image.data : new Uint8Array(N * 4), b8 = v => v > 1 ? 255 : v * 255;
  boxBlur(A, B, 1); for (let i = 0; i < N; i++) out[i * 4] = b8(B[i] * 1.6);
  boxBlur(A, B, 3); const D = new Float32Array(N); boxBlur(B, D, 3); for (let i = 0; i < N; i++) out[i * 4 + 1] = b8(D[i] * 2.5);
  // 햇빛: 창문에서 안쪽으로 한 줄씩 밀면서 막힌 칸에서 끊는다. B = 닿은 햇빛
  const sy = -SUN[1] / -SUN[0] * ky / kx, sz = SUN[2] / SUN[0] * kz / kx, yF = Math.floor(sy), yf = sy - yF, zF = Math.floor(-sz), zf = -sz - zF, top = Math.floor((2.68 - oy) * ky);
  for (let z = 0; z < NZ; z++) for (let y = 0; y < NY; y++) { const base = y * SX + z * SY; B[base] = y < top ? 1 : 0; }
  for (let x = 1; x < NX; x++) for (let z = 0; z < NZ; z++) for (let y = 0; y < NY; y++) {
    const y0 = y + yF, z0 = z + zF, i = x + y * SX + z * SY; if (y0 + 1 >= top || z0 < 0 || z0 + 1 >= NZ) { B[i] = 0; continue; }
    const p = x - 1 + y0 * SX + z0 * SY, g = q => { const o = 1 - A[q] * 1.8; return o > 0 ? B[q] * o : 0; };
    B[i] = (g(p) * (1 - yf) + g(p + SX) * yf) * (1 - zf) + (g(p + SY) * (1 - yf) + g(p + SY + SX) * yf) * zf;
  }
  for (let i = 0; i < N; i++) { out[i * 4 + 2] = b8(B[i]); D[i] = B[i] * A[i]; }
  boxBlur(D, B, 6); boxBlur(B, D, 5); for (let i = 0; i < N; i++) out[i * 4 + 3] = b8(D[i] * 12);
  const t = old || new T.Data3DTexture(out, NX, NY, NZ); t.format = T.RGBAFormat; t.type = T.UnsignedByteType; t.minFilter = t.magFilter = T.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

/* ---------- 셰이더 ---------- */
export const U = { uVol: { value: null }, uNoise: { value: null }, uOrg: { value: new T.Vector2() }, uSky: { value: new T.Color('#fff') }, uWin: { value: 1 }, uSunC: { value: new T.Color('#ffd9a0') }, uFog: { value: 0 }, uUp: { value: new T.Vector4(1, 1, 1, 1) } }; // uUp = 벽이 서 있는 정도(창, 복도, 칠판, 뒤)
export const look = { tier: 0 }; // main.js 가 켠다. 옛 main.js 가 캐시에 남은 기기는 예전 화면 그대로 돌아간다
const COMMON = `
uniform highp sampler3D uVol; uniform sampler2D uNoise; uniform vec2 uOrg; uniform vec3 uSky, uSunC; uniform float uWin; uniform vec4 uUp;
varying vec3 vWP; varying vec3 vWN; varying vec2 vU; varying float vK;
const vec3 VO = vec3(${GRID.o.map(v => v.toFixed(3))}), VS = vec3(${GRID.s.map(v => v.toFixed(3))});
vec4 vol(vec3 p){ return texture(uVol, (p - VO) / VS); }
float ign(){ vec2 p = floor(gl_FragCoord.xy - uOrg); return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float gHeight, gGloss, gRough;
`;
// 가까이 있는 것끼리는 또렷하고 멀수록 번지는 그림자
const SOFT = `
float softShadow(sampler2D m, vec3 c, float size){
  float a = ign() * 6.2832, blk = 0., n = 0.; mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a));
  for(int i = 0; i < 9; i++){ float f = (float(i) + .5) / 9., t = float(i) * 2.39996; float d = unpackRGBAToDepth(texture2D(m, c.xy + r * vec2(cos(t), sin(t)) * sqrt(f) * .008)); if(d < c.z - .0012){ blk += d; n++; } }
  if(n < .5) return 1.; if(n > 8.5) return 0.;
  float w = clamp((c.z - blk / n) * .05, .0007, .008), s = 0.;
  for(int i = 0; i < 16; i++){ float f = (float(i) + .5) / 16., t = float(i) * 2.39996 + 1.; s += step(c.z - w * .16, unpackRGBAToDepth(texture2D(m, c.xy + r * vec2(cos(t), sin(t)) * sqrt(f) * w))); }
  return s / 16.;
}
`;
const PATTERN = `
{ vec2 u = vU; vec4 a = texture2D(uNoise, u * vec2(.55, 1.6)); vec4 b = texture2D(uNoise, u * .37 + .31); vec4 c = texture2D(uNoise, u * 3.1);
  float k = floor(vK + .5); vec3 m = vec3(1.); gHeight = 0.; gGloss = .35; gRough = .6;
  #ifdef FLOOR
  { // 마루: 널마다 결이 다르고, 이음매가 파이고, 많이 밟은 데는 니스가 닳았다
    vec2 q = vec2(vMapUv.x * 18., vMapUv.y * 5.); float id = floor(q.x); q.y += mod(id, 2.) * .5; float seg = floor(q.y); vec2 f = fract(q);
    float h = fract(sin(id * 12.99 + seg * 78.23) * 43758.5); vec2 g = vec2(vWP.z * .5 + h * 7., vWP.x * 1.5 + h * 3.); vec4 w = texture2D(uNoise, g), w2 = texture2D(uNoise, g * vec2(2., 3.));
    float e = min(min(f.x, 1. - f.x) * .378, min(f.y, 1. - f.y) * 1.24), gr = smoothstep(-.002, .006 + fwidth(e), e);
    m = vec3(1. + (w.g - .5) * .42 + (w2.g - .5) * .16) * mix(vec3(1.), vec3(1.04, .98, .9), w.r); m *= mix(.62, 1., gr); m *= .95 + .1 * b.r;
    gHeight = (w2.g - .5) * .0003; gGloss = mix(.75, 1.5, smoothstep(.62, .36, b.r)) * mix(.3, 1., gr); gRough = mix(.5, .26, smoothstep(.62, .36, b.r)) + (w2.g - .5) * .14; }
  #else
  if(k == 1.){ m = vec3(1. + (a.g - .5) * .5 + (c.g - .5) * .14); m *= mix(vec3(1.), vec3(.97, .93, .86), b.r * .6); gHeight = (a.g - .5) * .0011; gGloss = 1.; gRough = .4 + (a.g - .5) * .3; }
  else if(k == 2.){ m = vec3(1. + (b.r - .5) * .09 + (c.r - .5) * .035); gHeight = (c.b - .5) * .0022; gGloss = .12; gRough = .92; }
  else if(k == 3.){ m = vec3(1. + (b.r - .5) * .1 + (c.r - .5) * .04); gHeight = (c.b - .5) * .0016 + (b.r - .5) * .003; gGloss = .7; gRough = .45; }
  else if(k == 4.){ m = vec3(1. + (b.r - .5) * .08); gHeight = (b.r - .5) * .004 + (c.b - .5) * .0004; gGloss = 1.; gRough = .36 + (b.r - .5) * .2; }
  else if(k == 5.){ vec4 t = texture2D(uNoise, u * 1.9); m = vec3(1. + (t.a - .5) * .22 + (b.r - .5) * .1); gHeight = (t.a - .5) * .0016; gGloss = .05; gRough = .97; }
  else if(k == 6.){ m = vec3(1. + (b.r - .5) * .03); gGloss = .25; gRough = .8; }
  else { m = vec3(1. + (b.r - .5) * .05); gHeight = (c.b - .5) * .0003; gGloss = .6; gRough = .5; }
  #endif
  diffuseColor.rgb *= m; }
`;
const BUMP = `
{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec2 dh = vec2(dFdx(gHeight), dFdy(gHeight)); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
  vec3 g = sign(det) * (dh.x * r1 + dh.y * r2); normal = normalize(abs(det) * normal - g); }
`;
// 틈새 그늘 + 창에서 들어오는 부드러운 빛 + 햇빛이 튕겨 온 빛 + 창이 비친 자국
const AMBIENT = `
{ // 접힌 벽 앞에서는 그 벽에 있던 물건 그늘을 뺀다. 안 그러면 바닥에 까닭 없는 얼룩이 남아 가짜 단서가 된다
  vec4 wd = vec4(vWP.x + 3.4, 3.4 - vWP.x, vWP.z + 3.1, 3.1 - vWP.z), wf = mix(smoothstep(.35, 1.35, wd), vec4(1.), uUp); float up = wf.x * wf.y * wf.z * wf.w;
  vec3 n = normalize(vWN); vec4 v1 = vol(vWP + n * .10), v2 = vol(vWP + n * .27);
  float near = max(0., v1.r - .16), wide = max(0., v1.g - .30) * .9 + max(0., v2.g - .17) * 1.35; float ao = 1. / (1. + near * 1.1 + wide * 1.25); ao = mix(1., ao, mix(.25, 1., up));
  vec3 wp = vec3(-3.4, 1.65, clamp(vWP.z, -2.6, 2.6)) - vWP; float d2 = dot(wp, wp), nl = dot(n, wp) / sqrt(d2 + .01); float win = max(0., nl * .55 + .45) / (1. + d2 * .13);
  vec3 tint = mix(vec3(.93, .82, .74), vec3(1.), ao); float base = .8 + win * .75 * mix(1., uWin, .4);
  #if defined(USE_MAP) && !defined(FLOOR)
  base = max(base, 1.) * 1.12; ao = mix(1., ao, .5); // 칠판 글씨·시간표처럼 읽어야 하는 그림은 덜 어둡게
  #endif
  reflectedLight.indirectDiffuse *= ao * tint * base;
  reflectedLight.indirectDiffuse += material.diffuseColor * uSunC * v1.a * .5 * ao; reflectedLight.directDiffuse *= mix(.72, 1., ao);
  #ifdef WINSPEC
  vec3 V = normalize(cameraPosition - vWP), Nw = inverseTransformDirection(normal, viewMatrix), R = reflect(-V, normalize(mix(n, Nw, .55)));
  if(R.x < -.02 && gGloss > .1 && abs(vWP.x) < 3.4 && abs(vWP.z) < 3.1){ float t = (-3.42 - vWP.x) / R.x; vec3 h = vWP + R * t; float s = .05 + gRough * t * .32;
    float yy = smoothstep(.95 - s, .95 + s, h.y) * (1. - smoothstep(2.3 - s, 2.3 + s, h.y)), zz = 0.; for(int i = -1; i < 2; i++){ float c = abs(h.z - float(i) * 1.95); zz += 1. - smoothstep(.75 - s, .75 + s, c); }
    float o = yy * zz; if(o > .004){ float bl = 0.; for(int i = 0; i < 7; i++){ float q = mix(.16 / t, (t - .1) / t, (float(i) + .5) / 7.); bl += vol(vWP + n * .05 + R * t * q).r; } bl += vol(h + vec3(.13, 0., 0.)).r * 1.5;
      float fr = .05 + .95 * pow(1. - max(0., dot(V, normalize(Nw))), 5.); reflectedLight.indirectSpecular += uSky * uWin * o * exp(-bl * 2.2) * min(fr * 2.6, .55) * gGloss * 1.5 * (1. - gRough * .55); } }
  #endif
}
`;
function patch(mat, opt = {}) {
  mat.userData.opt = opt;
  mat.customProgramCacheKey = () => 'look' + look.tier + (opt.floor ? 'f' : '') + (opt.attr ? 'a' : '');
  mat.onBeforeCompile = s => {
    if (!look.tier) return; Object.assign(s.uniforms, U); const full = look.tier > 1, defs = (opt.floor ? '#define FLOOR\n' : '') + (full ? '#define WINSPEC\n' : '');
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying vec2 vU; varying float vK;\n${opt.attr ? 'attribute vec2 aU; attribute float aK;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal); ${opt.attr ? 'vU = aU; vK = aK;' : 'vU = vec2(vWP.x + vWP.z, vWP.y); vK = 6.;'}`);
    let sh = T.ShaderChunk.shadowmap_pars_fragment;
    if (full) sh = sh.replace('float getShadow( sampler2D shadowMap', SOFT + 'float getShadow( sampler2D shadowMap').replace('if ( frustumTest ) {', 'if ( frustumTest ) { return softShadow( shadowMap, shadowCoord.xyz, shadowMapSize.x );');
    s.fragmentShader = defs + s.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON).replace('#include <shadowmap_pars_fragment>', sh)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + PATTERN).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, .16, 1.);')
      .replace('#include <normal_fragment_maps>', BUMP).replace('#include <aomap_fragment>', AMBIENT);
  };
  return mat;
}
const used = new Set(); export const enhance = (mat, opt) => { used.add(patch(mat, opt)); return mat; };

/* ---------- 빛줄기: 창가 쪽 공기만 상자로 두고 그 안을 짧게 걸으며 햇빛 칸을 더한다 ---------- */
const FOGBOX = [[-3.38, .01, -3.08], [.55, 2.5, 3.08]];
let fogMesh; const fogGeo = () => { const [a, b] = FOGBOX, g = new T.BoxGeometry(b[0] - a[0], b[1] - a[1], b[2] - a[2]); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g; };
export function fog() { // 두 교실이 재질 하나를 같이 쓴다
  const [a, b] = FOGBOX; if (fogMesh) return fogMesh.clone();
  const m = fogMesh = new T.Mesh(fogGeo(), new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform highp sampler3D uVol; uniform vec2 uOrg; uniform vec3 uSunC; uniform float uFog; varying vec3 p;
const vec3 VO = vec3(${GRID.o.map(v => v.toFixed(3))}), VS = vec3(${GRID.s.map(v => v.toFixed(3))}), LO = vec3(${a}), HI = vec3(${b});
void main(){ vec3 d = normalize(p - cameraPosition), q = max((LO - p) / d, (HI - p) / d); float t = min(q.x, min(q.y, q.z)); if(t < .01) discard;
  float j = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy - uOrg), vec2(.06711056, .00583715)))), st = t / 18., s = 0., T = 1.;
  for(int i = 0; i < 18; i++){ vec4 v = texture(uVol, (p + d * st * (float(i) + .3 + j * .4) - VO) / VS); s += v.b * st * T; T *= 1. - smoothstep(.35, .75, v.r); }
  float phase = .75 + .5 * max(0., dot(d, normalize(vec3(-9., 6.1, -2.6)))); gl_FragColor = vec4(uSunC * (1. - exp(-s * uFog)) * phase, 1.); }` }));
  m.renderOrder = 9; m.frustumCulled = false; return m.clone();
}

// 지금 그릴 교실의 값을 넣는다. 재질은 두 교실이 같이 쓰므로 그리기 직전에 부른다.
const SKY = { sun: ['#eaf4ff', 1.15, .26], cloud: ['#e6edf2', .8, .05], rain: ['#cfdbe6', .55, 0], snow: ['#f2f7ff', 1, .1] };
export function use(room, x, y) { U.uNoise.value ??= noiseTex(); U.uVol.value = room.vol; U.uOrg.value.set(x, y); const k = SKY[room.state.sky]; U.uSky.value.set(k[0]); U.uWin.value = k[1]; U.uFog.value = k[2]; const z = room.zones; U.uUp.value.set(z.window.scale.y, z.hall.scale.y, z.front.scale.y, z.back.scale.y); U.uSunC.value.set(room.state.sky === 'sun' ? '#ffd9a0' : '#dfe8f2'); if (room.fog) room.fog.visible = look.tier > 1 && k[2] > 0; }
export function setTier(n) { look.tier = n; for (const m of used) m.needsUpdate = true; }
