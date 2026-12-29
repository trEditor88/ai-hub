// 연기·불·먼지의 결. 계산으로 한 번만 만들어 두고 2D(색을 입힌 스프라이트)와 3D(빛 계산용 텍스처)가 같이 쓴다.
import { mulberry32 } from './world.js';

export const PN = 96; // 뭉게구름 한 장의 크기(px)
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// 가로·세로로 이어지는 값 잡음 (주기 p)
function noise(seed, p) {
  const r = mulberry32(seed), t = new Float32Array(p * p).map(() => r());
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const at = (a, b) => t[(((yi + b) % p + p) % p) * p + ((xi + a) % p + p) % p];
    const a = at(0, 0), b = at(1, 0), c = at(0, 1), d = at(1, 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

// 뭉게구름 한 장: 크고 작은 공을 겹친 높이에 잔결을 얹고 가장자리를 갉아 낸다. { a: 짙기, nx, ny: 면의 기울기, h: 두께 } 모두 0..1 / -1..1
const FIELDS = new Map();
export function puffField(k) {
  if (FIELDS.has(k)) return FIELDS.get(k);
  const N = PN, r = mulberry32(k * 7919 + 11), n1 = noise(k * 31 + 1, 16), n2 = noise(k * 57 + 2, 32), h = new Float32Array(N * N), a = new Float32Array(N * N), balls = [[0, 0, 0.5]];
  for (let q = 0; q < 16; q++) { const t = r() * Math.PI * 2, d = 0.2 + r() * 0.4; balls.push([Math.cos(t) * d, Math.sin(t) * d, 0.16 + r() * 0.2]); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) / N * 2 - 1, v = (y + 0.5) / N * 2 - 1, w = n1(u * 3 + 9, v * 3 + 9) - 0.5, z = n2(u * 8 + 9, v * 8 + 9) - 0.5, X = u + w * 0.2, Y = v + z * 0.12 + w * 0.1;
    let m = 0, s = 0;
    for (const [bx, by, br] of balls) { const d2 = br * br - (X - bx) ** 2 - (Y - by) ** 2; if (d2 > 0) { const q = Math.sqrt(d2); s += q; if (q > m) m = q; } }
    const R = Math.hypot(u, v), i = y * N + x;
    h[i] = (m * 0.75 + Math.min(1, s * 0.3)) * (1 + z * 0.5);
    a[i] = sm(0.05, 0.42, h[i] + w * 0.22 + z * 0.16) * (1 - sm(0.72, 0.98, R));
  }
  const nx = new Float32Array(N * N), ny = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = (h[y * N + Math.min(N - 1, x + 2)] - h[y * N + Math.max(0, x - 2)]) * 5, dy = (h[Math.min(N - 1, y + 2) * N + x] - h[Math.max(0, y - 2) * N + x]) * 5;
    const u = (x / N * 2 - 1) * 0.55, v = (y / N * 2 - 1) * 0.55, gx = u - dx, gy = v - dy, l = Math.hypot(gx, gy, 1);
    nx[i] = gx / l; ny[i] = gy / l;
  }
  const f = { a, h, nx, ny }; FIELDS.set(k, f); return f;
}

// 색을 입힌 2D 스프라이트. hi = 빛 받는 색, lo = 그늘 색. heat: 불덩이(두꺼운 곳일수록 뜨겁다)
export function puffSprite(k, hi, lo, heat = false) {
  const N = PN, f = puffField(k), c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), im = g.createImageData(N, N), d = im.data, n = heat ? noise(k * 91 + 5, 24) : null;
  for (let i = 0; i < N * N; i++) {
    const o = i * 4;
    if (heat) {
      const x = i % N, y = (i / N) | 0, [r, gg, b] = fireRamp(clamp(f.h[i] * 0.95 + (n(x / 7, y / 7) - 0.5) * 0.75));
      d[o] = r; d[o + 1] = gg; d[o + 2] = b;
    } else {
      const l = clamp(0.46 - f.nx[i] * 0.34 - f.ny[i] * 0.62) * (0.72 + 0.28 * clamp(f.h[i] * 1.5));
      for (let q = 0; q < 3; q++) d[o + q] = lo[q] + (hi[q] - lo[q]) * l;
    }
    d[o + 3] = f.a[i] * 255;
  }
  g.putImageData(im, 0, 0);
  return c;
}

