// 3D 보기 — 기차·배·비행기. 어디로 어떻게 움직이는지는 2D 와 같은 것(trains.js, movers.js)을 그대로 쓰고, 여기서는 모양만 입힌다.
import { hsl3, ZS } from './cap3d.js';
import { wall, MAT } from './v3d_mesh.js';
import { InstSet, model, BULB } from './v3d_inst.js';
import { SHIPS, JETS } from './movers_art.js';
import { pose } from './movers_air.js';

const S = 1 / ZS, ONE = [1, 1, 1], CARL = 0.57, CARW = 0.115, SHIP_K = 0.8, G = { mat: MAT.GLASS }, P = { mat: MAT.PAINT };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (a, b, c) => { const u = sub(b, a), v = sub(c, a), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; return n.map((q) => q / l); };
const T = (v, d) => [v, d, v, d, v, d, v, d];

// 도구: 앞(f)·오른쪽(r)·높이(z px). 색 = [h,s,l] 이거나 G(유리)·P(찍을 때 준 색)
export function tools(m, K = 1) {
  const at = (f, r, z) => [f * K, z * S * K, r * K];
  const face = (a, b, c, d, out, q, lo = 1) => { let n = norm(a, b, c); if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = n.map((v) => -v); const mat = q.mat || 0; wall(m, a, b, c, d, n[0], n[1], n[2], mat ? ONE : hsl3(q), lo, mat); };
  const poly = (pts, q, up = 1) => { const mat = q.mat || 0, col = mat ? ONE : hsl3(q), n = norm(pts[0], pts[1], pts[2]), s = n[1] * up < 0 ? -1 : 1, v = pts.map((p) => m.v(p[0], p[1], p[2], n[0] * s, n[1] * s, n[2] * s, mat, col)); for (let k = 1; k + 1 < v.length; k++) m.tri(v[0], v[k], v[k + 1]); };
  // 밑면 다각형을 z0→z1 로 세운다. inset: 윗면을 옆으로 오므리는 비율, insetF: 앞뒤로
  const prism = (base, z0, z1, q, top = q, inset = 1, insetF = 1) => {
    const lo = base.map(([f, r]) => at(f, r, z0)), hi = base.map(([f, r]) => at(f * insetF, r * inset, z1)), c = [base.reduce((a, b) => a + b[0], 0) / base.length * K, 0, base.reduce((a, b) => a + b[1], 0) / base.length * K];
    for (let k = 0; k < base.length; k++) { const j = (k + 1) % base.length; face(lo[k], lo[j], hi[j], hi[k], [(lo[k][0] + lo[j][0]) / 2 - c[0], 0, (lo[k][2] + lo[j][2]) / 2 - c[2]], q, z0 < 1 ? 0.75 : 0.93); }
    if (top) poly(hi, top);
  };
  const box = (f0, f1, r0, r1, z0, z1, q, top, inset, insetF) => prism([[f0, r0], [f1, r0], [f1, r1], [f0, r1]], z0, z1, q, top, inset, insetF);
  const rect = (f0, f1, w, z0, z1, q, top, inset, insetF) => box(f0, f1, -w, w, z0, z1, q, top, inset, insetF);
  const e = 0.002;
  const skin = (f0, f1, w, z0, z1, q) => { for (const s of [-1, 1]) { const r = (w + e) * s; face(at(f0, r, z0), at(f1, r, z0), at(f1, r, z1), at(f0, r, z1), [0, 0, s], q); } };
  // 창: 낮에는 유리, 밤에는 불이 들어온다
  const win = (f0, f1, w, z0, z1, k = 0.9) => { for (const s of [-1, 1]) { const r = (w + e) * s; wall(m, at(f0, r, z0), at(f1, r, z0), at(f1, r, z1), at(f0, r, z1), 0, 0, s, [1, 0.8, 0.52], 1, MAT.BULB, T(k * 256, BULB.NIGHT * 256)); } };
  const bulb = (f, r, z, h, col, k, mode) => { const a = h / K, zh = h * ZS / K; for (const [n, q] of [[[1, 0, 0], [[a, -a], [a, a]]], [[-1, 0, 0], [[-a, -a], [-a, a]]], [[0, 0, 1], [[-a, a], [a, a]]], [[0, 0, -1], [[-a, -a], [a, -a]]]]) wall(m, at(f + q[0][0], r + q[0][1], z - zh), at(f + q[1][0], r + q[1][1], z - zh), at(f + q[1][0], r + q[1][1], z + zh), at(f + q[0][0], r + q[0][1], z + zh), n[0], n[1], n[2], col, 1, MAT.BULB, T(k * 256, mode * 256)); const t = [[-a, -a], [a, -a], [a, a], [-a, a]].map(([x, y]) => at(f + x, r + y, z + zh)); wall(m, ...t, 0, 1, 0, col, 1, MAT.BULB, T(k * 256, mode * 256)); };
  const pole = (f, r, z0, z1, q, w = 0.008) => box(f - w, f + w, r - w, r + w, z0, z1, q);
  // 앞뒤로 누운 원통: prof = [[f, 반지름, 높이 중심(px)], …]
  const tube = (prof, q, r = 0, N = 9, sy = 1) => {
    const mat = q.mat || 0, col = mat ? ONE : hsl3(q), rows = prof.map(([f, R, z], k) => { const a = prof[Math.max(0, k - 1)], b = prof[Math.min(prof.length - 1, k + 1)], sl = -(b[1] - a[1]) / ((b[0] - a[0]) || 1e-6), l = Math.hypot(1, sl); return Array.from({ length: N + 1 }, (_, j) => { const t = (j / N) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), p = at(f, r + c * R, z); return m.v(p[0], p[1] + s * R * sy * K, p[2], sl / l, s / l, c / l, mat, col, 0.85 + 0.15 * s); }); });
    for (let k = 0; k + 1 < rows.length; k++) for (let j = 0; j < N; j++) m.quad(rows[k][j], rows[k + 1][j], rows[k + 1][j + 1], rows[k][j + 1]);
  };
  // 납작한 판 (날개): pts = [[f, r], …], 두께 h, 바깥으로 갈수록 dih 만큼 들림
  const slab = (pts, z, h, q, dih = 0) => { const hi = pts.map(([f, r]) => at(f, r, z + h / 2 + Math.abs(r) * dih)), lo = pts.map(([f, r]) => at(f, r, z - h / 2 + Math.abs(r) * dih)); poly(hi, q, 1); poly(lo, q, -1); for (let k = 0; k < pts.length; k++) { const j = (k + 1) % pts.length; face(lo[k], lo[j], hi[j], hi[k], sub(hi[k], hi[(k + 2) % pts.length]), q); } };
  const wings = (pts, z, h, q, dih) => { for (const s of [-1, 1]) slab(pts.map(([f, r]) => [f, r * s]), z, h, q, dih); };
  // 세운 판 (꼬리날개): f = [아래 앞, 위 앞, 위 뒤, 아래 뒤], r = [아래, 위]
  const fin = (f, r0, r1, z, h, q) => { const a = [at(f[0], r0, z), at(f[1], r1, z + h), at(f[2], r1, z + h), at(f[3], r0, z)]; for (const s of [-1, 1]) { const o = a.map((p) => [p[0], p[1], p[2] + s * 0.004 * K]); face(o[0], o[1], o[2], o[3], [0, 0, s], q); } };
  return { at, face, poly, prism, box, rect, skin, win, bulb, pole, tube, slab, wings, fin };
}

