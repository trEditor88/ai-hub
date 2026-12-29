// 무너진 건물 그림. 건물과 같은 도형 함수(box·windows·선·면)로만 그리므로 2D 스프라이트와 3D 모델이 한 코드에서 나온다.
// 모양은 다섯 가지: 껍데기(타 버린 벽) · 반쪽(한쪽만 서 있음) · 골조(기둥과 바닥판) · 더미(낮은 돌무더기) · 터(기초와 굴뚝·벽 조각).
// 얼마나 세게 맞았는지(hit)와 원래 높이로 고르고, 무너진 방향은 씨앗마다 다르다. 그을린 땅은 여기가 아니라 scars.js 가 칠한다.
import { BUILDINGS } from './config.js';
import { mulberry32 } from './world.js';
import { CAP } from './cap3d.js';

// 벽 색 [색조, 채도, 밝기]: 주거 = 벽돌·미장, 상업 = 콘크리트, 산업 = 붉은 벽돌·철판, 시설 = 콘크리트
const WALL = [[[34, 7, 58], [210, 6, 56], [22, 14, 54]], [[16, 34, 42], [36, 18, 62], [24, 24, 52]], [[210, 6, 56], [205, 10, 48], [34, 8, 62]], [[12, 30, 38], [205, 8, 46], [28, 20, 44]]];
const FLAT = new Set(['park', 'plaza', 'playground', 'golf', 'lakepark', 'arboretum', 'cemetery', 'solar', 'rainwater', 'botanic', 'futsal', 'campsite', 'greenhouse', 'paddy']); // 원래 높은 건물이 없던 곳

const RUIN_COUNT = (r) => (r.w * r.h > 4 ? 4 : r.lean ? 6 : 10); // 큰 잔해는 그림이 크므로 가짓수를 줄인다
export const ruinKey = (r) => `r${r.type || 'z' + r.zone}-${r.w}${r.h}-${r.level}-${r.lean}${r.burnt}${r.hit || 0}-${r.seed % RUIN_COUNT(r)}`;

// 원래 건물이 얼마나 높았나 → 남을 수 있는 벽의 높이(px)
function heightOf(r) {
  if (r.lean || FLAT.has(r.type)) return 0;
  const def = BUILDINGS[r.type], n = r.w * r.h;
  if (!def) return ([0, 12, 27, 50][r.level] || 12) * (n > 1 ? 1.25 : 1);
  return Math.min(88, 12 + 3 * Math.min(def.w, def.h) + (((def.art && def.art.h) || 20) + (def.apt ? (def.art.hl || 0) * ((r.level || 1) - 1) : 0)) * 0.42);
}
const SHELL = 0, HALF = 1, FRAME = 2, HEAP = 3, BASE = 4;
const PICK = { // [낮은 건물, 높은 건물] — 앞에서부터 돌아가며 쓰므로 씨앗이 다르면 이웃끼리 겹치지 않는다
  0: [[SHELL, HALF, BASE, SHELL, HEAP, SHELL, HALF, HEAP, SHELL, BASE], [HALF, FRAME, SHELL, HALF, HEAP, FRAME, SHELL, HALF, FRAME, HEAP]],
  1: [[HEAP, BASE, HALF, HEAP, SHELL, BASE, HEAP, HALF, HEAP, BASE], [HALF, HEAP, FRAME, HALF, HEAP, FRAME, HALF, HEAP, SHELL, FRAME]],
  2: [[BASE, HEAP, BASE, BASE, HEAP, BASE, HEAP, BASE, BASE, HEAP], [HEAP, FRAME, BASE, HEAP, HEAP, BASE, HALF, HEAP, FRAME, HEAP]],
};
const styleOf = (r, H) => (!H ? HEAP : PICK[r.hit || 0][H > 22 ? 1 : 0][(r.seed % RUIN_COUNT(r) + r.w + (r.type ? r.type.length : 0)) % 10]);
export const ruinHeight = (r) => heightOf(r) * 1.1 + 22;

