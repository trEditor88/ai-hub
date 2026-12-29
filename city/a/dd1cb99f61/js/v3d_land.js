// 3D 보기 — 맵 밖 풍경. 맵을 만든 것과 같은 지형 공식을 맵 밖까지 이어 계산해 강·호수·숲이 끊기지 않게 하고,
// 그 너머는 땅 셰이더(view3d.js country)가 논밭과 숲으로 칠한다. 보여 주기만 하고 게임 자료는 건드리지 않는다.
import { W, H, TERRAIN } from './config.js';
import { mulberry32, terrainField } from './world.js';
import { blob, revolve, MAT } from './v3d_mesh.js';
import { InstSet, model } from './v3d_inst.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rnd = (x, y, k) => { let h = Math.imul(x * 374761393 + y * 668265263 + k * 974711, 1274126177); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };

// 2배로 늘린 뒤 번지게 한다 (둥근 해안선·수심·그늘)
export function doubled(src, w, h) { const o = new Float32Array(w * h * 4); for (let y = 0; y < h * 2; y++) for (let x = 0; x < w * 2; x++) o[y * w * 2 + x] = src[(y >> 1) * w + (x >> 1)]; return o; }
export function blur(a, w, h, r, pass) {
  const tmp = new Float32Array(a.length);
  for (let p = 0; p < pass; p++) {
    for (let y = 0; y < h; y++) { let acc = 0; const row = y * w; for (let x = -r; x <= r; x++) acc += a[row + clamp(x, 0, w - 1)];
      for (let x = 0; x < w; x++) { tmp[row + x] = acc / (2 * r + 1); acc += a[row + Math.min(w - 1, x + r + 1)] - a[row + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let acc = 0; for (let y = -r; y <= r; y++) acc += tmp[clamp(y, 0, h - 1) * w + x];
      for (let y = 0; y < h; y++) { a[y * w + x] = acc / (2 * r + 1); acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; } }
  }
  return a;
}

const LEAF = [[0.36, 0.52, 0.2], [0.42, 0.55, 0.22], [0.27, 0.44, 0.2], [0.2, 0.38, 0.22], [0.47, 0.55, 0.24]];
const BARK = [0.34, 0.25, 0.17], ONE = [1, 1, 1];
const SEC = 24; // 나무를 나눠 담는 구획 한 변 (화면에 걸친 구획만 그린다)

export class Land {
  constructor(gl, lite) {
    this.gl = gl; this.lite = lite; this.M = lite ? 64 : 96; this.ring = lite ? 22 : 44;
    this.tex = gl.createTexture();
    // 맵 밖 나무는 멀리서만 보이므로 맵 안 나무보다 단순한 모양 두 가지
    this.sets = [
      new InstSet(gl, model((m) => { revolve(m, 0, 0, [[0, 0.028], [0.24, 0.02]], BARK, 4, 0, 0.7, null); blob(m, 0, 0.36, 0, 0.21, 0.19, ONE, 3, 6, 0.5); }), 2048),
      new InstSet(gl, model((m) => { for (const [y, r, h] of [[0.06, 0.17, 0.3], [0.26, 0.12, 0.3]]) revolve(m, 0, 0, [[y, r], [y + h, 0.004]], ONE, 6, MAT.LEAF, 0.55, null); }), 2048),
    ];
    this.secs = [];
  }

  reset(world) {
    const M = this.M, EW = W + M * 2, EH = H + M * 2, f = terrainField(mulberry32(world.seed), W, H);
    const wat = new Float32Array(EW * EH), shade = new Float32Array(EW * EH), wood = new Float32Array(EW * EH);
    for (let y = 0, k = 0; y < EH; y++) for (let x = 0; x < EW; x++, k++) {
      const tx = x - M, ty = y - M, cx = clamp(tx, 0, W - 1), cy = clamp(ty, 0, H - 1), i = cy * W + cx, d = Math.max(Math.abs(tx - cx), Math.abs(ty - cy)), edge = world.terrain[i] === TERRAIN.WATER ? 1 : 0;
      if (!d) { wat[k] = edge; shade[k] = world.shade[i]; wood[k] = world.tree[i] ? 0.7 : 0.4; continue; }
      const t = sm(0, 6, d), sea = W >= 120 && tx >= W - 6; // 맵 가장자리 값에서 공식의 값으로 여섯 칸에 걸쳐 넘어간다 (넓힌 맵·물이 넓어진 맵에서도 끊기지 않게)
      wat[k] = edge + ((f.water(tx, ty) ? 1 : 0) - edge) * t;
      if (!sea) wat[k] *= 1 - sm(M * 0.62, M * 0.97, d); // 강은 멀어지며 가늘어진다. 바다는 수평선까지
      shade[k] = world.shade[i] + (f.shade(tx, ty) - world.shade[i]) * t;
      wood[k] = f.forest(tx, ty);
    }
    const w2 = EW * 2, h2 = EH * 2, coast = blur(doubled(wat, EW, EH), w2, h2, 1, 2), deep = blur(doubled(wat, EW, EH), w2, h2, 4, 2), px = new Uint8Array(w2 * h2 * 4);
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) { const k = y * w2 + x, j = (y >> 1) * EW + (x >> 1), o = k * 4; px[o] = clamp(shade[j], 0, 1) * 255; px[o + 1] = coast[k] * 255; px[o + 2] = clamp(wood[j], 0, 1) * 255; px[o + 3] = deep[k] * 255; }
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w2, h2, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);

    // 나무: 맵 안과 같은 규칙으로 흩되 맵에서 멀수록 성기게 (그 너머 숲은 땅 색으로만)
    const R = this.ring, wetAt = (x, y) => coast[(y + M) * 2 * w2 + (x + M) * 2 + w2 + 1];
    for (const s of this.sets) s.clear();
    this.secs = [];
    for (let sy = -R; sy < H + R; sy += SEC) for (let sx = -R; sx < W + R; sx += SEC) {
      const sec = { x0: sx, y0: sy, x1: Math.min(W + R, sx + SEC), y1: Math.min(H + R, sy + SEC), maxY: 0.8, from: this.sets.map((s) => s.n) };
      for (let y = sy; y < sec.y1; y++) for (let x = sx; x < sec.x1; x++) {
        const out = Math.max(-x, x - W + 1, -y, y - H + 1);
        if (out <= 0) continue;
        const cy = clamp(y, 0, H - 1), cx = clamp(x, 0, W - 1), i = cy * W + cx;
        if (((x !== cx) !== (y !== cy)) && (world.road[i] || world.rail[i])) continue; // 맵 밖으로 이어지는 고속도로·선로 자리
        const fo = wood[(y + M) * EW + x + M], h = rnd(x, y, 1);
        if (!((fo > 0.6 && h < 0.8 * (1 - 0.6 * sm(0.5, 1, out / R))) || h < 0.022) || wetAt(x, y) > 0.14) continue;
        const c = LEAF[(rnd(x, y, 2) * LEAF.length) | 0], b = 0.85 + rnd(x, y, 3) * 0.3, s = (0.95 + rnd(x, y, 4) * 0.5) * (fo > 0.6 ? 1.12 : 1);
        this.sets[rnd(x, y, 5) < 0.34 ? 1 : 0].add(x + 0.2 + rnd(x, y, 6) * 0.6, 0, y + 0.2 + rnd(x, y, 7) * 0.6, s, 1, 0, [c[0] * b, c[1] * b, c[2] * b]);
      }
      sec.to = this.sets.map((s) => s.n);
      if (sec.to.some((v, k) => v > sec.from[k])) this.secs.push(sec);
    }
    for (const s of this.sets) s.upload();
  }

  draw(see) { for (const s of this.secs) if (see(s)) this.sets.forEach((set, k) => set.draw(s.from[k], s.to[k] - s.from[k])); }
}