// ───────── 기차 ─────────
const BODY = [{ body: [0, 0, 94], roof: [210, 10, 82], stripe: [216, 78, 42] }, { body: [205, 8, 76], roof: [210, 6, 60], stripe: [142, 62, 36] }, { body: [4, 68, 42], roof: [215, 8, 34], stripe: [46, 90, 55] }];
const CONT = [[8, 66, 46], [206, 62, 42], [42, 76, 50], [140, 42, 38], [268, 26, 48], [0, 0, 70]], DARK = [215, 10, 16];
function carriage(m, kind, form) { // form: 0 머리 · 1 가운데 · 화물 2~4 (컨테이너·탱크·석탄)
  const t = tools(m), L = CARL / 2, w = CARW, q = BODY[kind];
  for (const f of [-L * 0.62, L * 0.62]) { t.rect(f - 0.085, f + 0.085, w * 0.8, 0.5, 3, DARK); for (const o of [-0.05, 0.05]) t.rect(f + o - 0.022, f + o + 0.022, w * 0.9, 0.2, 2.2, [215, 8, 34]); }
  t.rect(-L - 0.06, -L + 0.02, 0.022, 2.4, 3.6, DARK);
  if (form >= 2) {
    t.rect(-L, L, w * 0.95, 3, 4.4, [215, 6, 30]);
    if (form === 2) for (const [a, b] of [[-L + 0.02, -0.01], [0.01, L - 0.02]]) { t.rect(a, b, w * 0.92, 4.4, 11.5, P); for (let u = 1; u < 8; u++) t.skin(a + ((b - a) * u) / 8 - 0.003, a + ((b - a) * u) / 8 + 0.003, w * 0.92, 4.8, 11.2, [0, 0, 22]); }
    else if (form === 3) { t.tube([[-L + 0.03, 0.02, 8], [-L + 0.05, w * 0.72, 8], [L - 0.05, w * 0.72, 8], [L - 0.03, 0.02, 8]], P, 0, 11); t.rect(-0.04, 0.04, 0.035, 11, 13, [0, 0, 60]); }
    else { t.rect(-L + 0.02, L - 0.02, w * 0.92, 4.4, 9, [18, 45, 34], [210, 8, 14]); for (const f of [-0.15, 0, 0.15]) t.rect(f - 0.08, f + 0.08, w * 0.78, 9, 11, [215, 8, 12], [215, 8, 12], 0.3, 1); }
    return;
  }
  const nose = form ? 0 : kind === 0 ? 0.2 : 0.06, fb = L - nose, z1 = 10.6;
  t.rect(-L, fb, w, 2.6, z1, q.body); t.rect(-L, fb, w, z1, 13, q.body, q.roof, 0.62);
  if (nose) { // 앞머리
    const lo = [[fb, -w], [L, -w * 0.5], [L, w * 0.5], [fb, w]], tip = kind === 0 ? 5.4 : 11.5, hi = [[fb, -w * 0.62, 13], [kind === 0 ? fb + 0.03 : L - 0.012, -w * 0.45, 13], [kind === 0 ? fb + 0.03 : L - 0.012, w * 0.45, 13], [fb, w * 0.62, 13]];
    const A = lo.map(([f, r]) => t.at(f, r, 2.6)), B = [[fb, -w, z1], [L, -w * 0.5, tip], [L, w * 0.5, tip], [fb, w, z1]].map((p) => t.at(...p)), C = hi.map((p) => t.at(...p));
    for (const k of [0, 1, 2]) { t.face(A[k], A[k + 1], B[k + 1], B[k], [k === 1 ? 1 : 0.4, 0, k - 1], q.body); t.face(B[k], B[k + 1], C[k + 1], C[k], [1, 0.8, k - 1], k === 1 ? G : q.body); }
    t.poly(C, q.roof); t.bulb(L - 0.004, -w * 0.34, 4, 0.011, [1, 0.97, 0.85], 3, BULB.AUX); t.bulb(L - 0.004, w * 0.34, 4, 0.011, [1, 0.97, 0.85], 3, BULB.AUX);
  }
  const a = -L + 0.02, n = kind === 0 ? 7 : 5, st = (fb - a) / n;
  t.skin(a, fb, w, 3.6, 4.8, q.stripe);
  if (kind < 2) for (let u = 0; u < n; u++) { const f = a + u * st; if (kind === 1 && (u === 1 || u === 3)) t.skin(f + 0.01, f + st - 0.01, w, 3.2, 9.6, [205, 6, 50]); t.win(f + 0.013, f + st - 0.013, w + 0.001, 6.6, 9.2); }
  else { for (let u = 0; u < 6; u++) t.skin(a + 0.08 + u * 0.045, a + 0.1 + u * 0.045, w, 6, 9.4, [0, 0, 16]); t.win(fb - 0.07, fb - 0.01, w, 7, 10); t.rect(-L * 0.55, L * 0.1, w * 0.5, 13, 15, [215, 6, 40]); }
  if (kind < 2) { t.rect(-0.12, 0.1, w * 0.42, 13, 14.2, [210, 6, 56]); if (form) { t.pole(-0.2, 0, 13, 17, [215, 8, 26], 0.006); t.rect(-0.206, -0.194, w * 0.8, 17, 17.5, [215, 8, 26]); } } // 냉방기·집전기
}