// 온도(0..1) → 불빛 색
export function fireRamp(t) {
  const S = [[0, 60, 10, 4], [0.25, 176, 34, 8], [0.5, 244, 104, 18], [0.74, 255, 190, 62], [1, 255, 246, 200]];
  for (let k = 1; k < S.length; k++) if (t <= S[k][0]) { const a = S[k - 1], b = S[k], u = (t - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u]; }
  return [255, 246, 200];
}

// 일렁이는 불꽃 그림책: FRAMES 장이 이어져 되풀이된다. 아래가 넓고 뜨겁고, 위로 갈수록 가늘게 찢어진다
export const FRAMES = 24, FW = 48, FH = 80;
let FLAMES = null;
export function flameFrames() {
  if (FLAMES) return FLAMES;
  const n1 = noise(71, 6), n2 = noise(72, 12), out = [];
  for (let q = 0; q < FRAMES; q++) {
    const c = document.createElement('canvas'); c.width = FW; c.height = FH;
    const g = c.getContext('2d'), im = g.createImageData(FW, FH), d = im.data, T = q / FRAMES;
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
      const v = 1 - (y + 0.5) / FH, u = (x + 0.5) / FW * 2 - 1; // v: 0 바닥 → 1 꼭대기
      // 잡음이 한 주기(6칸, 12칸)만큼 올라가면 처음과 같아진다
      const a = n1(u * 1.5 + 3, -v * 3 + T * 6), b = n2(u * 3.4 + 5, -v * 6 + T * 12);
      const sway = (a - 0.5) * 0.9 * v + (b - 0.5) * 0.34 * v, w = 0.74 * (1 - v) ** 0.62 * (0.35 + 0.65 * sm(0, 0.14, v)) + 0.02;
      const e = 1 - Math.abs(u + sway) / w, t = clamp(e * 0.85 + (a * 0.6 + b * 0.55 - 0.55) * (0.35 + v * 0.9) - v * 0.18);
      const o = (y * FW + x) * 4, [r, gg, bb] = fireRamp(clamp(t * 1.25 - 0.02));
      d[o] = r; d[o + 1] = gg; d[o + 2] = bb; d[o + 3] = 255 * sm(0.04, 0.34, t) * (1 - sm(0.82, 1, v)) * sm(0, 0.05, v);
    }
    g.putImageData(im, 0, 0); out.push(c);
  }
  return (FLAMES = out);
}

// 불이 붙은 자리: 지붕 위와 앞쪽 벽 (건물 상자 목록 [x0,y0,x1,y1,꼭대기 높이] 에서 고른다). z 는 높이 px, s 는 크기 배율
export function fireSpots(boxes, w, h, seed) {
  const r = mulberry32((seed % 64) * 131 + 7), out = [], n = Math.min(12, 3 + Math.round(w * h * 1.4));
  const top = (x, y) => { let z = 0; for (const b of boxes) if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && (b[2] - b[0]) * (b[3] - b[1]) > 0.05 && b[4] > z) z = b[4]; return z; };
  for (let k = 0; k < n; k++) {
    const x = w * (0.24 + r() * 0.52), y = h * (0.24 + r() * 0.52), z = top(x, y);
    if (k % 5 < 3 || z < 8) { out.push({ x, y, z: Math.max(0, z - 1), s: 0.8 + r() * 0.5 }); continue; }
    // 벽: 그 높이에서 가장 앞으로 나온 면
    const lv = z * (0.2 + r() * 0.55), right = k % 2;
    let e = 0; for (const b of boxes) if (b[4] > lv && (right ? y >= b[1] && y <= b[3] : x >= b[0] && x <= b[2])) e = Math.max(e, right ? b[2] : b[3]);
    out.push({ x: right ? e + 0.01 : x, y: right ? y : e + 0.01, z: lv, s: 0.5 + r() * 0.25, wall: 1 });
  }
  return out.sort((a, b) => a.x + a.y - b.x - b.y || a.z - b.z);
}
export const topOf = (boxes) => { let m = 0; for (const b of boxes) if (b[4] > m && (b[2] - b[0]) * (b[3] - b[1]) > 0.05) m = b[4]; return m; };
