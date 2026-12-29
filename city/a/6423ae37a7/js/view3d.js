// 3D 보기 — 같은 도시를 진짜 3D 로 돌려 본다 (WebGL2, 외부 라이브러리 없음).
//  · 건물·나무: 2D 그림 코드가 가진 3D 좌표를 그대로 받아 적어 만든 모델 (cap3d.js → v3d_mesh.js)
//  · 땅·도로·선로·물: 칸 정보를 담은 작은 텍스처 한 장을 셰이더가 읽어 그 자리에서 그린다 → 아무리 확대해도 선명하다
//  · 해 방향에 따른 그림자(섀도 맵), 낮·노을·밤, 밤의 창문 불빛과 가로등, 달리는 차와 전조등
//  · 연기·불·폭발·먼지·미사일·소방차 물줄기는 v3d_fx.js
// 게임 규칙·저장 형식은 건드리지 않는다. 시뮬레이션은 그대로 돌고, 이 파일은 보여 주기만 한다.
import { W, H, isHW, TERRAIN } from './config.js';
import { TYPES as CAR } from './vehicles.js';
import { Cars3D } from './v3d_cars.js';
import { Movers3D } from './v3d_movers.js';
import { joins } from './traffic.js';
import { CRATER_GLSL, MAX3D, craterUniforms } from './scars.js';
import { Bridges } from './v3d_bridge.js';
import { Street3D } from './v3d_street.js';
import { Rain3D } from './v3d_rain.js';
import { ZS } from './cap3d.js';
import { VB, CHUNK, chunkSigs, buildChunk, buildingProto } from './v3d_mesh.js';
import { FX3D, LIGHT_GLSL } from './v3d_fx.js';
import { INST_VS } from './v3d_inst.js';
import { Land, doubled, blur } from './v3d_land.js';
import { keyOf, isField, releaseKeys } from './keys.js';

const DEG = Math.PI / 180, FOV = 34 * DEG;
const DAY_CYCLE = 480, DAY_PART = 0.72; // render.js 와 같은 하루 길이·낮 비율
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (v) => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ───────── 4×4 행렬 (열 우선) ─────────
const M = {
  persp(fovy, asp, n, f) { const t = 1 / Math.tan(fovy / 2), o = new Float32Array(16); o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = (2 * f * n) / (n - f); return o; },
  ortho(l, r, b, t, n, f) { const o = new Float32Array(16); o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n); o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); o[15] = 1; return o; },
  look(e, c, up) {
    let fx = c[0] - e[0], fy = c[1] - e[1], fz = c[2] - e[2]; const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
    let sx = fy * up[2] - fz * up[1], sy = fz * up[0] - fx * up[2], sz = fx * up[1] - fy * up[0]; const sl = Math.hypot(sx, sy, sz); sx /= sl; sy /= sl; sz /= sl;
    const ux = sy * fz - sz * fy, uy = sz * fx - sx * fz, uz = sx * fy - sy * fx;
    return new Float32Array([sx, ux, -fx, 0, sy, uy, -fy, 0, sz, uz, -fz, 0, -(sx * e[0] + sy * e[1] + sz * e[2]), -(ux * e[0] + uy * e[1] + uz * e[2]), fx * e[0] + fy * e[1] + fz * e[2], 1]);
  },
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
};

// ───────── 셰이더 ─────────
const COMMON = `#version 300 es
precision highp float; precision highp sampler2DShadow;
uniform vec3 uSun, uSunCol, uAmbSky, uAmbGnd, uFogCol, uCam, uSkyRef, uZen, uHor;
uniform float uCloud, uWet, uCover, uFogDen, uNight, uTime, uShadowOn, uLit, uSTex;
uniform mat4 uSVP; uniform sampler2DShadow uShadow;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 11.7; a *= .5; } return s; }
float shadowAt(vec3 wp, float ndl){
  if (uShadowOn < .5) return 1.;
  vec4 sp = uSVP * vec4(wp, 1.); vec3 c = sp.xyz * .5 + .5;
  if (c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. || c.z > 1.) return 1.;
  float bias = mix(.0028, .0008, ndl), s = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += texture(uShadow, vec3(c.xy + vec2(x, y) * uSTex, c.z - bias));
  vec2 e = abs(c.xy - .5) * 2.;
  return mix(s / 9., 1., smoothstep(.88, 1., max(e.x, e.y)));
}
vec3 skyAt(vec3 r){ return mix(uFogCol, mix(uHor, uZen, pow(clamp(r.y, 0., 1.), .45)), smoothstep(-.02, .06, r.y)); }
// 땅에 흘러가는 구름 그늘
float cloudShade(vec2 p){ float d = vnoise(p * .04 + uTime * vec2(.03, .012)) * .66 + vnoise(p * .1 - uTime * .015 + 7.) * .34; return 1. - .5 * (1. - uNight) * smoothstep(mix(.66, .3, uCloud), mix(.84, .6, uCloud), d); }
${LIGHT_GLSL}vec3 lit(vec3 alb, vec3 n, vec3 wp, float ao, float wrap){
  float d = dot(n, uSun), ndl = clamp(d * (1. - wrap) + wrap, 0., 1.);
  float sh = shadowAt(wp + n * .03, max(d, 0.));
  vec3 amb = mix(uAmbGnd, uAmbSky, n.y * .5 + .5) * ao;
  return alb * (amb + uSunCol * ndl * mix(1., sh, uShadowOn) * cloudShade(wp.xz) + glowAt(wp, n));
}
vec3 fogged(vec3 c, vec3 wp){ vec3 v = wp - uCam; float d = length(v); return mix(c, uFogCol + uSunCol * pow(max(dot(v / d, uSun), 0.), 5.) * .09 * (1. - uNight), 1. - exp(-pow(d * uFogDen, 1.5))); }
vec3 tone(vec3 x){ x *= .56; vec3 a = x * (2.51 * x + .03), b = x * (2.43 * x + .59) + .14; return pow(clamp(a / b, 0., 1.), vec3(1. / 2.2)); }
vec3 lin(vec3 c){ return c * (c * (c * .305306011 + .682171111) + .012522878); }
`;