// ───────── 배 ─────────
const GRAY = [210, 7, 64], WHITE = [0, 0, 92], DK = [215, 12, 26];
function ship(m, kind) {
  const D = SHIPS[kind], L = D.L, w = D.wd, h = D.hh, t = tools(m, SHIP_K * (D.k || 1));
  if (kind === 'sub') { t.tube([[-L * 0.52, 0.004, 0.6], [-L * 0.38, w * 0.7, 0.6], [-L * 0.1, w, 0.6], [L * 0.34, w, 0.6], [L * 0.47, w * 0.6, 0.6], [L * 0.51, 0.01, 0.6]], [220, 10, 17], 0, 10, 0.8); t.rect(-L * 0.04, L * 0.14, w * 0.4, 2, 10, [220, 10, 20], undefined, 0.8, 1); t.rect(L * 0.04, L * 0.1, w * 1.3, 6, 6.8, [220, 10, 24]); t.pole(L * 0.05, 0, 10, 17, DK); t.fin([-L * 0.4, -L * 0.46, -L * 0.51, -L * 0.5], 0, 0, 1, 7, [220, 10, 20]); return; }
  const bow = [[L * 0.22, -w], [L * 0.38, -w * 0.66], [L / 2, 0], [L * 0.38, w * 0.66], [L * 0.22, w]], hull = [[-L / 2, -w * 0.82], [-L * 0.42, -w], ...bow, [-L * 0.42, w], [-L / 2, w * 0.82]];
  t.prism(hull.map(([f, r]) => [f * 0.97, r * 0.94]), -1.5, h * 0.35, [4, 58, 34], null, 1.03, 1.01); t.prism(hull, h * 0.35, h, D.hull, D.deck, 1.04, 1.015);
  const mast = (f, a, b) => { t.pole(f, 0, a, b, DK, 0.007); t.rect(f - 0.006, f + 0.006, w * 0.42, b - 3, b - 2.3, DK); };
  const house = (f0, f1, r, z0, z1, q = WHITE, wn = 0) => { t.rect(f0, f1, r, z0, z1, q); if (wn) for (let k = 0; k < wn; k++) { const s = (f1 - f0) / wn; t.win(f0 + s * k + s * 0.16, f0 + s * (k + 1) - s * 0.16, r + 0.001, z1 - 2.2, z1 - 0.7); } };
  const gun = (f, z) => { t.rect(f - 0.05, f + 0.05, w * 0.34, z, z + 2.6, GRAY, undefined, 0.7, 0.99); t.rect(f + 0.03, f + 0.2, 0.007, z + 1.4, z + 2, DK); };
  switch (kind) {
    case 'carrier':
      t.prism([[-L * 0.47, -w * 1.25], [-L * 0.2, -w * 1.5], [L * 0.2, -w * 1.2], [L * 0.44, -w * 0.62], [L * 0.44, w * 0.62], [L * 0.2, w * 1.02], [-L * 0.47, w * 1.02]], h, h + 1.6, [210, 8, 42], [215, 6, 30]);
      for (let k = 0; k < 9; k++) t.box(-L * 0.44 + k * L * 0.095, -L * 0.44 + k * L * 0.095 + L * 0.05, -0.008, 0.008, h + 1.6, h + 1.75, WHITE);
      t.box(-0.12, 0.26, w * 0.55, w * 0.95, h + 1.6, h + 10, GRAY); t.box(-0.02, 0.16, w * 0.6, w * 0.9, h + 10, h + 15, GRAY); t.pole(0.05, w * 0.75, h + 15, h + 25, DK); for (let k = 0; k < 4; k++) t.box(0.0 + k * 0.05, 0.03 + k * 0.05, w * 0.545, w * 0.55, h + 7, h + 8.6, G);
      for (const [f, r] of [[-0.62, -0.18], [-0.42, -0.2], [-0.22, -0.2], [-0.66, 0.16], [-0.44, 0.17], [0.42, 0.13]]) { const j = [[0.12, 0], [0.02, 0.025], [-0.07, 0.085], [-0.1, 0.085], [-0.09, 0.03], [-0.13, 0.03], [-0.13, -0.03], [-0.09, -0.03], [-0.1, -0.085], [-0.07, -0.085], [0.02, -0.025]].map(([a, b]) => [f + a * 0.8, r + b * 0.8]); t.poly(j.map(([a, b]) => t.at(a, b, h + 3)), [210, 7, 62]); t.rect(f - 0.09, f + 0.06, 0, h + 1.7, h + 3, GRAY); t.fin([f - 0.05, f - 0.08, f - 0.1, f - 0.095], r, r, h + 3, 3, [210, 7, 56]); }
      break;
    case 'destroyer': case 'frigate': case 'corvette':
      house(-L * 0.2, L * 0.13, w * 0.74, h, h + 5, GRAY, 4); t.rect(-L * 0.02, L * 0.1, w * 0.62, h + 5, h + 10.5, GRAY, undefined, 0.86, 1); t.rect(L * 0.07, L * 0.105, w * 0.5, h + 8, h + 9.6, G); t.rect(-L * 0.14, -L * 0.07, w * 0.3, h + 5, h + 11, GRAY, DK); mast(L * 0.03, h + 10.5, h + 23); gun(L * 0.25, h); t.rect(-L * 0.44, -L * 0.24, w * 0.7, h, h + 0.4, [215, 8, 38]); t.rect(-L * 0.24, -L * 0.2, w * 0.6, h, h + 6, GRAY); break;
    case 'patrol': house(-L * 0.18, L * 0.12, w * 0.65, h, h + 5, WHITE, 3); mast(0, h + 5, h + 13); gun(L * 0.24, h); break;
    case 'amphib': house(-L * 0.05, L * 0.22, w * 0.8, h, h + 7, GRAY, 6); t.rect(L * 0.02, L * 0.15, w * 0.55, h + 7, h + 12, GRAY); mast(L * 0.08, h + 12, h + 22); t.rect(-L * 0.45, -L * 0.08, w * 0.85, h, h + 0.4, [215, 6, 34]); break;
    case 'container':
      house(-L * 0.46, -L * 0.33, w * 0.78, h, h + 15, WHITE, 3); t.rect(-L * 0.45, -L * 0.36, w * 0.95, h + 15, h + 17.5, WHITE); t.win(-L * 0.36, -L * 0.34, w * 0.9, h + 12, h + 14); t.rect(-L * 0.455, -L * 0.42, w * 0.25, h + 17, h + 23, [212, 60, 38], DK); mast(-L * 0.38, h + 17, h + 25);
      for (let k = 0; k < 7; k++) { const f0 = -L * 0.31 + k * L * 0.1; for (let c = 0; c < 3; c++) { const r0 = (c - 1.5) * w * 0.62, lv = k > 5 ? 1 : 2 + ((k * 7 + c * 5) % 3); if (k > 4 && c !== 1) { if (k > 5) continue; } for (let z = 0; z < lv; z++) t.box(f0, f0 + L * 0.094, r0 + 0.004, r0 + w * 0.6, h + z * 3.2, h + z * 3.2 + 3, CONT[(k * 5 + c * 3 + z * 2) % 6]); } }
      break;
    case 'tanker':
      house(-L * 0.46, -L * 0.32, w * 0.78, h, h + 12, WHITE, 3); t.rect(-L * 0.44, -L * 0.4, w * 0.25, h + 12, h + 17, [12, 60, 40], DK); mast(-L * 0.35, h + 12, h + 20);
      for (const r of [-0.35, 0, 0.35]) t.box(-L * 0.28, L * 0.34, w * r - 0.008, w * r + 0.008, h + 1, h + 1.8, [12, 30, 56]); for (const f of [-0.18, 0, 0.18]) t.rect(L * f - 0.02, L * f + 0.02, w * 0.62, h, h + 2.6, [12, 40, 46]); t.pole(L * 0.04, 0, h, h + 8, DK, 0.01); break;
    case 'cargo':
      house(-L * 0.46, -L * 0.28, w * 0.74, h, h + 11, WHITE, 3); t.rect(-L * 0.43, -L * 0.38, w * 0.25, h + 11, h + 16, [4, 60, 40], DK); for (const f of [-0.2, 0.0, 0.2]) t.rect(L * f, L * (f + 0.15), w * 0.7, h, h + 2.6, [30, 40, 46], [30, 26, 56]); for (const f of [-0.03, 0.18]) { t.pole(L * f, 0, h, h + 14, [40, 70, 52], 0.011); t.rect(L * f, L * f + 0.16, 0.008, h + 12, h + 13, [40, 70, 52]); } break;
    case 'ferry':
      house(-L * 0.42, L * 0.24, w * 0.84, h, h + 5, WHITE, 9); house(-L * 0.34, L * 0.16, w * 0.7, h + 5, h + 10, WHITE, 7); house(L * 0.02, L * 0.14, w * 0.6, h + 10, h + 13.5, WHITE, 2); t.rect(-L * 0.2, -L * 0.1, w * 0.25, h + 10, h + 16, [4, 65, 46], DK); t.skin(-L * 0.42, L * 0.24, w * 0.84, h + 0.4, h + 1.4, [212, 70, 40]); break;
    default: house(-L * 0.28, L * 0.02, w * 0.6, h, h + 6, WHITE, 2); mast(L * 0.1, h, h + 13); t.rect(-L * 0.44, -L * 0.3, w * 0.6, h, h + 1.4, [35, 40, 40]);
  }
  t.bulb(L * 0.44, 0, h + 1.4, 0.006, [1, 0.95, 0.8], 3, BULB.NIGHT); t.bulb(-L * 0.45, 0, h + 1.6, 0.006, [1, 0.9, 0.7], 2, BULB.NIGHT);
}
function wake(m) { // 물살: 뒤로 벌어지며 가늘어지는 거품 줄
  const F = [0.82, 0.88, 0.9], q = (a, b, c, d) => wall(m, a, b, c, d, 0, 1, 0, F);
  for (const s of [-1, 1]) for (let k = 0; k < 13; k++) { const f = (u) => 0.32 - u * 1.9, r = (u) => (0.1 + u * 0.42) * s, w = (u) => 0.017 * (1 - u) * (0.7 + ((k * 7) % 5) * 0.12), a = k / 13, b = (k + 0.55 + ((k * 3) % 4) * 0.12) / 13; q([f(a), 0, r(a) - w(a)], [f(b), 0, r(b) - w(b)], [f(b), 0, r(b) + w(b)], [f(a), 0, r(a) + w(a)]); }
  for (let k = 0; k < 14; k++) { const f = -0.48 - k * 0.075, w = 0.016 * (1 - k / 16), r = (((k * 5) % 7) / 7 - 0.43) * 0.13; q([f, 0, r - w], [f - 0.06, 0, r - w * 0.6], [f - 0.06, 0, r + w * 0.6], [f, 0, r + w]); }
}