export function drawRuin(K, g, P, r) {
  const { box, windows } = K, rnd = mulberry32((r.seed % RUIN_COUNT(r)) * 7919 + r.level * 131 + r.zone * 17 + r.w * 977 + r.h * 53 + (r.hit || 0) * 389 + 3);
  const H0 = heightOf(r), W = r.w, D = r.h, A = W * D, pal = WALL[r.zone] || WALL[0], [hu, sa, li] = pal[(rnd() * pal.length) | 0], style = styleOf(r, H0);
  const char = r.burnt ? 1 : 0, wall = [hu, sa * (char ? 0.66 : 0.8), li - char * 12], slab = [30, 5, char ? 36 : 47];
  const R = (a, b) => a + rnd() * (b - a), cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const H = H0 * ({ [SHELL]: 0.92, [HALF]: 1, [FRAME]: 1, [HEAP]: 0.3, [BASE]: 0.5 }[style]) * (r.hit === 2 ? 0.6 : 1) * R(0.85, 1);
  const items = []; // [깊이, 그리기]: 뒤(왼쪽 위)부터 앞으로
  const put = (x0, y0, x1, y1, z0, h, c, top = 8, f) => { if (x1 - x0 > 0.005 && y1 - y0 > 0.005 && h > 0.2) items.push([x0 + x1 + y0 + y1 + z0 * 0.004, () => { box(g, P, x0, y0, x1, y1, z0, h, c, top); if (f) f(); }]); };
  const line = (x0, y0, z0, x1, y1, z1, w, c) => { const a = P(x0, y0, z0), b = P(x1, y1, z1); g.strokeStyle = c || (char ? 'rgb(70,50,39)' : 'rgb(120,84,62)'); g.lineWidth = w; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); };
  // 비스듬한 면 [x, y, z] 넷. 2D 에서는 기울기로 밝기를 정하고, 3D 에서는 진짜 빛이 비춘다
  const face = (q, [h, s, l]) => {
    const a = q[1].map((v, k) => v - q[0][k]), b = q[2].map((v, k) => v - q[0][k]); a[2] /= 39; b[2] /= 39;
    let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const m = Math.hypot(...n) || 1; n = n.map((v) => (v / m) * (n[2] < 0 ? -1 : 1));
    const t = CAP.on ? 0 : (-0.3 * n[0] + 0.5 * n[1] + 0.8 * n[2] - 0.8) * 42;
    g.beginPath(); q.forEach((p, k) => { const v = P(p[0], p[1], p[2]); if (k) g.lineTo(v[0], v[1]); else g.moveTo(v[0], v[1]); }); g.closePath(); g.fillStyle = `hsl(${h},${s}%,${Math.max(6, l + t)}%)`; g.fill();
  };
  // 무너진 방향: (cx, cy) 쪽이 뚫렸다. up(x, y) = 그 자리에 남은 높이의 비율 0~1
  const cor = (rnd() * 4) | 0, cx = W * (cor & 1 ? R(0.8, 1.15) : R(-0.15, 0.2)), cy = D * (cor & 2 ? R(0.8, 1.15) : R(-0.15, 0.2)), diag = Math.hypot(W, D);
  const open = style === HALF ? R(0.44, 0.6) : style === FRAME ? R(0.14, 0.34) : style === SHELL ? R(0.1, 0.36) : 2, soft = style === HALF ? 0.16 : 0.3;
  const up = (x, y) => cl((Math.hypot(x - cx, y - cy) / diag - open) / soft);

  // ── 돌무더기 바닥: 낮은 봉우리 한둘을 이은 울퉁불퉁한 면
  const m = 0.05, G = A > 6 ? 0.34 : A > 1 ? 0.24 : 0.19, nx = Math.max(4, Math.round((W - 2 * m) / G)), ny = Math.max(4, Math.round((D - 2 * m) / G));
  const peak = (r.lean ? 3.4 : style === HEAP ? 5 + H0 * 0.17 : style === HALF ? 4 + H0 * 0.14 : style === FRAME ? 3.4 + H0 * 0.06 : 2.6) * (FLAT.has(r.type) ? 0.35 : 1);
  const lumps = Array.from({ length: Math.max(1, Math.round((style === HEAP ? 2 : 1.4) * Math.sqrt(A))) }, (_, k) => (k === 0 && style !== HEAP ? [cx * 0.55 + W * 0.225, cy * 0.55 + D * 0.225, R(0.3, 0.42), 1] : [R(0.22, W - 0.22), R(0.22, D - 0.22), R(0.24, 0.46), R(0.45, 1)]));
  const hs = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const x = m + (i / nx) * (W - 2 * m), y = m + (j / ny) * (D - 2 * m), rim = i === 0 || j === 0 || i === nx || j === ny; let z = 0;
    for (const [a, b, s, k] of lumps) z = Math.max(z, k * Math.exp(-((x - a) ** 2 + (y - b) ** 2) / (s * s * (A > 1 ? 1.7 : 1)))) ;
    hs.push(rim ? 0 : z * peak * R(0.55, 1.2) + R(0, 1.1));
  }
  const ground = (x, y) => { const i = Math.min(nx, Math.max(0, Math.round(((x - m) / (W - 2 * m)) * nx))), j = Math.min(ny, Math.max(0, Math.round(((y - m) / (D - 2 * m)) * ny))); return hs[j * (nx + 1) + i]; };
  const jx = Array.from(hs, () => R(-0.22, 0.22) * G), jy = Array.from(hs, () => R(-0.22, 0.22) * G);
  const vert = (i, j) => { const k = j * (nx + 1) + i, rim = i === 0 || j === 0 || i === nx || j === ny; return [m + (i / nx) * (W - 2 * m) + jx[k] * (rim ? 0.8 : 1), m + (j / ny) * (D - 2 * m) + jy[k] * (rim ? 0.8 : 1), hs[k] + 0.3]; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = [vert(i, j), vert(i + 1, j), vert(i + 1, j + 1), vert(i, j + 1)], z = q[0][2] + q[1][2] + q[2][2] + q[3][2];
    if (z < 2.6 && rnd() < 0.75) continue; // 얇은 곳은 탄 땅이 그대로 드러난다
    const v = rnd(), c = v < 0.45 ? [hu, sa * 0.42, li * 0.62 - char * 8 + R(-5, 5)] : [30, 7, (char ? 25 : 38) + R(-6, 7)];
    items.push([q[0][0] + q[2][0] + q[0][1] + q[2][1] - 0.06, () => { face([q[0], q[1], q[2]], c); face([q[0], q[2], q[3]], [c[0], c[1], c[2] + 1.5]); }]);
  }

  const t = 0.055, rebar = (x, y, z) => { const a = R(3, 8), dx = R(-0.05, 0.05), dy = R(-0.05, 0.05); items.push([2 * (x + y) + 0.03, () => line(x, y, z - 1, x + dx, y + dy, z + a, 1)]); };
  // ── 벽: 네 면을 토막으로. 높이는 무너진 방향에서 멀수록 높고, 위 끝은 들쭉날쭉하다
  const walls = (keep, holes) => {
    const e = 0.1, side = (len, at) => { const n = Math.max(3, Math.round((len - 2 * e) / 0.17)), s = (len - 2 * e) / n; let v = R(0.4, 1); for (let k = 0; k < n; k++) { v = v * 0.55 + R(0, 1) * 0.45; at(e + k * s, e + (k + 1) * s, v); } };
    const seg = (x0, y0, x1, y1, v) => {
      const u = up((x0 + x1) / 2, (y0 + y1) / 2); let h = H * u * keep * (0.72 + 0.4 * v); if (v < 0.24) h *= 0.45;
      if (h < 1.8) return;
      const b = char ? Math.min(h * 0.4, 8) : Math.min(h * 0.2, 3), hole = holes && h > 9;
      put(x0, y0, x1, y1, 0, h - b, wall, 6, hole ? () => K.bits(() => { const rows = Math.max(1, Math.round(h / 11)), f = (h - b - 1) / rows; for (let q = 0; q < rows; q++) windows(g, P, x0, y0, x1, y1, 1 + q * f, f, 1, 1, 'rgba(14,12,12,0.95)', 'rgba(9,8,8,0.95)', 0.62, 0.55); }) : null);
      items.push([x0 + x1 + y0 + y1 + 0.012 + h * 0.001, () => box(g, P, x0, y0, x1, y1, h - b, b, [hu, sa * 0.35, (li - 14) * (char ? 0.5 : 0.85)], 4)]);
      if (h > 14 && rnd() < 0.3) rebar(x0 + (x1 - x0) * R(0.2, 0.8), y0 + (y1 - y0) * R(0.2, 0.8), h);
    };
    side(W, (a, b, v) => seg(a, e, b, e + t, v)); side(D, (a, b, v) => seg(e, a, e + t, b, v));
    side(W, (a, b, v) => seg(a, D - e - t, b, D - e, v)); side(D, (a, b, v) => seg(W - e - t, a, W - e, b, v));
  };
  // ── 바닥판: 층마다, 그 자리 높이가 남은 곳만. 무너진 쪽 끝은 아래로 꺾인다
  const FL = 11, floors = (keep, gap) => {
    const n = A > 6 ? 0.5 : 0.27, cxn = Math.max(3, Math.round((W - 0.3) / n)), cyn = Math.max(3, Math.round((D - 0.3) / n)), sx = (W - 0.3) / cxn, sy = (D - 0.3) / cyn;
    for (let z = FL, f = 0; z < H * keep; z += FL, f++) for (let j = 0; j < cyn; j++) for (let i = 0; i < cxn; i++) {
      const x = 0.15 + i * sx, y = 0.15 + j * sy, u = up(x + sx / 2, y + sy / 2) * H * keep;
      if (u < z + 1 || rnd() < gap) continue;
      const c = [slab[0], slab[1], slab[2] + 5 + R(-3, 3)];
      if (u < z + FL * 0.7 && rnd() < 0.5) { const k = R(3, 8), dx = Math.sign(cx - W / 2), px = rnd() < 0.5; items.push([2 * x + 2 * y + sx + sy + z * 0.004 + 0.02, () => { const Z = (a, b) => z + 1 - ((px ? (dx > 0 ? a : 1 - a) : b) * k); face([[x, y, Z(0, 0)], [x + sx, y, Z(1, 0)], [x + sx, y + sy, Z(1, 1)], [x, y + sy, Z(0, 1)]], c); }]); }
      else put(x, y, x + sx + 0.004, y + sy + 0.004, z, 1.4, c, 7);
    }
  };
  const columns = (step, c) => {
    const n = Math.max(2, Math.round((W - 0.3) / step)), k = Math.max(2, Math.round((D - 0.3) / step));
    for (let j = 0; j <= k; j++) for (let i = 0; i <= n; i++) {
      const x = 0.15 + (i / n) * (W - 0.3), y = 0.15 + (j / k) * (D - 0.3), h = Math.max(R(0, 5), H * up(x, y) * R(0.8, 1.06)); if (rnd() < 0.08) continue;
      put(x - c, y - c, x + c, y + c, 0, h, [slab[0], slab[1], slab[2] + 2], 6); if (h > 9 && rnd() < 0.6) rebar(x, y, h);
    }
  };

  if (style === SHELL) {
    walls(1, 1);
    if (H > 24) floors(0.75, 0.5);
    else for (let k = 0, n = Math.round(3 * Math.sqrt(A)); k < n; k++) { const x = R(0.18, W - 0.2), z = H * R(0.55, 0.85), y = D * R(0.4, 0.6); if (up(x, 0.15) > 0.6) items.push([2 * x + y + 0.3, () => line(x, 0.14, z, x + R(-0.06, 0.06), y, z * R(0.1, 0.7), 1.7)]); } // 내려앉은 서까래
  } else if (style === HALF) { walls(1, 1); floors(0.95, 0.06); if (A > 1) columns(0.8, 0.035); }
  else if (style === FRAME) { columns(A > 6 ? 0.8 : A > 1 ? 0.55 : 0.36, A > 1 ? 0.035 : 0.028); floors(1, 0.16); }
  else if (style === BASE && H0) {
    // 기초 둘레 + 홀로 선 것 하나둘(집이면 굴뚝, 아니면 벽 조각·승강기 통)
    const e = 0.1, b = [hu, sa * 0.5, li - 8 - char * 6];
    for (const [x0, y0, x1, y1] of [[e, e, W - e, e + t], [e, e, e + t, D - e], [e, D - e - t, W - e, D - e], [W - e - t, e, W - e, D - e]]) {
      const along = x1 - x0 > y1 - y0, L = along ? x1 - x0 : y1 - y0, n = Math.max(3, Math.round(L / 0.2)); for (let k = 0; k < n; k++) { const h = R(-1, 4.5); if (h < 0.9) continue; const a = (k / n) * L, z = ((k + 1) / n) * L; along ? put(x0 + a, y0, x0 + z, y1, 0, h, b, 7) : put(x0, y0 + a, x1, y0 + z, 0, h, b, 7); }
    }
    for (let k = 0, n = Math.max(1, Math.round(Math.sqrt(A) * R(0.8, 1.7))); k < n; k++) {
      const x = R(0.2, W - 0.42), y = R(0.2, D - 0.42), h = Math.max(7, H * R(0.7, 1.5));
      if (r.zone === 1 && H0 < 22) { put(x, y, x + 0.11, y + 0.11, 0, h + 5, [14, 32, 34 - char * 6], 6); put(x - 0.012, y - 0.012, x + 0.122, y + 0.122, h + 5, 1.6, [14, 24, 30 - char * 6], 6); }
      else if (rnd() < 0.5) { put(x, y, x + 0.2, y + 0.2, 0, h * 1.2, [slab[0], slab[1], slab[2] + 2], 5); rebar(x + 0.1, y + 0.1, h * 1.2); }
      else { const q = rnd() < 0.5; let z = h; for (let s = 0; s < 3; s++) { const X = x + (q ? s * 0.12 : 0), Y = y + (q ? 0 : s * 0.12); put(X, Y, X + (q ? 0.12 : t), Y + (q ? t : 0.12), 0, z, wall, 5); z *= R(0.45, 0.8); } }
    }
  }

  // ── 흩어진 조각: 더미 위에 얹힌 토막과 기울어진 판. 그림자·불빛 목록에는 넣지 않는다
  const n = Math.round((r.lean ? 7 : style === HEAP ? 13 : 8) * A ** 0.8 * (FLAT.has(r.type) ? 0.5 : 1));
  for (let k = 0; k < n; k++) {
    const x = R(0.06, W - 0.16), y = R(0.06, D - 0.16), s = R(0.03, 0.1), s2 = R(0.03, 0.1), z = Math.max(0, ground(x, y) - 0.6), h = R(1, 3.2), q = rnd(), col = q < 0.5 ? [hu, sa * 0.6, li - char * 10 + R(-8, 6)] : [slab[0], slab[1], slab[2] + R(-8, 12)];
    items.push([2 * (x + y) + s + s2 + 0.03, () => K.bits(() => box(g, P, x, y, x + s, y + s2, z, h, col, 9))]);
  }
  for (let k = 0, q = Math.round((style === HEAP ? 3.2 : 1.6) * Math.sqrt(A) * (H0 ? 1 : 0.5)); k < q; k++) { // 기울어 박힌 판
    const x = R(0.15, W - 0.4), y = R(0.15, D - 0.4), a = R(0.14, 0.27), b = R(0.12, 0.24), z = ground(x + a / 2, y + b / 2), u = R(2, 5 + H0 * 0.07), px = rnd() < 0.5, c = [slab[0], slab[1], slab[2] + R(0, 12)], Z = (i, j) => z + ((px ? i : j) ? 0.6 : u);
    const q4 = [[x, y, Z(0, 0)], [x + a, y, Z(1, 0)], [x + a, y + b, Z(1, 1)], [x, y + b, Z(0, 1)]];
    items.push([2 * (x + y) + a + b + 0.05, () => { face(q4.map((p) => [p[0], p[1], Math.max(0, p[2] - 1.3)]), [c[0], c[1], c[2] - 16]); face(q4, c); }]);
  }
  for (let k = 0, q = Math.round((r.lean ? 1 : 2.4) * Math.sqrt(A)); k < q; k++) { // 쓰러진 들보
    const x = R(0.15, W - 0.45), y = R(0.15, D - 0.45), a = R(0, 1.57), L = R(0.2, 0.42), z = ground(x, y) + R(2, 5 + H * 0.12), z1 = ground(x + L * 0.5, y + L * 0.5) + 0.6;
    items.push([2 * (x + y) + 0.4, () => line(x, y, z, x + Math.cos(a) * L, y + Math.sin(a) * L, z1, r.lean ? 1.3 : 1.9)]);
  }
  items.sort((a, b) => a[0] - b[0]);
  for (const it of items) it[1]();
  return { emit: [] };
}