const MESH_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec4 aCol; layout(location=3) in vec4 aUV;
uniform mat4 uVP; uniform float uTime, uDepth;
out vec3 vW; out vec3 vN; out vec4 vC; out vec2 vUV; flat out float vMat; flat out float vSeed; flat out vec2 vFr;
void main(){
  float mat = floor(aNrm.w * 127. + .5); vec3 p = aPos;
  if (mat == 3.) { float w = aUV.x / 256., ph = uTime * 1.7 + p.x * 1.3 + p.z * 1.7; p.xz += vec2(sin(ph), cos(ph * .8)) * .014 * w; }
  if (mat == 4.) { vec2 o = aUV.xy / 20000. - 1.; float a = aUV.z > 65000. ? aUV.z : uTime * 2.4 + aUV.z * .37;
    vec2 r = vec2(o.x * cos(a) - o.y * sin(a), o.x * sin(a) + o.y * cos(a)); p += vec3(.7071, 0., -.7071) * r.x + vec3(0., 1., 0.) * r.y + vec3(.02, 0., .02); }
  vW = p; vN = aNrm.xyz; vC = aCol; vUV = aUV.xy / 256.; vMat = mat; vSeed = aUV.z;
  vFr = vec2(floor(aUV.w / 256.), mod(aUV.w, 256.)) / 255.;
  gl_Position = uVP * vec4(p, 1.);
  if (uDepth > .5 && (mat == 1. || mat == 2.)) gl_Position = vec4(2., 2., 2., 1.);
}`;
const MESH_FS = COMMON + `
in vec3 vW; in vec3 vN; in vec4 vC; in vec2 vUV; flat in float vMat; flat in float vSeed; flat in vec2 vFr;
out vec4 o;
void main(){
  vec3 n = normalize(vN), V = normalize(uCam - vW);
  if (dot(n, V) < 0.) n = -n;
  vec3 alb = lin(vC.rgb), em = vec3(0.); float ao = vC.a, wrap = 0.;
  if (vMat == 1.) { // 창문 격자: 칸마다 유리 한 장, 밤에는 일부만 불이 켜진다
    vec2 cell = floor(vUV), f = fract(vUV) - .5;
    if (abs(f.x) > vFr.x * .5 || abs(f.y) > vFr.y * .5) discard;
    float h = hash(cell + vSeed * .137), h2 = hash(cell * 1.7 + vSeed * .31), fr = pow(1. - max(dot(n, V), 0.), 3.), wall = smoothstep(.62, .9, vFr.x) * smoothstep(.5, .8, vFr.y);
    // 낮: 창마다 유리가 아주 조금씩 기울어 하늘·건너편·해가 다르게 비친다. 통유리 건물일수록 많이 비친다
    vec3 g = normalize(n + (vec3(h, hash(cell + 9.1), h2) - .5) * .05), rf = reflect(-V, g);
    vec3 env = rf.y > 0. ? skyAt(rf) * (.8 + .35 * fbm(rf.xz / (rf.y + .3) * 1.5 + uTime * .006)) : mix(uFogCol * .5, uAmbGnd * .6, clamp(-rf.y * 3., 0., 1.));
    alb = mix(alb * .55, vec3(.02), wall * .5);
    em = env * (.10 + .22 * wall + .62 * fr) * (h2 < .2 ? .55 : 1.) + uSunCol * pow(max(dot(rf, uSun), 0.), 420.) * 5. * shadowAt(vW + n * .03, 1.);
    // 밤: 창마다 켜지는 때·밝기·빛깔이 다르고, 사무실은 한 층이 통째로 켜져 있기도 하다
    float busy = .55 + .9 * hash(vec2(vSeed, 4.7)), on = step(h, uLit * busy + .06 * sin(uTime * .03 + h2 * 6.283)), floorOn = wall * step(hash(vec2(cell.y, vSeed)), .16) * step(h, .9);
    vec3 lampC = h2 < .5 ? vec3(1., .66, .33) : h2 < .78 ? vec3(1., .82, .58) : h2 < .94 ? vec3(.86, .93, 1.) : vec3(.45, .62, 1.) * (.75 + .25 * sin(uTime * 5. + h * 40.));
    float inside = mix(.55, 1.15, smoothstep(-.5, .45, f.y / max(vFr.y, .1))) * (h2 > .3 && h2 < .42 && f.x > 0. ? .35 : 1.); // 천장 쪽이 밝고, 커튼을 반만 친 집도 있다
    em += (vSeed < 65000. ? max(on, floorOn) : 0.) * lampC * inside * (.3 + 1.05 * hash(cell + 3.1)) * uNight; ao = 1.;
  } else if (vMat == 2.) { // 밤에만 켜지는 불빛 면
    if (uNight < .04 || vSeed > 65000. || hash(vec2(vSeed, vSeed * .37)) > uLit + .2) discard;
    alb = vec3(0.); em = vec3(1., .74, .42) * 1.25 * uNight;
  } else if (vMat == 3.) { wrap = .45; alb *= .85 + .3 * hash(floor(vW.xz * 9.)); }
  else if (vMat == 5.) { float fr = pow(1. - max(dot(n, V), 0.), 4.); em = uSkyRef * (.05 + .45 * fr) * (.4 + .6 * max(n.y, 0.)) + uSunCol * pow(max(dot(reflect(-uSun, n), V), 0.), 60.) * .5 * shadowAt(vW, 1.); } // 자동차 칠: 하늘과 해가 비친다
  else if (vMat == 6.) alb = mix(vec3(.02, .03, .04), uSkyRef, .15 + .6 * pow(1. - max(dot(n, V), 0.), 3.)); // 차창
  else if (vMat == 7.) { // 등: 켜지는 방식은 v3d_inst.js BULB
    float m = floor(vUV.y * 256. + .5), on = m == 0. ? uNight : m == 1. ? vSeed : m == 2. ? 1. : abs(vSeed - (m - 2.)) < .5 ? 1. : 0.;
    em = alb * vUV.x * on; alb = m == 0. ? mix(vec3(.02), uSkyRef, .28) : alb * (m > 2.5 ? .09 : .3);
  }
  if (vMat == 8.) { // 맵 밖 산: 숲과 바위
    float hgt = vC.a * 60., k = fbm(vW.xz * .16), d = vnoise(vW.xz * 1.1 + vW.y); ao = 1.;
    vec3 wood = mix(vec3(.045, .085, .035), vec3(.10, .15, .06), d) * (.8 + .5 * k), rock = vec3(.24, .22, .20) * (.7 + .6 * d);
    alb = mix(wood, rock, smoothstep(.62, .5, n.y + .22 * (k - .5)) * .8 + .5 * smoothstep(18., 28., hgt + k * 10.)); alb = mix(alb, vec3(.86, .89, .93), smoothstep(27., 32., hgt + k * 6.) * smoothstep(.45, .7, n.y));
  }
  if (uCover > .01 && (vMat == 0. || vMat == 3. || vMat == 8.)) alb = mix(alb, vec3(.86, .89, .94), uCover * smoothstep(.2, .55, n.y + .25 * (vnoise(vW.xz * 9.) - .5)) * (vMat == 3. ? .75 : .95)); // 쌓인 눈
  if (uWet > .01 && vMat == 0.) { alb *= 1. - .28 * uWet; em += skyAt(reflect(-V, n)) * uWet * .22 * smoothstep(.7, 1., n.y) * pow(1. - max(dot(n, V), 0.), 3.); }
  vec3 c = lit(alb, n, vW, ao, wrap) + em;
  o = vec4(tone(fogged(c, vW)), 1.);
}`;
const DEPTH_FS = `#version 300 es
precision mediump float; void main(){}`;

const GROUND_VS = `#version 300 es
layout(location=0) in vec3 aP; uniform mat4 uVP; out vec3 vW;
void main(){ vW = aP.xzy; // z = 높이: 땅은 0, 다리 상판은 v3d_bridge.js 가 준다
  gl_Position = uVP * vec4(vW, 1.); }`;
// 칸 정보(uMap, 1텍셀 = 1칸): r = 지형(2비트) | 대각선 도로 이웃(4비트)<<2 | 갈림길 64, g = 도로 종류(3비트) | 넓은 길이면 세로 8 | (길 한가운데에서 이 칸까지 반 칸 단위 + 8)<<4, b = 도로 이웃 4비트 | 선로 이웃 4비트<<4,
//   a = 구역(2비트) | 선로 4 | 건물 8 | 나무 16 | 시설 부지 32 | 무너진 자리 64
// 부드러운 정보(uSoft, 1칸 = 2텍셀, 선형 보간): r = 지형 명암, g = 물(둥근 해안선), b = 건물 둘레 그늘, a = 수심
const GROUND_FS = COMMON + `
${CRATER_GLSL}
uniform float uCrF[${MAX3D}];
uniform sampler2D uMap, uSoft, uExt; uniform vec2 uSize; uniform float uExtM, uDeck;
in vec3 vW; out vec4 o;
ivec4 tile(ivec2 t){ return ivec4(texelFetch(uMap, clamp(t, ivec2(0), ivec2(uSize) - 1), 0) * 255. + .5); }
float band(float x, float c, float w){ return 1. - smoothstep(w, w + fwidth(x) * 1.2, abs(x - c)); }
// 맵 밖의 들: 휘어진 조각보 논밭과 숲. px = 화면 한 점이 덮는 땅의 길이(칸) → 멀어지면 잔무늬를 지워 자글거리지 않게 한다
vec3 country(vec2 p, vec3 grass, float wood, float px){
  vec2 w = vec2(vnoise(p * .035), vnoise(p * .035 + 19.)) * 9.;
  vec2 q = mat2(.88, .47, -.47, .88) * p + w; float row = floor(q.y / 3.4); q.x += hash(vec2(row, 3.)) * 40.;
  vec2 id = vec2(floor(q.x / 6.2), row), f = vec2(fract(q.x / 6.2) * 6.2, fract(q.y / 3.4) * 3.4);
  float h = hash(id + 5.), edge = min(min(f.x, 6.2 - f.x), min(f.y, 3.4 - f.y));
  vec3 crop = h < .3 ? vec3(.36, .50, .17) : h < .5 ? vec3(.50, .56, .22) : h < .66 ? vec3(.68, .60, .29) : h < .8 ? vec3(.46, .37, .25) : vec3(.25, .42, .17);
  crop *= .9 + .2 * hash(id + 9.) + .1 * sin((h > .5 ? f.x : f.y) * 21.) * (1. - smoothstep(.03, .12, px));
  crop = mix(crop, h < .4 ? vec3(.24, .35, .13) : vec3(.55, .50, .36), 1. - smoothstep(.07, .13 + px, edge)); // 논두렁
  float big = fbm(p * .021 + 31.);
  vec3 c = mix(grass, crop, smoothstep(.47, .52, big) * .85);
  float trees = max(smoothstep(.57, .63, wood), smoothstep(.40, .34, big));
  vec3 fo = mix(vec3(.13, .23, .09), vec3(.24, .36, .13), mix(vnoise(p * 3.1), .5, smoothstep(.1, .4, px))) * (.85 + .3 * vnoise(p * .4));
  return mix(c, fo, trees * .92);
}
void main(){
  vec2 p = vW.xz; ivec2 ti = ivec2(floor(p)); float px = max(length(dFdx(p)), length(dFdy(p)));
  bool outX = p.x < 0. || p.x >= uSize.x, outY = p.y < 0. || p.y >= uSize.y, outside = outX || outY;
  ivec4 d = tile(ti);
  int terr = d.r & 3, diag = (d.r >> 2) & 15, road = d.g & 7, wide = d.g >> 4, rm = d.b & 15, lm = d.b >> 4, zone = d.a & 3;
  bool rail = (d.a & 4) != 0, bld = (d.a & 8) != 0, wood = (d.a & 16) != 0, lot = (d.a & 32) != 0, ruin = (d.a & 64) != 0;
  float dOut = max(max(-p.x, p.x - uSize.x), max(-p.y, p.y - uSize.y)); // 맵 밖으로 나간 거리(칸)
  if (outside) { // 맵 밖: 고속도로와 선로만 바깥으로 이어진다
    int ax = outX && !outY ? 3 : outY && !outX ? 12 : 0;
    if (!((road == 3 || road == 6) && (rm & ax) != 0)) road = 0; else road = 3;
    if (!(rail && (lm & ax) != 0)) rail = false;
    terr = 0; bld = false; zone = 0; lot = false; ruin = false; wood = false; rm = ax; lm = ax; diag = 0;
  }
  bool span = terr == 1 && (road > 0 || rail); // 물 위의 길: 땅에서는 물로, 상판에서는 길로 칠한다
  if (uDeck < .5 && span) { road = 0; rail = false; }
  vec2 q = fract(p) - .5;
  vec4 soft = texture(uSoft, p / uSize);
  float forest = 0.;
  if (dOut > -1.) { // 가장자리부터는 맵 밖까지 이어 계산해 둔 지형(v3d_land.js)을 읽는다. 그보다 먼 해안선은 완만하게 굽힌다
    vec2 e = p; e.x += sin(p.y * .021) * 14. * smoothstep(uExtM, uExtM + 90., dOut);
    vec4 x = texture(uExt, (e + uExtM) / (uSize + 2. * uExtM));
    soft = vec4(x.r, x.g, outside ? 0. : soft.b, x.a); forest = x.b;
    float far = smoothstep(uExtM - 34., uExtM, dOut);
    soft.r = mix(soft.r, fbm(p * .16 + 7.), far); forest = mix(forest, fbm(p * .11 + 40.), far);
  }
  float n1 = fbm(p * .31), n2 = mix(fbm(p * 2.9 + 40.), .47, smoothstep(.12, .5, px)), n3 = mix(vnoise(p * 31.), .5, smoothstep(.012, .05, px));
  // 맨땅: 풀밭(명암·마른 얼룩) → 물가의 모래
  float sh = clamp(soft.r * .75 + n1 * .5 - .12, 0., 1.);
  vec3 grass = mix(vec3(.16, .29, .12), vec3(.33, .46, .19), sh);
  grass = mix(grass, vec3(.50, .52, .26), smoothstep(.56, .8, n2) * .22);
  grass *= .9 + .2 * n3;
  if (wood) grass *= .9 + .1 * smoothstep(.3, .5, length(q)); // 나무 밑은 살짝 어둡게 (칸 모양이 드러나지 않게 둥글게)
  if (outside) grass = mix(grass, country(p, grass, forest, px), smoothstep(0., 5., dOut + (n1 - .5) * 5.));
  vec3 sand = vec3(.84, .76, .56) * (.92 + .16 * n2);
  float wet = soft.g;
  vec3 alb = mix(grass, sand, smoothstep(.16, .40, wet + (n2 - .5) * .12));
  if (uDeck > .5) alb = vec3(.55, .54, .52) * (.9 + .2 * n3);
  float burn = outside || uDeck > .5 ? 0. : texture(uBurn, p / uSize).r;
  bool scar = burn > .01 && !lot && !bld && road == 0 && !rail && terr != 1;
  if (scar) { // 그을린 땅: 풀이 듬성듬성 죽은 흙 → 까맣게 탄 재. 끊긴 길에는 깨진 아스팔트
    float k = burn + (n2 - .47) * .45 + (n1 - .5) * .2;
    alb = mix(alb, mix(vec3(.40, .34, .25), vec3(.15, .13, .115), smoothstep(.35, .85, k)) * (.78 + .44 * n3), smoothstep(.03, .32, k));
    float ash = smoothstep(.60, .78, vnoise(p * 2.1 + 90.) + (n3 - .5) * .25); alb = mix(alb, vec3(.42, .40, .37), ash * .4 * smoothstep(.4, .8, burn));
    if ((d.a & 128) != 0) { // 조각마다 있고 없고가 다른 깨진 판 (보로노이)
      vec2 g = p * 4.2, id = floor(g), bc = id; float d1 = 9., d2 = 9.;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = id + vec2(i, j), h = c + .5 + (vec2(hash(c + 3.), hash(c + 8.)) - .5) * .8 - g; float e = dot(h, h); if (e < d1) { d2 = d1; d1 = e; bc = c; } else if (e < d2) d2 = e; }
      float gap = sqrt(d2) - sqrt(d1), has = step(hash(bc + 21.), .62) * smoothstep(.05, .10, gap) * min(1., burn * 3.);
      alb = mix(alb, vec3(.20, .205, .215) * (.75 + .5 * hash(bc + 5.)) * (.85 + .3 * n3), has * .85 * (1. - .5 * smoothstep(.05, .2, px)));
    }
  }
  if (lot) alb = mix(alb, vec3(.62, .61, .58), .85);
  else if (bld) alb = mix(alb, zone == 2 ? vec3(.60, .62, .64) : zone == 3 ? vec3(.56, .52, .45) : vec3(.46, .60, .30), zone == 1 ? .55 : .8);
  else if (zone > 0) { // 건물이 아직 없는 구역: 풀이 듬성듬성한 빈터. 필지 경계만 옅게
    float e = max(abs(q.x), abs(q.y)), bare = smoothstep(.36, .62, n2 * .7 + vnoise(p * 1.3 + 5.) * .45);
    alb = mix(alb, mix(vec3(.50, .44, .32), vec3(.60, .55, .43), n3), bare * .75);
    alb = mix(alb, vec3(.42, .40, .33), smoothstep(.455, .485, e) * .35 * (1. - smoothstep(.03, .12, px)));
  }
  float ao = 1. - .42 * smoothstep(.05, .75, soft.b) * (bld ? .5 : 1.);
  vec3 n = vec3(0., 1., 0.); float water = 0., spec = 0., track = 1.;
  if (scar) { vec3 e = normalize(uCam - vW); vec2 dh = e.xz / max(e.y, .08); for (int k = 0; k < uCrN; k++) crater(uCr[k], uCrF[k], p, dh, uSun, n2, n3, alb, n, ao); }

  if (road > 0) {
    bool hw = road == 3 || road == 6;
    vec3 asph = hw ? vec3(.20, .215, .245) : road == 5 ? vec3(.235, .25, .28) : road == 2 ? vec3(.26, .28, .31) : road == 4 ? vec3(.40, .41, .43) : vec3(.32, .34, .38);
    asph *= .88 + .2 * n3 + .1 * (n2 - .5);
    float sw = hw ? .045 : road == 5 ? .07 : road == 2 ? .10 : road == 4 ? .05 : .13; // 보도 폭
    bool E = (rm & 1) != 0, Wd = (rm & 2) != 0, S = (rm & 4) != 0, N = (rm & 8) != 0;
    int cnt = int(E) + int(Wd) + int(S) + int(N);
    float edge = 0.; // 이웃 도로가 없는 변 = 보도
    if (!E) edge = max(edge, step(.5 - sw, q.x)); if (!Wd) edge = max(edge, step(.5 - sw, -q.x));
    if (!S) edge = max(edge, step(.5 - sw, q.y)); if (!N) edge = max(edge, step(.5 - sw, -q.y));
    // 교차로 모퉁이: 대각선 칸이 도로가 아니면 보도
    vec2 aq = abs(q);
    if (aq.x > .5 - sw && aq.y > .5 - sw) { int bit = (q.x > 0. ? 0 : 1) + (q.y > 0. ? 0 : 2); if ((diag & (1 << bit)) == 0) edge = 1.; }
    alb = asph;
    bool axX = (rm == 3 || rm == 1 || rm == 2), axY = (rm == 12 || rm == 4 || rm == 8), join = (d.r & 64) != 0;
    if (wide > 0) { axX = !join && (d.g & 8) == 0; axY = !join && (d.g & 8) != 0; }
    vec3 yel = vec3(.93, .72, .16), wht = vec3(.9, .9, .88);
    if (axX || axY) {
      float l = axX ? q.y : q.x, a = axX ? p.x : p.y, dash = step(fract(a * 2.), .55), P = wide > 0 ? l + .5 + float(wide - 8) * .5 : l; // P = 길 한가운데에서 떨어진 거리
      // 바퀴 자국
      if (wide == 0) alb *= 1. - .10 * (band(abs(l), .17, .035));
      if (wide > 0) { // 나란히 깐 길: 한 폭으로 보고 한가운데에 중앙선, 칸마다 차로
        float ln = road == 4 ? 1. : road == 5 ? 3. : hw ? 4. : 2., k = P * ln, nr = floor(k + .5);
        alb *= 1. - .07 * (.5 - .5 * cos(k * 6.2832)) * (1. - smoothstep(.03, .14, px));
        if (nr == 0.) alb = hw ? mix(alb, vec3(.62, .62, .6), band(P, 0., .035)) : road == 4 ? mix(alb, wht, band(P, 0., .006) * dash) : mix(alb, yel, band(abs(P), .018, .006));
        else if (road != 4) alb = mix(alb, wht, band(k - nr, 0., .006 * ln) * dash);
      } else if (hw) {
        alb = mix(alb, vec3(.62, .62, .6), band(l, 0., .028));
        alb = mix(alb, wht, band(abs(l), .43, .008) + (band(abs(l), .29, .006) + band(abs(l), .158, .006)) * dash);
      } else if (road == 5) {
        alb = mix(alb, mix(vec3(.25, .42, .16), vec3(.6, .6, .58), step(.026, abs(l))), band(l, 0., .034));
        alb = mix(alb, wht, band(abs(l), .20, .006) * dash + band(abs(l), .5 - sw - .02, .006));
      } else if (road == 2) {
        alb = mix(alb, yel, band(abs(l), .016, .006));
        alb = mix(alb, wht, band(abs(l), .5 - sw - .025, .006) + band(abs(l), .187, .005) * dash);
      } else if (road == 1) alb = mix(alb, yel, band(l, 0., .009) * dash);
      // 이 칸 끝이 교차로에 닿으면 그 앞에 건널목과 정지선 (오른쪽 통행 → 들어오는 쪽 차로에만 정지선)
      if (!hw && road != 4 && !outside) {
        float s = axX ? q.x : q.y, sg = s > 0. ? 1. : -1.;
        ivec4 nb = tile(ti + (axX ? ivec2(int(sg), 0) : ivec2(0, int(sg)))); int nr = nb.g & 7;
        if (nr > 0 && nr != 4 && nr != 3 && nr != 6 && (nb.r & 64) != 0) {
          float lm0 = .5 - sw - .015, in0 = step(l, (axX ? S : E) ? 1. : lm0) * step(-l, (axX ? N : Wd) ? 1. : lm0);
          float u = abs(s); vec3 bare = asph * (.88 + .2 * n3);
          alb = mix(alb, bare, smoothstep(.22, .225, u));
          float zeb = step(.33, u) * step(u, .46) * step(fract(l * 11. + .25), .5) * in0;
          float side = axX ? sg * P : -sg * P; // 들어오는 차로
          alb = mix(alb, wht, max(zeb, step(.26, u) * step(u, .285) * step(.02, side) * in0) * .92);
        }
      }
    } else if (cnt == 2 && road != 4) { // 꺾이는 길: 안쪽 모퉁이를 중심으로 도는 중앙선
      vec2 c = vec2(E ? .5 : -.5, S ? .5 : -.5); float r = length(q - c);
      alb = mix(alb, hw || road == 5 ? vec3(.62, .62, .6) : yel, band(r, .5, hw ? .028 : .009));
    }
    if (edge < .5) track = axX || axY ? .25 + .5 * smoothstep(.05, .16, abs(abs(axX ? q.y : q.x) - .17)) : .35; // 눈길의 바퀴 자국
    alb = mix(alb, asph * .97, smoothstep(.035, .16, px)); // 멀리서는 차선이 자글거리지 않게 아스팔트 색에 묻힌다
    if (edge > .5) { // 보도: 판석 줄눈 + 연석
      vec2 g = abs(fract(p * 6.) - .5);
      alb = (terr == 1 ? vec3(.74, .75, .77) : vec3(.66, .65, .62)) * (.92 + .12 * n3) * (1. - .16 * step(.44, max(g.x, g.y)));
    }
    ao = mix(ao, 1., .5);
  }
  if (rail) { // 선로: 자갈 + 침목 + 레일 두 줄
    bool rx = (lm & 3) != 0 || (lm & 12) == 0;
    float l = rx ? q.y : q.x, a = rx ? p.x : p.y;
    if ((lm == 5 || lm == 6 || lm == 9 || lm == 10)) { vec2 c = vec2((lm & 1) != 0 ? .5 : -.5, (lm & 4) != 0 ? .5 : -.5); l = length(q - c) - .5; a = atan(q.y - c.y, q.x - c.x) * .5; }
    float bed = band(l, 0., .2);
    if (road == 0) alb = mix(alb, vec3(.47, .44, .40) * (.85 + .3 * n3), bed);
    alb = mix(alb, vec3(.30, .22, .16), band(l, 0., .15) * step(fract(a * 7.), .42) * (road == 0 ? 1. : 0.));
    alb = mix(alb, vec3(.72, .73, .76), band(abs(l), .085, .011));
  }
  if (uDeck < .5 && road == 0 && wet > .5) water = smoothstep(.5, .53, wet);

  alb = lin(alb);
  vec3 V = normalize(uCam - vW), c;
  float puddle = uWet * (road > 0 || lot || bld ? smoothstep(.42, .62, fbm(p * 2.3 + 60.) + .12 * uWet) : 0.); // 젖은 길: 색이 짙어지고 고인 물에 하늘이 비친다
  if (uWet > .01 && water < .5) alb *= 1. - uWet * (road > 0 ? .42 : .22) - puddle * .18;
  if (uCover > .01) { alb = mix(alb, vec3(.84, .88, .95) * (.92 + .1 * n2), clamp(uCover * 1.25 * track - (1. - uCover) * n2 * .8, 0., 1.)); } // 눈: 길에는 바퀴 자국이 남는다
  if (water > 0.) { // 물: 수심 색 + 잔물결에 비친 하늘 + 햇빛 반짝임 + 물가 거품
    vec2 w1 = p * 1.7 + uTime * vec2(.05, .035), w2 = p * 4.3 - uTime * vec2(.04, .06);
    float e = .08;
    vec2 gr = vec2(fbm(w1 + vec2(e, 0.)) - fbm(w1 - vec2(e, 0.)), fbm(w1 + vec2(0., e)) - fbm(w1 - vec2(0., e))) * 1.6
            + vec2(vnoise(w2 + vec2(e, 0.)) - vnoise(w2 - vec2(e, 0.)), vnoise(w2 + vec2(0., e)) - vnoise(w2 - vec2(0., e))) * .5;
    gr *= 1. - .9 * smoothstep(.02, .3, px); // 멀리서는 물결이 고르게 뭉갠 거울처럼
    vec3 wn = normalize(vec3(-gr.x, .55, -gr.y)), rf = reflect(-V, wn); rf.y = abs(rf.y);
    float depth = smoothstep(.5, 1., soft.a);
    vec3 wc = mix(vec3(.10, .24, .23), vec3(.022, .085, .145), depth);
    float fr = .04 + .96 * pow(1. - max(dot(V, wn), 0.), 4.);
    float shw = shadowAt(vW, 1.);
    vec3 wl = wc * (mix(uAmbGnd, uAmbSky, .9) + uSunCol * max(uSun.y, 0.) * mix(.45, 1., shw));
    wl = mix(wl, skyAt(rf) * .95, clamp(fr, 0., 1.) * .8);
    float sp = pow(max(dot(reflect(-uSun, wn), V), 0.), 220.);
    wl += uSunCol * sp * 1.6 * shw;
    wl += glowAt(vW, vec3(0., 1., 0.)) * .22;
    float foam = smoothstep(.62, .5, wet) * smoothstep(.35, .7, vnoise(p * 7. + uTime * .25) + (.56 - wet) * 3.);
    wl = mix(wl, vec3(.9, .95, 1.) * (uAmbSky + uSunCol * .6), foam * .45);
    c = mix(lit(alb, n, vW, ao, 0.), wl, water);
  } else c = lit(alb, n, vW, ao, 0.);
  if (uWet > .01 && water < .5) { vec3 rf = reflect(-V, normalize(vec3((n3 - .5) * .05, 1., (n2 - .5) * .05))); float fr = .03 + .97 * pow(1. - max(V.y, 0.), 4.); c += (skyAt(rf) * .8 + uSunCol * pow(max(dot(rf, uSun), 0.), 120.) * 1.4 * (1. - uCloud)) * fr * uWet * (road > 0 ? .3 + .6 * puddle : .06); }

  // 밤: 도로를 따라 선 가로등 불빛 (두 칸에 하나)
  if (uNight > .02) {
    vec2 b0 = floor(p - .5); float glow = 0.;
    for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
      ivec2 t = ivec2(b0) + ivec2(i, j);
      if (((t.x + t.y) & 1) != 0 || t.x < 0 || t.y < 0 || t.x >= int(uSize.x) || t.y >= int(uSize.y)) continue;
      ivec4 dd = tile(t);
      if ((dd.g & 7) == 0 || (dd.g & 7) == 4 || (uDeck < .5 && (dd.r & 3) == 1)) continue;
      vec2 lp = vec2(t) + .5 + vec2(.36, -.36) * (((t.x >> 1) & 1) == 0 ? 1. : -1.);
      float r2 = dot(p - lp, p - lp);
      glow += exp(-r2 * 4.5) * 3.2 + exp(-r2 * 260.) * 9.;
    }
    c += alb * vec3(1., .72, .38) * glow * uNight * (water > 0. ? .04 : road > 0 ? 1. + uWet * 1.2 : .3);
  }
  o = vec4(tone(fogged(c, vW)), 1.);
}`;

const SKY_VS = `#version 300 es
layout(location=0) in vec2 aP; out vec2 vP; void main(){ vP = aP; gl_Position = vec4(aP, .9999, 1.); }`;
const SKY_FS = COMMON + `
uniform vec3 uFwd, uRight, uUp, uMoon; uniform vec2 uTan;
in vec2 vP; out vec4 o;
void main(){
  vec3 r = normalize(uFwd + uRight * vP.x * uTan.x + uUp * vP.y * uTan.y), c = skyAt(r);
  float s = max(dot(r, uSun), 0.), day = 1. - uNight;
  c += uSunCol * (smoothstep(.99955, .99985, s) * 9. + pow(s, 900.) * 3. + pow(s, 12.) * .10 + pow(s, 5.) * .09) * day * (1. - uCloud * .7);
  // 별과 달
  if (uNight > .05 && r.y > 0.) {
    vec2 g = r.xz / (r.y + .35) * 150., id = floor(g), q = fract(g) - .5 - (vec2(hash(id + 3.), hash(id + 5.)) - .5) * .6; float h = hash(id);
    c += step(.992, h) * smoothstep(.32, .05, length(q)) * uNight * (.35 + 1.1 * hash(id + 7.)) * (.8 + .2 * sin(uTime * 3. + h * 900.)) * smoothstep(0., .2, r.y);
    float m = dot(r, uMoon); const float R = .021;
    if (m > 0.) {
      vec3 mx = normalize(cross(vec3(0., 1., 0.), uMoon)), my = cross(uMoon, mx); vec2 d = vec2(dot(r, mx), dot(r, my)) / R; float l = length(d);
      float disc = 1. - smoothstep(.96, 1.02, l); vec3 mn = vec3(d, sqrt(max(0., 1. - l * l)));
      float ph = smoothstep(-.05, .25, dot(mn, normalize(vec3(.75, .25, .62)))), sea = smoothstep(.42, .6, fbm(d * 1.6 + 4.));
      c = mix(c, vec3(1.25, 1.2, 1.08) * (1. - .33 * sea) * (.05 + .95 * ph), disc * uNight) + vec3(.35, .42, .6) * (exp(-l * .9) * .5 + exp(-l * .16) * .13) * uNight * (1. - disc);
    }
  }
  // 구름: 멀수록 납작하게 겹친다. 해 쪽이 밝고 아래가 어둡다
  float up = r.y + .10; 
  if (r.y > 0.) {
    vec2 p = r.xz / up * 1.15 + uCam.xz * .003 + uTime * vec2(.0065, .0025);
    float w = fbm(p * .9 + 3.), d = fbm(p * 1.5 + w * .9) + (fbm(p * 6.5) - .47) * .22, th = mix(.60, .26, uCloud);
    float a = smoothstep(th, th + .17, d) * smoothstep(.0, .09, r.y);
    float d2 = fbm((p + uSun.xz * .16) * 1.5 + w * .9), lightSide = clamp(.62 + (d - d2) * 2.6, .15, 1.25) * mix(1., .55, smoothstep(th + .1, th + .5, d));
    vec3 cc = mix(uAmbSky * 1.1 + uHor * .25, uHor * .55, uCloud * .5) + uSunCol * lightSide * .34 * (1. - uCloud * .45);
    c = mix(c, mix(uFogCol, cc, smoothstep(0., .16, r.y)), a * .93);
  }
  o = vec4(tone(c), 1.);
}`;

// 전조등이 길에 깔리는 빛 (밤, 더하기 합성)
const BEAM_VS = `#version 300 es
layout(location=0) in vec2 aP; layout(location=3) in vec4 iPos; layout(location=4) in vec4 iDim;
uniform mat4 uVP; out vec2 vP;
void main(){ vec3 f = vec3(iPos.z, 0., iPos.w), r = vec3(-iPos.w, 0., iPos.z);
  vec3 p = vec3(iPos.x, iDim.z + .012, iPos.y) + f * (iDim.x + .02 + (aP.x * .5 + .5) * .75) + r * aP.y * .2;
  vP = aP; gl_Position = uVP * vec4(p, 1.); }`;
const BEAM_FS = `#version 300 es
precision highp float; uniform float uNight; in vec2 vP; out vec4 o;
void main(){ float a = (1. - smoothstep(-.9, 1., vP.x)) * (1. - smoothstep(.2, 1., abs(vP.y))) * smoothstep(-1., -.8, vP.x);
  o = vec4(vec3(1., .9, .68) * a * .55 * uNight, 1.); }`;

function program(gl, vs, fs) {
  const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('3D 셰이더: ' + gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('3D 셰이더 연결: ' + gl.getProgramInfoLog(p));
  const loc = new Map();
  return { p, u: (name) => { let l = loc.get(name); if (l === undefined) { l = gl.getUniformLocation(p, name); loc.set(name, l); } return l; } };
}

export class View3D {
  static supported() { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } }

  constructor(app) {
    this.app = app;
    this.on = false;
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'view3d';
    this.canvas.className = 'hidden';
    document.getElementById('view').after(this.canvas);
    this.cam = { x: 20, y: 0, z: 20, /* y = 보는 점의 높이 */ yaw: 45 * DEG, pitch: 30 * DEG, dist: 40 };
    this.goal = { ...this.cam };
    this.auto = false; this.todLock = null; this.time = 0;
    this.chunks = new Map(); this.queue = []; this.late = false; this.syncT = 9; this.ver = -1;
    this.emitters = null; this.topY = 6;
    this.bindInput();
  }

  // ───────── 켜고 끄기 ─────────
  enter() {
    if (this.on) return true;
    if (!this.gl && !this.init()) return false;
    const R = this.app.renderer;
    // 2D 화면 가운데의 칸과 배율을 그대로 이어받아, 같은 각도(아이소)에서 시작해 부드럽게 기울인다
    const a = R.cam.x / 32, b = R.cam.y / 16, tx = (a + b) / 2, tz = (b - a) / 2;
    const widthTiles = R.cw / R.cam.z / 45.25, asp = Math.max(0.3, R.cw / Math.max(1, R.ch));
    const dist = clamp(widthTiles / (2 * Math.tan(FOV / 2) * asp), 6, 240);
    this.cam = { x: tx, y: 0, z: tz, yaw: 45 * DEG, pitch: 30 * DEG, dist };
    this.goal = { x: tx, y: 0, z: tz, yaw: 62 * DEG, pitch: 27 * DEG, dist: dist * 0.82 };
    const S = R.strikes; S.fx3 = this.fx; for (const k of ['parts', 'sparks', 'rings', 'lights', 'tracers', 'vents']) S[k].length = 0; R.smoky.clear(); this.fx.reset(); // 2D 에 떠 있던 연기는 두고 온다
    this.on = true; this.ease = 0.035; this.syncT = 9;
    this.tod0 = R.tod; this.todLock = null; this.auto = false; this.rs = 1; this.noShadow = false; this.fT = 0; // 시간 고정·자동 회전은 들어올 때마다 꺼진 채로 시작
    this.canvas.classList.remove('hidden');
    document.body.classList.add('v3d');
    this.resize();
    return true;
  }
  exit() {
    if (!this.on) return;
    this.app.renderer.traffic.walk = null;
    this.on = false;
    this.canvas.classList.add('hidden');
    document.body.classList.remove('v3d');
    const R = this.app.renderer, c = this.cam;
    R.strikes.fx3 = null; this.canvas.style.transform = ''; this.keys.clear();
    if (this.todLock !== null) R.tod = this.tod0; // 낮·노을·밤으로 고정해 봤다면 2D 의 시간은 원래대로
    R.cam.z = clamp(R.cw / 45.25 / (2 * c.dist * Math.tan(FOV / 2) * Math.max(0.3, R.cw / Math.max(1, R.ch))), 0.3, 2.6);
    R.centerOn(c.x - 0.5, c.z - 0.5); R.clampCam();
  }

  init() {
    const gl = this.canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    this.gl = gl;
    try {
      this.pMesh = program(gl, MESH_VS, MESH_FS); this.pInst = program(gl, INST_VS, MESH_FS); this.pInstD = program(gl, INST_VS, DEPTH_FS); this.pDepth = program(gl, MESH_VS, DEPTH_FS);
      this.pGround = program(gl, GROUND_VS, GROUND_FS); this.pSky = program(gl, SKY_VS, SKY_FS);
      this.pBeam = program(gl, BEAM_VS, BEAM_FS);
      this.lite = ['low', 'lowest'].includes(this.app.gfx.q) || this.app.device.profile === 'mobile';
      this.fx = new FX3D(this, gl, program, COMMON);
      this.land = new Land(gl, this.lite); this.cars = new Cars3D(gl); this.mov = new Movers3D(gl); this.bridge = new Bridges(gl); this.street = new Street3D(gl, this.lite); this.rain = new Rain3D(gl, program, this.lite);
    } catch (e) { console.error(e); this.gl = null; return false; }
    const buf = (data, target = gl.ARRAY_BUFFER, usage = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, usage); return b; };
    // 하늘(화면 전체 삼각형)·땅(넓은 사각형)·빛/연기용 사각형
    this.vaoSky = gl.createVertexArray(); gl.bindVertexArray(this.vaoSky);
    buf(new Float32Array([-1, -1, 3, -1, -1, 3])); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.vaoGround = gl.createVertexArray(); gl.bindVertexArray(this.vaoGround);
    this.groundBuf = buf(new Float32Array(12), gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    // 전조등 빛
    this.beamCap = 256; this.beamData = new Float32Array(this.beamCap * 8); this.beamBuf = buf(this.beamData, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW);
    const inst = () => { for (const [l, o] of [[3, 0], [4, 16]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, o); gl.vertexAttribDivisor(l, 1); } };
    this.vaoBeam = gl.createVertexArray(); gl.bindVertexArray(this.vaoBeam);
    buf(new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1])); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.beamBuf); inst();
    gl.bindVertexArray(null);
    // 그림자 지도
    this.sRes = this.lite ? 1024 : 2048;
    this.sTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.sTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, this.sRes, this.sRes, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.sFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.sFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.sTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.mapTex = gl.createTexture(); this.softTex = gl.createTexture(); this.burnTex = gl.createTexture(); this.crU = new Float32Array(MAX3D * 4); this.crF = new Float32Array(MAX3D);
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    this.canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.gl = null; this.chunks.clear(); this.world = null; this.init(); });
    return true;
  }

  resize() {
    const c = this.canvas, dpr = Math.min(window.devicePixelRatio || 1, this.lite ? 1.25 : 2) * (this.rs || 1);
    this.cw = c.clientWidth || window.innerWidth; this.ch = c.clientHeight || window.innerHeight;
    c.width = Math.round(this.cw * dpr); c.height = Math.round(this.ch * dpr);
  }

  // ───────── 월드 → GPU ─────────
  // 다른 도시를 열었거나 맵 크기가 바뀌면 처음부터 다시 만든다
  reset(world) {
    const gl = this.gl;
    for (const c of this.chunks.values()) this.freeChunk(c);
    this.chunks.clear(); this.queue = []; this.emitters = null; this.fx.reset();
    this.world = world; this.mw = W; this.mh = H; this.ver = -1;
    this.mapData = new Uint8Array(W * H * 4); this.softData = new Uint8Array(W * H * 16); this.burnData = new Uint8Array(W * H);
    gl.bindTexture(gl.TEXTURE_2D, this.burnTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, W, H, 0, gl.RED, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    for (const [tex, w, h, filter] of [[this.mapTex, W, H, gl.NEAREST], [this.softTex, W * 2, H * 2, gl.LINEAR]]) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    this.land.reset(world);
    const m = 1400; // 맵 밖으로 넉넉히: 지평선까지 땅과 바다가 이어진다
    gl.bindBuffer(gl.ARRAY_BUFFER, this.groundBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-m, -m, W + m, -m, W + m, H + m, -m, -m, W + m, H + m, -m, H + m]), gl.STATIC_DRAW);
  }
  freeChunk(c) { const gl = this.gl; if (c.vao) { gl.deleteVertexArray(c.vao); gl.deleteBuffer(c.vb); gl.deleteBuffer(c.ib); } }

  // 칸 정보 텍스처 두 장을 새로 채운다 (맵 전체 2만~4만 칸, 1ms 안팎)
  syncMaps() {
    const w = this.world, R = this.app.renderer, gl = this.gl, d = this.mapData, N = W * H, cnt = joins(w);
    const wat = new Float32Array(N), occ = new Float32Array(N);
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      const road = w.road[i], b = w.bld[i], o = i * 4;
      let diag = 0;
      if (road) {
        const r = (dx, dy) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < W && ny < H ? w.road[ny * W + nx] : isHW(road); };
        diag = (r(1, 1) ? 1 : 0) | (r(-1, 1) ? 2 : 0) | (r(1, -1) ? 4 : 0) | (r(-1, -1) ? 8 : 0);
      }
      d[o] = w.terrain[i] | (diag << 2) | (cnt[i] >= 3 ? 64 : 0);
      d[o + 1] = road | (w.wLen[i] ? ((w.wAxis[i] === 1 ? 0 : 1) << 3) | (clamp(2 * w.wPos[i] - w.wLen[i] + 8, 1, 15) << 4) : 0);
      d[o + 2] = (road ? R.roadMask(x, y) : 0) | ((w.rail[i] ? R.railMask(x, y) : 0) << 4);
      d[o + 3] = (b ? (b.zone || 0) & 3 : w.zone[i] & 3) | (w.rail[i] ? 4 : 0) | (b ? 8 : 0) | (w.tree[i] ? 16 : 0) | (b && b.def ? 32 : 0) | (w.ruinAt[i] ? 64 : 0) | (w.burn[i] & 16 ? 128 : 0);
      this.burnData[i] = (w.burn[i] & 15) * 28;
      wat[i] = w.terrain[i] === TERRAIN.WATER ? 1 : 0;
      occ[i] = b ? 1 : 0;
    }
    gl.bindTexture(gl.TEXTURE_2D, this.burnTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RED, gl.UNSIGNED_BYTE, this.burnData);
    gl.bindTexture(gl.TEXTURE_2D, this.mapTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d);
    // 부드러운 정보: 2배 해상도에서 번지게 해 둥근 해안선·수심·건물 둘레 그늘을 만든다
    const W2 = W * 2, H2 = H * 2, s = this.softData;
    const coast = blur(doubled(wat, W, H), W2, H2, 1, 2), deep = blur(doubled(wat, W, H), W2, H2, 4, 2), shadeAO = blur(doubled(occ, W, H), W2, H2, 1, 2);
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
      const k = y * W2 + x, o = k * 4;
      s[o] = clamp(w.shade[(y >> 1) * W + (x >> 1)], 0, 1) * 255; s[o + 1] = coast[k] * 255; s[o + 2] = shadeAO[k] * 255; s[o + 3] = deep[k] * 255;
    }
    gl.bindTexture(gl.TEXTURE_2D, this.softTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W2, H2, gl.RGBA, gl.UNSIGNED_BYTE, s);
  }

  // 바뀐 청크를 찾아 다시 만들 줄에 세운다
  syncChunks() {
    const { sig, site, list, nx, ny } = chunkSigs(this.world);
    this.lists = list; this.cnx = nx; this.late = false;
    for (let k = 0; k < nx * ny; k++) {
      let c = this.chunks.get(k);
      if (!c) { c = { k, cx: k % nx, cy: (k / nx) | 0, sig: null, vao: null, ni: 0, emit: [] }; this.chunks.set(k, c); }
      const hard = c.sig !== sig[k];
      if (!c.queued && (hard || c.site !== site[k])) {
        if (!hard && this.time - c.made < 5) { this.late = true; continue; } // 공사 단계만 바뀌었다: 5초에 한 번만
        c.queued = true; this.queue.push(c);
      }
      if (c.queued) { c.want = sig[k]; c.wantSite = site[k]; }
    }
  }
  buildQueued(budget) {
    if (!this.queue.length) return;
    const gl = this.gl, t0 = performance.now(), cam = this.cam;
    // 화면 가운데에 가까운 청크부터
    const dist = (c) => Math.hypot((c.cx + 0.5) * CHUNK - cam.x, (c.cy + 0.5) * CHUNK - cam.z);
    this.queue.sort((a, b) => dist(b) - dist(a));
    while (this.queue.length && performance.now() - t0 < budget) {
      const c = this.queue.pop(), m = buildChunk(this.world, c.cx, c.cy, this.lists[c.k] || []);
      c.queued = false; c.sig = c.want; c.site = c.wantSite; c.made = this.time;
      this.freeChunk(c);
      c.ni = m.ni; c.maxY = m.maxY; c.emit = m.emit; c.x0 = m.x0; c.y0 = m.y0; c.x1 = m.x1; c.y1 = m.y1;
      if (!m.ni) { c.vao = null; continue; }
      c.vao = gl.createVertexArray(); gl.bindVertexArray(c.vao);
      c.vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, c.vb); gl.bufferData(gl.ARRAY_BUFFER, m.buf, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, VB, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, VB, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, VB, 16);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_SHORT, false, VB, 20);
      c.ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, c.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
    }
    this.emitters = null; this.topY = 4; for (const c of this.chunks.values()) if (c.maxY > this.topY) this.topY = c.maxY;
  }

  // ───────── 빛 ─────────
  // 하루 중 시각(렌더러와 같은 tod)에서 해의 방향·색, 하늘·안개 색을 정한다
  light(dt, speed) {
    const R = this.app.renderer;
    if (this.todLock !== null) R.tod = this.todLock;
    else if (!(R.q.dayNight && R.dayNightOn)) R.tod = (R.tod + (dt * [0, 1, 1.6, 2.4, 2.4, 2.4, 2.4][speed || 0]) / DAY_CYCLE) % 1; // 낮밤을 끈 품질에서도 3D 에서는 시간이 흐른다
    const tod = R.tod;
    let sun, phase;
    if (tod < DAY_PART) { phase = tod / DAY_PART; sun = Math.sin(Math.PI * phase); } else { phase = 1; sun = -Math.sin((Math.PI * (tod - DAY_PART)) / (1 - DAY_PART)); }
    const night = smooth((0.08 - sun) / 0.33), golden = clamp(1 - Math.abs(sun - 0.1) / 0.3, 0, 1) * (1 - night);
    // 해는 남쪽(2D 그림에서 밝게 칠한 왼쪽 면)에서 비추며 아침→저녁으로 돈다 → 그림자가 화면 옆으로 길게 눕는다. 밤에는 달이 같은 쪽 높이에서 비춘다
    const el = night > 0.5 ? 50 * DEG : Math.max(9, sun * 50) * DEG, az = (108 + (phase - 0.5) * 80) * DEG;
    const dir = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
    const day = { sun: [2.2, 2.06, 1.82], sky: [0.42, 0.52, 0.76], gnd: [0.33, 0.30, 0.25], fog: [0.52, 0.66, 0.88], zen: [0.09, 0.27, 0.78], hor: [0.50, 0.70, 0.98] };
    const gold = { sun: [3.0, 1.42, 0.56], sky: [0.50, 0.46, 0.66], gnd: [0.36, 0.27, 0.24], fog: [0.90, 0.47, 0.28], zen: [0.17, 0.25, 0.58], hor: [1.05, 0.50, 0.24] };
    const dark = { sun: [0.16, 0.22, 0.36], sky: [0.05, 0.075, 0.16], gnd: [0.03, 0.035, 0.06], fog: [0.036, 0.042, 0.072], zen: [0.007, 0.013, 0.04], hor: [0.075, 0.066, 0.095] }; // 밤 지평선은 도시 불빛으로 불그스름하다
    const L = {};
    for (const k of Object.keys(day)) L[k] = mix3(mix3(day[k], gold[k], golden), dark[k], night);
    // 구름이 두꺼우면 해가 약해지고 온 하늘이 고르게 잿빛이 된다
    if (speed) R.wx.update(dt);
    const cloud = R.wx.cloud, dull = smooth((cloud - 0.45) / 0.5), grey = (c, k) => { const l = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15; return mix3(c, [l * k, l * k * 1.02, l * k * 1.06], dull * 0.8); };
    L.sun = L.sun.map((v) => v * (1 - 0.72 * dull)); L.sky = grey(L.sky, 1.12); L.gnd = grey(L.gnd, 1.1); L.fog = grey(L.fog, 0.85); L.zen = grey(L.zen, 1.25); L.hor = grey(L.hor, 0.85); L.cloud = cloud;
    const q = tod > DAY_PART ? (tod - DAY_PART) / (1 - DAY_PART) : 0, me = (4 + 5.5 * Math.sin(Math.PI * q)) * DEG, ma = (200 + q * 110) * DEG; // 달: 해 진 쪽 맞은편에서 떠올라 낮게 지나간다
    L.moon = [Math.cos(ma) * Math.cos(me), Math.sin(me), Math.sin(ma) * Math.cos(me)];
    L.dir = dir; L.night = night; L.golden = golden;
    L.shadow = (night > 0.5 ? 0.55 * smooth((night - 0.5) * 3) : clamp(sun / 0.06, 0, 1)) * (1 - 0.6 * dull);
    L.lit = 0.16 + 0.42 * (1 - smooth((tod - 0.86) / 0.1)); // 깊은 밤으로 갈수록 켜진 창이 줄어든다
    // 천둥번개: 세찬 비일 때 가끔 온 하늘이 번쩍인다
    if (R.wx.rain > 0.7 && speed && (this.bolt = (this.bolt ?? 6) - dt) < 0) { this.bolt = 6 + Math.random() * 14; this.flash = 1; this.app.thunder?.(); }
    if (this.flash > 0) { const f = this.flash * (Math.sin(this.time * 60) > -0.2 ? 1 : 0.4); this.flash -= dt * 2.6; for (const k of ['sky', 'hor', 'zen', 'fog']) L[k] = L[k].map((v, j) => v + f * [0.7, 0.75, 0.95][j] * (k === 'sky' ? 1.4 : 0.6)); }
    this.L = L;
  }

  // ───────── 카메라 ─────────
  matrices() {
    const c = this.cam, asp = this.cw / Math.max(1, this.ch);
    const cp = Math.cos(c.pitch), eye = [c.x + Math.sin(c.yaw) * cp * c.dist, c.y + Math.sin(c.pitch) * c.dist, c.z + Math.cos(c.yaw) * cp * c.dist];
    const near = Math.max(0.25, c.dist * 0.1), far = c.dist * 7 + 320;
    this.eye = eye;
    this.view = M.look(eye, [c.x, c.y, c.z], [0, 1, 0]);
    this.vp = M.mul(M.persp(FOV, asp, near, far), this.view);
    const v = this.view;
    this.right = [v[0], v[4], v[8]]; this.up = [v[1], v[5], v[9]]; this.fwd = [-v[2], -v[6], -v[10]];
    this.tan = [Math.tan(FOV / 2) * asp, Math.tan(FOV / 2)];
  }
  // 화면 점 → 보는 높이의 평면 위의 점 (지평선 쪽이면 null)
  groundAt(sx, sy) {
    const d = this.ray(sx, sy), k = (this.cam.y - this.eye[1]) / d[1];
    if (!(k > 0) || k > this.cam.dist * 9 + 30) return null;
    return [this.eye[0] + d[0] * k, this.eye[2] + d[2] * k];
  }
  ray(sx, sy) {
    const nx = (sx / this.cw) * 2 - 1, ny = 1 - (sy / this.ch) * 2, f = this.fwd, r = this.right, u = this.up, t = this.tan;
    return [f[0] + r[0] * nx * t[0] + u[0] * ny * t[1], f[1] + r[1] * nx * t[0] + u[1] * ny * t[1], f[2] + r[2] * nx * t[0] + u[2] * ny * t[1]];
  }
  // 화면 점이 가리키는 건물(또는 땅)의 자리와 높이
  pick(sx, sy) {
    const d = this.ray(sx, sy), e = this.eye, w = this.world, far = this.cam.dist * 9 + 30;
    for (let k = 0.2; k < far; k += 0.05 + k * 0.002) {
      const x = e[0] + d[0] * k, y = e[1] + d[1] * k, z = e[2] + d[2] * k;
      if (y <= 0) return { x, y: 0, z, b: null };
      if (y > this.topY || !w.inb(Math.floor(x), Math.floor(z))) continue;
      const i = w.idx(Math.floor(x), Math.floor(z)), b = w.bld[i] || w.ruinAt[i];
      if (b) for (const q of buildingProto(b).boxes) if (y * ZS <= q[4] && x - b.x >= q[0] && x - b.x <= q[2] && z - b.y >= q[1] && z - b.y <= q[3]) return { x, y, z, b };
    }
    return null;
  }
  moveCam(dt) {
    const g = this.goal, c = this.cam;
    if (this.auto) g.yaw += dt * 0.11;
    g.dist = clamp(g.dist, 3.2, 260); g.y = clamp(g.y, 0, this.topY + 1.5);
    // 땅을 볼 때는 9도보다 눕지 않고, 높이 올라가면 위를 올려다볼 수도 있다 (눈은 늘 땅 위에)
    const low = Math.max(-55 * DEG, Math.asin(clamp((0.35 - g.y) / g.dist, -1, 1))), up = Math.min(1, g.y);
    g.pitch = clamp(g.pitch, 9 * DEG + (Math.min(low, 9 * DEG) - 9 * DEG) * up, 86 * DEG);
    g.x = clamp(g.x, -4, W + 4); g.z = clamp(g.z, -4, H + 4);
    // 들어올 때는 천천히 기울고, 그 뒤로는 손을 빠르게 따라간다
    this.ease = Math.min(1, (this.ease || 1) + dt * 0.5);
    const k = 1 - Math.exp(-dt * 14 * this.ease * this.ease);
    for (const key of ['x', 'y', 'z', 'yaw', 'pitch', 'dist']) c[key] += (g[key] - c[key]) * k;
  }

  bindInput() {
    const cv = this.canvas, ptr = new Map();
    let mode = null, last = null, pinch = null;
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, pos(e)); this.auto = false; this.ease = 1; this.syncBar && this.syncBar();
      if (ptr.size === 1) { mode = e.button === 2 || e.button === 1 || e.ctrlKey ? 'orbit' : e.shiftKey ? 'lift' : 'pan'; last = pos(e); this.grab = mode === 'pan' ? this.groundAt(...last) : null; }
      else if (ptr.size === 2) { mode = 'pinch'; pinch = null; }
    });
    cv.addEventListener('pointermove', (e) => {
      if (!ptr.has(e.pointerId)) return;
      const p = pos(e); ptr.set(e.pointerId, p);
      const g = this.goal;
      const px = (2 * this.cam.dist * this.tan[1]) / this.ch; // 보는 점에서 화면 1픽셀의 길이
      if (mode === 'lift') { g.y += (p[1] - last[1]) * px; last = p; }
      else if (mode === 'pan') { // 잡은 땅이 손가락 밑에 그대로 있도록 옮긴다. 하늘을 잡았거나 지평선으로 끌면 화면 이동량만큼
        const now = this.grab && this.groundAt(...p), was = last; last = p;
        if (!now) { const mx = (p[0] - was[0]) * px, my = (p[1] - was[1]) * px, s = Math.sin(g.yaw), c = Math.cos(g.yaw); g.x -= c * mx + s * my; g.z += s * mx - c * my; this.grab = null; }
        else { const dx = this.grab[0] - now[0], dz = this.grab[1] - now[1]; g.x += dx; g.z += dz; this.cam.x += dx; this.cam.z += dz; this.matrices(); }
      } else if (mode === 'orbit') { g.yaw -= (p[0] - last[0]) * 0.0055; g.pitch += (p[1] - last[1]) * 0.004; last = p; }
      else if (mode === 'pinch' && ptr.size === 2) { // 두 손가락: 벌리면 확대, 비틀면 회전, 같이 위아래로 밀면 기울기
        const [a, b] = [...ptr.values()], d = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), my = (a[1] + b[1]) / 2;
        if (pinch) { g.dist *= pinch.d / Math.max(20, d); let da = ang - pinch.ang; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; g.yaw -= da; g.pitch += (my - pinch.my) * 0.005; }
        pinch = { d: Math.max(20, d), ang, my };
      }
    });
    const up = (e) => { ptr.delete(e.pointerId); mode = ptr.size === 1 ? 'pan' : null; if (mode) { last = [...ptr.values()][0]; this.grab = this.groundAt(...last); } pinch = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => {
      e.preventDefault(); this.ease = 1;
      const g = this.goal, f = Math.exp(clamp(e.deltaY, -240, 240) * 0.0014), at = this.groundAt(...pos(e));
      const nd = clamp(g.dist * f, 3.2, 260), k = 1 - nd / g.dist;
      if (at) { g.x += (at[0] - g.x) * k; g.z += (at[1] - g.z) * k; } // 커서가 가리키는 곳을 향해 확대
      g.dist = nd;
    }, { passive: false });
    // 두 번 누르기: 누른 자리를 가운데로. 건물이면 누른 높이까지 맞춘다 (고층 건물 꼭대기를 누르면 꼭대기로)
    cv.addEventListener('dblclick', (e) => { const h = this.pick(...pos(e)), g = this.goal; if (!h) return; g.x = h.b ? h.b.x + h.b.w / 2 : h.x; g.z = h.b ? h.b.y + h.b.h / 2 : h.z; g.y = h.b && h.y > 1.2 ? h.y : 0; g.dist = Math.max(h.b ? 5 + Math.max(h.b.w, h.b.h) : 3.2, g.dist * 0.6); });
    this.keys = new Set();
    window.addEventListener('keydown', (e) => {
      if (!this.on || isField(e.target)) return;
      const k = keyOf(e);
      if (k === 'Escape' || (k === 'v' && !e.ctrlKey && !e.metaKey)) { if (!e.repeat) this.app.toggle3d(false); e.stopImmediatePropagation(); return; }
      if (k === ' ') return; // 일시정지는 그대로
      if (!e.ctrlKey && !e.metaKey && !e.altKey && ('wasdqerftg+-='.includes(k) || k.startsWith('Arrow') || k.startsWith('Page'))) { this.keys.add(k); if (k.length > 1) e.preventDefault(); }
      e.stopImmediatePropagation(); // 3D 를 보는 동안 건설 단축키가 눌리지 않게
    }, true);
    window.addEventListener('keyup', (e) => this.keys.delete(keyOf(e)), true);
    releaseKeys(() => this.keys.clear());
  }
  keyMove(dt) {
    const K = this.keys, g = this.goal;
    if (!K.size) return;
    const sp = g.dist * 0.9 * dt, s = Math.sin(g.yaw), c = Math.cos(g.yaw);
    let f = 0, r = 0;
    if (K.has('w') || K.has('ArrowUp')) f += 1; if (K.has('s') || K.has('ArrowDown')) f -= 1;
    if (K.has('d') || K.has('ArrowRight')) r += 1; if (K.has('a') || K.has('ArrowLeft')) r -= 1;
    g.x += (-s * f + c * r) * sp; g.z += (-c * f - s * r) * sp;
    if (K.has('q')) g.yaw += dt * 1.4; if (K.has('e')) g.yaw -= dt * 1.4;
    const lift = (K.has('r') || K.has('PageUp') || K.has('up') ? 1 : 0) - (K.has('f') || K.has('PageDown') || K.has('down') ? 1 : 0); g.y += lift * dt * (1.2 + g.dist * 0.22);
    if (K.has('t')) g.pitch += dt * 0.8; if (K.has('g')) g.pitch -= dt * 0.8;
    if (K.has('+') || K.has('=')) g.dist *= Math.exp(-dt * 1.4); if (K.has('-')) g.dist *= Math.exp(dt * 1.4);
    if (f || r) this.auto = false;
    this.ease = 1;
  }

  // ───────── 한 프레임 ─────────
  frame(dt, speed) {
    const gl = this.gl, app = this.app, R = app.renderer;
    if (!gl || this.lost) return;
    if (this.world !== R.world || this.mw !== W || this.mh !== H) this.reset(R.world);
    if (this.canvas.clientWidth !== this.cw || this.canvas.clientHeight !== this.ch) this.resize();
    this.time += dt;
    // 느린 기기: 1초쯤 재 보고 26장/초가 안 나오면 그리는 해상도를 한 단계씩 낮춘다. 그래도 느리면 그림자를 끈다 (청크를 만드는 동안은 재지 않는다)
    const now = performance.now();
    if (this.queue.length || !this.fT || this.noAdapt) { this.fT = now; this.fN = 0; }
    else if (++this.fN >= 40 || (this.fN >= 3 && now - this.fT > 1500)) {
      const ms = (now - this.fT) / this.fN; this.fT = now; this.fN = 0;
      if (ms > 38 && document.visibilityState === 'visible') { if (this.rs > 0.55) { this.rs = Math.max(0.5, this.rs * 0.8); this.resize(); } else if (!this.noShadow) { this.noShadow = true; this.fx.cap = Math.min(this.fx.cap, 700); this.fx.rate = Math.min(this.fx.rate, 0.45); } }
    }
    // 시뮬레이션에 딸린 움직임은 2D 렌더러의 것을 그대로 돌린다 (차·구급 출동)
    R.time += dt;
    R.emergency.update(dt, speed);
    const far = this.cam.dist, fw = this.fwd || [0, 0, 0]; R.updateCars(dt, speed, { x: this.cam.x + fw[0] * far * 0.25, y: this.cam.z + fw[2] * far * 0.25, r: clamp(far * 1.1 + 9, 14, 95) }, R.q.cars ? (this.lite ? 240 : 700) : 0);
    R.strikes.update(dt); R.strikes.shakeCanvas(this.canvas); // 날아가던 미사일은 3D 에서도 떨어진다
    this.light(dt, speed);
    this.keyMove(dt); this.moveCam(dt); this.matrices();
    // 월드가 바뀌었으면 칸 정보와 청크를 맞춘다 (빠른 배속에서도 0.3초에 한 번까지만)
    this.syncT += dt;
    if (this.ver !== this.world.version && this.syncT > 0.3) { this.ver = this.world.version; this.syncT = 0; this.syncMaps(); this.syncChunks(); this.bridge.build(this.world); }
    else if (this.late && this.syncT > 1) { this.syncT = 0; this.syncChunks(); } // 미뤄 둔 공사 모습 (멈춰 있어도 따라잡는다)
    this.buildQueued(this.queue.length > 40 ? 14 : 5);
    const L = this.L; this.street.update(R, this.cam, this.fwd, dt, speed, L.night, this.bridge.at);
    const nBeam = this.fillCars();
    R.trains.update(R.game, dt, speed, this.lite ? 4 : 10); R.movers.detail = R.q.detail; R.movers.update(R.game, dt, speed); this.mov.fill(R, L.night, this.bridge.at);
    this.fx.step(dt, speed); this.fx.collect();

    // 1) 그림자 지도: 해 쪽에서 본 깊이 (보는 곳 둘레만)
    const c = this.cam, rad = clamp(c.dist * 0.95, 10, 70), sOn = L.shadow > 0.02 && !this.noShadow;
    if (sOn) {
      const tx = c.x - this.fwd[0] * 0, tz = c.z, e = [tx + L.dir[0] * 120, L.dir[1] * 120, tz + L.dir[2] * 120];
      const lv = M.look(e, [tx, 0, tz], [0, 1, 0]);
      this.svp = M.mul(M.ortho(-rad, rad, -rad, rad, 20, 240), lv);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sFbo); gl.viewport(0, 0, this.sRes, this.sRes);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      gl.useProgram(this.pDepth.p);
      gl.uniformMatrix4fv(this.pDepth.u('uVP'), false, this.svp); gl.uniform1f(this.pDepth.u('uTime'), this.time); gl.uniform1f(this.pDepth.u('uDepth'), 1);
      for (const ch of this.chunks.values()) {
        if (!ch.vao || ch.x1 < tx - rad - 6 || ch.x0 > tx + rad + 6 || ch.y1 < tz - rad - 6 || ch.y0 > tz + rad + 6) continue;
        gl.bindVertexArray(ch.vao); gl.drawElements(gl.TRIANGLES, ch.ni, gl.UNSIGNED_INT, 0);
      }
      this.bridge.draw();
      gl.useProgram(this.pInstD.p); gl.uniformMatrix4fv(this.pInstD.u('uVP'), false, this.svp); gl.uniform1f(this.pInstD.u('uTime'), this.time); gl.uniform1f(this.pInstD.u('uDepth'), 1);
      this.land.draw((q) => q.x1 > tx - rad - 2 && q.x0 < tx + rad + 2 && q.y1 > tz - rad - 2 && q.y0 < tz + rad + 2);
      this.cars.draw(); this.mov.draw(); this.street.draw();
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }

    // 2) 화면
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sTex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.mapTex);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.softTex);
    const wx = R.wx, fogDen = (0.0016 + 0.0007 * L.golden) * (1 + 60 / (c.dist + 40)) * (1 + (wx.fog * 7 + wx.rain * 1.4 + wx.snow * 2.2) * (40 / (c.dist + 25)));
    const common = (P) => {
      gl.useProgram(P.p);
      gl.uniformMatrix4fv(P.u('uVP'), false, this.vp);
      gl.uniform3fv(P.u('uSun'), L.dir); gl.uniform3fv(P.u('uSunCol'), L.sun); gl.uniform3fv(P.u('uAmbSky'), L.sky); gl.uniform3fv(P.u('uAmbGnd'), L.gnd);
      gl.uniform3fv(P.u('uFogCol'), L.fog); gl.uniform3fv(P.u('uCam'), this.eye); gl.uniform3fv(P.u('uSkyRef'), mix3(L.hor, L.zen, 0.35));
      gl.uniform3fv(P.u('uZen'), L.zen); gl.uniform3fv(P.u('uHor'), L.hor); gl.uniform1f(P.u('uCloud'), L.cloud); gl.uniform1f(P.u('uWet'), R.wx.wet); gl.uniform1f(P.u('uCover'), R.wx.cover); gl.uniform1f(P.u('uFogDen'), fogDen); gl.uniform1f(P.u('uNight'), L.night); gl.uniform1f(P.u('uTime'), this.time);
      gl.uniform1f(P.u('uShadowOn'), sOn ? L.shadow : 0); gl.uniform1f(P.u('uLit'), L.lit); gl.uniform1f(P.u('uSTex'), 1 / this.sRes);
      if (sOn) gl.uniformMatrix4fv(P.u('uSVP'), false, this.svp);
      gl.uniform1i(P.u('uShadow'), 0); this.fx.lightUniforms(P);
    };
    // 하늘
    common(this.pSky); gl.depthMask(false);
    gl.uniform3fv(this.pSky.u('uFwd'), this.fwd); gl.uniform3fv(this.pSky.u('uRight'), this.right); gl.uniform3fv(this.pSky.u('uUp'), this.up);
    gl.uniform2fv(this.pSky.u('uTan'), this.tan); gl.uniform3fv(this.pSky.u('uMoon'), L.moon);
    gl.bindVertexArray(this.vaoSky); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true);
    // 땅
    common(this.pGround);
    gl.uniform1i(this.pGround.u('uMap'), 1); gl.uniform1i(this.pGround.u('uSoft'), 2); gl.uniform2f(this.pGround.u('uSize'), W, H);
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, this.land.tex); gl.uniform1i(this.pGround.u('uExt'), 5); gl.uniform1f(this.pGround.u('uExtM'), this.land.M); gl.uniform1f(this.pGround.u('uDeck'), 0);
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, this.burnTex); gl.uniform1i(this.pGround.u('uBurn'), 6);
    { const n = craterUniforms(this.world, this.cam.x, this.cam.z, this.crU, this.crF); gl.uniform1i(this.pGround.u('uCrN'), n); if (n) { gl.uniform4fv(this.pGround.u('uCr[0]'), this.crU); gl.uniform1fv(this.pGround.u('uCrF[0]'), this.crF); } }
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 8); // 땅을 깊이에서 살짝 뒤로 → 바닥에 붙은 잔디·길 면이 멀리서도 땅에 묻히지 않는다
    gl.bindVertexArray(this.vaoGround); gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.uniform1f(this.pGround.u('uDeck'), 1); this.bridge.drawTop(); gl.disable(gl.POLYGON_OFFSET_FILL); // 다리 상판
    // 건물·나무 (화면에 걸친 청크만)
    common(this.pMesh); gl.uniform1f(this.pMesh.u('uDepth'), 0);
    let drawn = 0;
    for (const ch of this.chunks.values()) {
      if (!ch.vao || !this.visible(ch)) continue;
      gl.bindVertexArray(ch.vao); gl.drawElements(gl.TRIANGLES, ch.ni, gl.UNSIGNED_INT, 0); drawn++;
    }
    if (this.land.hill) { gl.bindVertexArray(this.land.hill.vao); gl.drawElements(gl.TRIANGLES, this.land.hill.ni, gl.UNSIGNED_INT, 0); } // 맵 밖 산
    this.bridge.draw();
    this.drawn = drawn;
    common(this.pInst); gl.uniform1f(this.pInst.u('uDepth'), 0);
    this.land.draw((q) => this.visible(q));
    this.cars.draw(); this.mov.draw(); this.street.draw();
    if (nBeam) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      gl.useProgram(this.pBeam.p); gl.uniformMatrix4fv(this.pBeam.u('uVP'), false, this.vp); gl.uniform1f(this.pBeam.u('uNight'), L.night);
      gl.bindVertexArray(this.vaoBeam); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, nBeam);
      gl.disable(gl.BLEND); gl.depthMask(true);
    }
    this.fx.drawSolids(common); this.fx.draw(common); this.rain.draw(this, R.wx); // 미사일·전투기 → 연기·불·폭발
    gl.bindVertexArray(null);
  }

  // 청크 상자가 화면에 걸치는지 (여덟 모서리를 투영해 한쪽 밖으로 다 나가면 안 보임)
  visible(ch) {
    const m = this.vp, ys = [0, ch.maxY + 0.2];
    let l = 0, r = 0, b = 0, t = 0, n = 0;
    for (const x of [ch.x0 - 0.3, ch.x1 + 0.3]) for (const z of [ch.y0 - 0.3, ch.y1 + 0.3]) for (const y of ys) {
      const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (cx < -cw) l++; if (cx > cw) r++; if (cy < -cw) b++; if (cy > cw) t++; if (cw < 0) n++;
    }
    return l < 8 && r < 8 && b < 8 && t < 8 && n < 8;
  }

  // 차: 2D 와 같은 차 목록(traffic.js)과 출동한 소방차·구급차를 3D 자리에 놓는다. 돌려주는 값 = 전조등 수(밤에만)
  fillCars() {
    const R = this.app.renderer, gl = this.gl, night = this.L.night, all = [...R.emergency.units, ...R.cars];
    this.cars.begin();
    if (all.length > this.beamCap) { this.beamCap = all.length * 2; this.beamData = new Float32Array(this.beamCap * 8); gl.bindBuffer(gl.ARRAY_BUFFER, this.beamBuf); gl.bufferData(gl.ARRAY_BUFFER, this.beamData, gl.DYNAMIC_DRAW); }
    const d = this.beamData;
    let n = 0;
    for (const c of all) {
      if (c.path && c.wait > 0) continue; // path 가 있으면 출동한 소방차·구급차
      const T = CAR[c.type], p = c.path ? R.emergency.pose(c) : R.carPose(c), hl = Math.hypot(p.hx, p.hy) || 1, hx = p.hx / hl, hz = p.hy / hl, y0 = this.bridge.height(p.x + hx * T.L, p.y + hz * T.L), y1 = this.bridge.height(p.x - hx * T.L, p.y - hz * T.L), y = (y0 + y1) / 2;
      this.cars.put(c, p.x, y, p.y, hx, hz, c.path ? 1 : clamp(c.a, 0.01, 1), Math.max(night * 0.55, c.brake || c.phase === 'work' ? 1.5 : 0), (y0 - y1) / (2 * T.L));
      if (night > 0.05) { const o = n++ * 8; d[o] = p.x; d[o + 1] = p.y; d[o + 2] = hx; d[o + 3] = hz; d[o + 4] = T.L; d[o + 5] = T.W; d[o + 6] = y; d[o + 7] = 0; }
    }
    if (this.street.show) for (const q of this.street.parked) this.cars.put(q.c, q.x, 0, q.z, q.hx, q.hz, 1, 0);
    this.cars.end();
    if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, this.beamBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, n * 8); }
    return n;
  }
}