// ───────── 비행기 ─────────
function airliner(m, heavy, radome) {
  const t = tools(m), b = heavy ? [212, 8, 62] : [210, 14, 94], R = heavy ? 0.05 : 0.04, z = 2.6;
  t.tube([[-0.46, 0.006, z + 1.2], [-0.34, R * 0.72, z + 0.5], [-0.2, R, z], [0.3, R, z], [0.39, R * 0.76, z - 0.2], [0.45, R * 0.3, z - 0.5], [0.465, 0.004, z - 0.6]], b, 0, 12);
  t.wings([[0.12, 0.03], [-0.06, 0.4], [-0.11, 0.4], [-0.07, 0.03]], heavy ? z + 1.4 : z - 1, 0.5, heavy ? [212, 8, 56] : [210, 10, 80], heavy ? 0 : 3);
  t.wings([[-0.33, 0.02], [-0.42, 0.15], [-0.46, 0.15], [-0.43, 0.02]], z + (heavy ? 10 : 0.8), 0.35, heavy ? [212, 8, 56] : [210, 10, 80]);
  t.fin([-0.28, -0.4, -0.47, -0.44], 0, 0, z + 1.2, 9, heavy ? [212, 8, 50] : P);
  for (const r of heavy ? [0.13, 0.24] : [0.14]) for (const s of [-1, 1]) { const f = 0.08 - r * 0.42; t.tube([[f - 0.04, 0.012, z - 2], [f, 0.019, z - 2], [f + 0.06, 0.018, z - 2]], heavy ? [212, 6, 44] : [212, 8, 74], r * s, 8); t.rect(f + 0.055, f + 0.06, 0, z - 2, z - 2, DK); }
  if (!heavy) { for (let k = 0; k < 18; k++) t.win(-0.24 + k * 0.032, -0.24 + k * 0.032 + 0.014, R - 0.001, z + 0.2, z + 1); t.skin(-0.3, 0.36, R - 0.002, z - 0.7, z - 0.3, P); }
  t.rect(0.385, 0.42, R * 0.5, z + 0.3, z + 1.1, G); if (radome) { t.pole(-0.1, 0, z + 1, z + 7, DK); t.tube([[-0.24, 0.02, z + 7], [-0.2, 0.09, z + 7], [-0.1, 0.13, z + 7], [0, 0.09, z + 7], [0.04, 0.02, z + 7]], [212, 8, 70], 0, 12, 0.14); }
  t.bulb(0.0 - 0.1, -0.4, z + (heavy ? 1.4 : 0), 0.006, [1, 0.1, 0.06], 5, BULB.AUX); t.bulb(-0.1, 0.4, z + (heavy ? 1.4 : 0), 0.006, [0.1, 1, 0.3], 5, BULB.AUX); t.bulb(0.44, 0, z - 1.6, 0.008, [1, 0.97, 0.88], 3, BULB.NIGHT);
}
function fighter(m, name) {
  const J = JETS[name], t = tools(m), c = J.tone, z = 2.2, lift = [c[0], c[1], c[2] + 6];
  if (J.half) { const p = J.half; for (const s of [-1, 1]) for (let k = 0; k + 2 < p.length; k++) t.slab([p[0], p[k + 1], p[k + 2]].map(([f, r]) => [f, r * s]), z, 0.7, c); t.tube([[-0.16, 0.01, z], [-0.04, 0.06, z + 0.2], [0.1, 0.06, z + 0.2], [0.21, 0.01, z]], lift, 0, 9, 0.6); t.rect(0.09, 0.15, 0.03, z + 1.2, z + 1.9, G); for (const s of [-1, 1]) t.tube([[-0.12, 0.01, z + 0.3], [-0.02, 0.03, z + 0.4], [0.07, 0.02, z + 0.3]], lift, 0.1 * s, 7, 0.6); t.bulb(-0.18, -0.5, z, 0.006, [1, 0.1, 0.06], 5, BULB.AUX); t.bulb(-0.18, 0.5, z, 0.006, [0.1, 1, 0.3], 5, BULB.AUX); return; }
  const w = J.bw;
  t.tube([[J.tail, w * 0.72, z], [-0.1, w, z], [0.04, w * 0.95, z], [0.2, w * 0.55, z], [J.nose - 0.08, w * 0.3, z - 0.2], [J.nose, 0.003, z - 0.3]], c, 0, 10, 0.52);
  t.tube([[J.can[1] - 0.05, 0.004, z + 1.4], [J.can[1] + 0.03, 0.026, z + 1.5], [J.can[0] - 0.05, 0.022, z + 1.2], [J.can[0], 0.003, z + 0.7]], G, 0, 8, 1.1);
  const wing = J.wing || [[0.06, 0.13], [-0.1, 0.36], [-0.18, 0.36], [-0.15, 0.13]];
  t.wings(wing.length === 6 ? [wing[0], wing[3], wing[4], wing[5]] : wing, z, 0.45, c); t.wings(J.stab, z - 0.2, 0.35, c); if (J.lex) t.wings(J.lex, z + 0.4, 0.4, lift); if (J.glove) t.wings(J.glove, z + 0.3, 0.6, lift);
  const F = J.fin; for (const s of F.single ? [0] : [-1, 1]) t.fin(F.f, F.r[0] * s, F.r[1] * s, z + 0.6, F.h * 0.8, J.accent || c);
  for (const e of J.eng) for (const s of e ? [-1, 1] : [0]) t.tube([[J.tail - 0.05, 0.022, z], [J.tail + 0.02, 0.032, z]], DK, e * s, 8); 
  for (const e of J.eng) for (const s of e ? [-1, 1] : [0]) { const f = J.tail - 0.045, r = e * s, p = [[-0.02, -0.02], [-0.02, 0.02], [0.02, 0.02], [0.02, -0.02]].map(([a, b]) => { const q = t.at(f, r + a, z); return [q[0], q[1] + b, q[2]]; }); wall(m, ...p, -1, 0, 0, [1, 0.5, 0.16], 1, MAT.BULB, T(900, BULB.SIG * 256)); } // 배기 불꽃: 추력을 낼 때(aux = 1)만
  const tip = wing.reduce((a, b) => (b[1] > a[1] ? b : a)); t.bulb(tip[0] - 0.03, -tip[1], z, 0.006, [1, 0.1, 0.06], 5, BULB.AUX); t.bulb(tip[0] - 0.03, tip[1], z, 0.006, [0.1, 1, 0.3], 5, BULB.AUX);
}

