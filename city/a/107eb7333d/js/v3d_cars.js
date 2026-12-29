// 3D 보기 — 자동차. 모양은 2D 와 같은 정의(vehicles.js build)를 삼각형으로 바꾼 것이고, 바퀴·전조등·브레이크등을 더한다.
// 칠 색만 다른 차(승용차 …)는 모양 하나에 색을 곱하고, 칠이 여러 군데로 갈라지는 차(버스·트럭 …)는 색마다 모양을 하나씩 만든다.
import { hsl3, ZS } from './cap3d.js';
import { TYPES, PAINT, GLASS, build } from './vehicles.js';
import { wall, MAT } from './v3d_mesh.js';
import { InstSet, model, BULB } from './v3d_inst.js';

const S = 1.15 / ZS; // 높이 px → 타일
const ONE = [1, 1, 1], TIRE = [0.045, 0.047, 0.05], HUB = [0.5, 0.51, 0.53];
const tinted = (type) => !TYPES[type].paint || type === 'sports' || type === 'pickup' || type === 'van' || type === 'taxi';
const norm = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; return n.map((q) => q / l); };

// 바퀴: 옆을 보는 원기둥
function wheel(m, f, r, R, side) {
  const N = 9, w = 0.016, a = r + side * 0.003, b = a - side * w;
  for (let k = 0; k < N; k++) {
    const t0 = (k / N) * Math.PI * 2, t1 = ((k + 1) / N) * Math.PI * 2, p = (t, z, q = R) => [f + Math.cos(t) * q, R + Math.sin(t) * q, z], tm = (t0 + t1) / 2;
    wall(m, p(t0, b), p(t1, b), p(t1, a), p(t0, a), Math.cos(tm), Math.sin(tm), 0, TIRE);
    const c = m.v(f, R, a, 0, 0, side, 0, TIRE); m.tri(c, m.v(...p(t0, a), 0, 0, side, 0, TIRE), m.v(...p(t1, a), 0, 0, side, 0, TIRE));
    const h = m.v(f, R, a + side * 0.0012, 0, 0, side, 0, HUB); m.tri(h, m.v(...p(t0, a + side * 0.0012, R * 0.56), 0, 0, side, 0, HUB), m.v(...p(t1, a + side * 0.0012, R * 0.56), 0, 0, side, 0, HUB));
  }
}

function carModel(type, paint) {
  const { L, W } = TYPES[type], big = L > 0.17;
  return model((m) => {
    const look = (q) => (q === GLASS ? [MAT.GLASS, ONE] : q === paint ? [MAT.PAINT, tinted(type) ? ONE : hsl3(q)] : [MAT.SOLID, hsl3(q)]);
    // 재질 PAINT 는 찍을 때 색을 곱하므로, 색마다 만든 모양은 흰색으로 찍는다
    const quad = (a, b, c, d, n, q, lo = 1) => { const [mat, col] = look(q); wall(m, a, b, c, d, n[0], n[1], n[2], col, lo, mat); };
    const box = (f0, f1, w, z0, z1, q, o = {}) => {
      const w1 = w - (o.i || 0), e0 = f0 + (o.a || 0), e1 = f1 - (o.b || 0), y0 = z0 * S, y1 = z1 * S;
      const B = [[f0, y0, -w], [f1, y0, -w], [f1, y0, w], [f0, y0, w]], T = [[e0, y1, -w1], [e1, y1, -w1], [e1, y1, w1], [e0, y1, w1]];
      for (let k = 0; k < 4; k++) { const a = B[k], b = B[(k + 1) % 4], c = T[(k + 1) % 4], d = T[k]; let n = norm(a, b, c); const out = [[0, -1], [1, 0], [0, 1], [-1, 0]][k]; if (n[0] * out[0] + n[2] * out[1] < 0) n = n.map((v) => -v); quad(a, b, c, d, n, q, z0 < 2 ? 0.7 : 0.92); }
      quad(T[0], T[1], T[2], T[3], [0, 1, 0], o.top || q);
    };
    const e = 0.0014;
    const skin = (f0, f1, w, z0, z1, q) => { for (const s of [-1, 1]) { const r = (w + e) * s; quad([f0, z0 * S, r], [f1, z0 * S, r], [f1, z1 * S, r], [f0, z1 * S, r], [0, 0, s], q); } };
    const end = (f, w, z0, z1, q, front) => { const s = front ? 1 : -1, x = f + s * 0.004; quad([x, z0 * S, -w], [x, z0 * S, w], [x, z1 * S, w], [x, z1 * S, -w], [s, 0, 0], q); };
    const flat = (f0, f1, w, z, q) => quad([f0, z * S + 0.001, -w], [f1, z * S + 0.001, -w], [f1, z * S + 0.001, w], [f0, z * S + 0.001, w], [0, 1, 0], q);
    const windows = (f0, f1, w, z0, z1, n) => { for (let k = 0; k < n; k++) { const s = (f1 - f0) / n; skin(f0 + s * k + s * 0.07, f0 + s * (k + 1) - s * 0.07, w, z0, z1, GLASS); } };
    build(type, paint, { box, skin, end, windows, flat, fore: false, chain: (...parts) => { for (const p of parts) p(); } });
    const R = big ? 0.026 : 0.0205;
    for (const f of L > 0.27 ? [-0.72, -0.5, 0.66] : big ? [-0.62, 0.62] : [-0.6, 0.6]) for (const s of [-1, 1]) wheel(m, L * f, s * W, R, s);
    // 등: 앞은 밤에, 뒤는 밤에 은은하게 · 브레이크를 밟으면 밝게
    const lamp = (x, s, col, k, mode) => { for (const r of [-W * 0.7, W * 0.7]) { const y = (big ? 2.3 : 1.7) * S, h = 0.0065, w = W * 0.2; wall(m, [x, y - h, r - w], [x, y - h, r + w], [x, y + h, r + w], [x, y + h, r - w], s, 0, 0, col, 1, 0); wall(m, [x + s * 0.0008, y - h, r - w], [x + s * 0.0008, y - h, r + w], [x + s * 0.0008, y + h, r + w], [x + s * 0.0008, y + h, r - w], s, 0, 0, col, 1, MAT.BULB, [k * 256, mode * 256, k * 256, mode * 256, k * 256, mode * 256, k * 256, mode * 256]); } };
    lamp(L + 0.0015, 1, [0.95, 0.95, 0.88], 2.6, BULB.NIGHT); lamp(-L - 0.0015, -1, [0.72, 0.05, 0.04], 2.4, BULB.AUX);
  });
}

export class Cars3D {
  constructor(gl) { this.gl = gl; this.sets = new Map(); this.col = new WeakMap(); }
  begin() { for (const s of this.sets.values()) s.clear(); }
  put(c, x, y, z, hx, hz, s, tail, pitch = 0) {
    let q = this.col.get(c);
    if (!q) {
      const list = TYPES[c.type].paint || PAINT, n = c.look % list.length, tint = tinted(c.type), key = tint ? c.type : c.type + n;
      let set = this.sets.get(key);
      if (!set) this.sets.set(key, (set = new InstSet(this.gl, carModel(c.type, list[n]), 16)));
      this.col.set(c, (q = { set, col: tint ? hsl3(list[n]) : ONE }));
    }
    q.set.add(x, y, z, s, hx, hz, q.col, tail, pitch);
  }
  end() { for (const s of this.sets.values()) s.upload(); }
  draw() { for (const s of this.sets.values()) s.draw(); }
}