const CONT_RGB = CONT.map((c) => hsl3(c)), TANK_RGB = [hsl3([210, 10, 26]), hsl3([0, 0, 80])];
export class Movers3D {
  constructor(gl) { this.gl = gl; this.sets = new Map(); }
  set(key, make, cap = 8) { let s = this.sets.get(key); if (!s) this.sets.set(key, (s = new InstSet(this.gl, model(make, 1024), cap))); return s; }
  clear() { for (const s of this.sets.values()) s.clear(); }
  // night 0~1, deck(x, z) = 그 자리 다리 높이(타일)
  fill(R, night, deck) {
    this.clear();
    const M = R.movers, t = M.t;
    for (const list of R.trains.carsByTile(null).values()) for (const c of list) {
      const end = c.k === 0 || c.k === c.n - 1, dir = c.k === c.n - 1 && c.n > 1 ? -1 : 1, freight = c.kind === 2 && !end, form = freight ? 2 + ((c.seed >> 1) % 3) : end ? 0 : 1;
      const col = form === 2 ? CONT_RGB[c.seed % 6] : form === 3 ? TANK_RGB[c.seed % 2] : null, y0 = deck(c.x + c.hx * 0.25, c.y + c.hy * 0.25), y1 = deck(c.x - c.hx * 0.25, c.y - c.hy * 0.25);
      this.set(`t${c.kind}${form}`, (m) => carriage(m, c.kind, form)).add(c.x, (y0 + y1) / 2 + 0.02, c.y, 1, c.hx * dir, c.hy * dir, col, c.k === 0 ? Math.max(0.25, night) : 0, Math.max(-0.4, Math.min(0.4, (y0 - y1) * 2 * dir)));
    }
    for (const f of M.fleets.values()) for (const s of f.ships) {
      const bob = Math.sin(t * 1.3 + s.x + s.y), D = SHIPS[s.kind];
      this.set('s' + s.kind, (m) => ship(m, s.kind), 4).add(s.x, bob * 0.006, s.y, 1, s.hx, s.hy, null, 0, Math.sin(t * 0.9 + s.x) * 0.008);
      if (s.moving) this.set('wake', wake, 16).add(s.x, 0.014, s.y, D.L * 0.72 * (0.97 + 0.03 * Math.sin(t * 5 + s.x)), s.hx, s.hy);
    }
    for (const op of M.flights) {
      const q = pose(op, t - op.t0); if (!q) continue;
      const jet = op.type === 'jet' || op.type === 'vtol' || op.type === 'bomber', name = jet ? op.model || (op.stealth ? 'f22' : 'f18') : op.type, key = jet ? 'j' + name : name + (op.radome ? 'r' : '');
      const blink = (t * 1.4 + op.t0) % 1 < 0.35 ? 1 : 0.12, hl = Math.hypot(q.hx, q.hy) || 1;
      this.set(key, (m) => (jet ? fighter(m, name) : airliner(m, op.type === 'heavy', op.radome)), 6)
        .add(q.x, (q.z - 1.5) * S * 0.9 + 0.012, q.y, op.s * Math.min(1, q.fade * 1.4 + 0.05), q.hx / hl, q.hy / hl, op.livery ? hsl3(op.livery) : null, q.thrust && jet ? 1 : blink * (0.25 + 0.75 * night), Math.sin((q.pitch * Math.PI) / 180) * 1.4);
    }
    for (const s of this.sets.values()) s.upload();
  }
  draw() { for (const s of this.sets.values()) s.draw(); }
}
