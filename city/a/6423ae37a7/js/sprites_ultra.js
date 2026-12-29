// 울트라(detail 6) 전용 스프라이트 그리기: 외벽 재질, 유리창, 나무, 구역 건물
// 기본 도형(상자·창·지붕·원통)은 sprites.js 의 것을 K 로 받아 쓴다 (순환 import 를 피하기 위해)
import { mulberry32 } from './world.js';

import { CAP } from './cap3d.js';
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${Math.max(0, Math.min(100, l))}%,${a})`;
function poly(g, pts, fill) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0], pts[k][1]);
  g.closePath(); g.fillStyle = fill; g.fill();
}
function vgrad(g, y0, y1, a, b) { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, a); q.addColorStop(1, b); return q; }

// 외벽 재질: 붉은 계열은 벽돌 줄눈, 나머지는 콘크리트·금속 판 이음. 높은 벽에는 빗물 자국
export function material(g, P, x0, y0, x1, y1, z0, h, [hu, sa, li]) {
  const w = x1 - x0, d = y1 - y0;
  if (w < 0.2 || d < 0.2) return;
  const r = mulberry32(((x0 * 311 + y1 * 97 + h * 13 + hu) * 1000) | 0);
  const faces = [(u, z) => P(x0 + w * u, y1, z), (u, z) => P(x1, y1 - d * u, z)]; // 왼쪽 벽, 오른쪽 벽
  const brick = hu <= 40 && sa >= 22 && li < 76;
  faces.forEach((F, side) => {
    const len = side ? d : w;
    g.lineWidth = 0.22;
    g.strokeStyle = brick ? hsl(hu, sa * 0.5, li + 14, 0.34) : hsl(hu, sa, li - 24, 0.26);
    g.beginPath();
    const dz = brick ? 1.15 : 4.5, du = brick ? 0.085 : 0.25;
    for (let z = z0 + dz, k = 0; z < z0 + h; z += dz, k++) {
      const a = F(0, z), b = F(1, z); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]);
      for (let u = (k & 1 ? du / 2 : du) / len; u < 1; u += du / len) { const p = F(u, z), q = F(u, z - dz); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); }
    }
    g.stroke();
    if (h > 12) for (let k = 0, n = Math.min(5, Math.ceil(len * 6)); k < n; k++) {
      const u = r(), v = Math.min(1, u + (0.015 + r() * 0.03) / len), ln = h * (0.2 + r() * 0.45), t = F(u, z0 + h), b = F(u, z0 + h - ln);
      poly(g, [t, F(v, z0 + h), F(v, z0 + h - ln), b], vgrad(g, t[1], b[1], 'rgba(30,26,22,0.16)', 'rgba(30,26,22,0)'));
    }
  });
}

// 유리창: 유리는 제 색보다 비친 풍경으로 보인다 — 위층은 하늘, 아래층은 맞은편 건물 그림자.
// 인방 그늘과 창턱으로 깊이를 주고, 커튼·블라인드를 섞어 창마다 다르게 보이게 한다
export function glassPanes(g, path, qL, qR, P, x0, y0, x1, y1, z0, h) {
  const r = mulberry32(((x0 * 997 + z0 * 131 + h * 17 + qL.length) * 1000) | 0);
  const yT = P(x1, y1, z0 + h)[1], yB = P(x1, y1, z0)[1];
  [[qL, 0], [qR, 1]].forEach(([qs, side]) => {
    const n = side ? 0.72 : 1, c = (R, G, B) => `rgb(${R * n | 0},${G * n | 0},${B * n | 0})`;
    const gr = g.createLinearGradient(0, yT - 8, 0, yB);
    gr.addColorStop(0, c(158, 190, 214)); gr.addColorStop(0.42, c(98, 130, 156)); gr.addColorStop(0.62, c(52, 70, 88)); gr.addColorStop(1, c(30, 40, 52));
    path(qs); g.fillStyle = gr; g.fill();
    if (h > 34) { // 맞은편 스카이라인이 비친 실루엣 (유리면 안쪽으로 잘라 그린다)
      g.save(); path(qs); g.clip();
      for (let k = 0; k < 5; k++) {
        const u = k / 5 + r() * 0.1, wd = 0.1 + r() * 0.14, top = z0 + h * (0.28 + r() * 0.4);
        const F = side ? (a, z) => P(x1, y1 - (y1 - y0) * a, z) : (a, z) => P(x0 + (x1 - x0) * a, y1, z);
        poly(g, [F(u, z0), F(u + wd, z0), F(u + wd, top), F(u, top)], `rgba(24,34,48,${0.22 + r() * 0.16})`);
      }
      g.restore();
    }
    for (const q of qs) {
      const v = r();
      if (v < 0.13) poly(g, q, 'rgba(232,222,200,0.42)'); // 커튼
      else if (v < 0.24) { // 반쯤 내린 블라인드
        const m = 0.35 + r() * 0.4, mix = (a, b) => [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m];
        poly(g, [mix(q[3], q[0]), mix(q[2], q[1]), q[2], q[3]], 'rgba(214,216,214,0.5)');
      } else if (v < 0.42) poly(g, q, 'rgba(8,14,24,0.26)');
      else if (v < 0.52) poly(g, q, 'rgba(215,232,246,0.22)');
    }
  });
  const all = qL.concat(qR);
  const edge = (a, b, style, w) => { g.strokeStyle = style; g.lineWidth = w; g.beginPath(); for (const q of all) { g.moveTo(q[a][0], q[a][1]); g.lineTo(q[b][0], q[b][1]); } g.stroke(); };
  edge(3, 2, 'rgba(0,0,0,0.5)', 0.6);
  edge(0, 3, 'rgba(0,0,0,0.28)', 0.35);
  edge(0, 1, 'rgba(255,255,255,0.45)', 0.4);
  g.strokeStyle = 'rgba(20,26,34,0.35)'; g.lineWidth = 0.28; g.beginPath();
  for (const q of all) { g.moveTo((q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2); g.lineTo((q[3][0] + q[2][0]) / 2, (q[3][1] + q[2][1]) / 2); }
  g.stroke();
}

// 나무: 가지 끝의 잎 뭉치마다 작은 잎 수십 장을 빛 방향 순서로 찍는다.
// 종류 v 0..15 — 활엽수(초록·연두·올리브, 단풍 하나), 침엽수(v%4===1), 키 큰 포플러(6, 11)
const LEAF = [[104, 30, 24], [140, 26, 19], [88, 34, 27], [112, 28, 21], [76, 34, 29], [132, 24, 20], [96, 32, 25], [118, 30, 22],
  [84, 36, 28], [146, 24, 18], [100, 28, 22], [92, 34, 27], [108, 32, 24], [136, 26, 20], [34, 44, 34], [70, 30, 28]];
export function treeUltra(g, P, px, py, s, v) {
  if (CAP.on) { CAP.tree(px, py, s, v % 4 === 1 ? 1 : v === 6 || v === 11 ? 2 : 0, LEAF[v]); return; }
  const [cx, cy] = P(px, py, 0), r = mulberry32(v * 7717 + ((px * 1000) | 0));
  const conifer = v % 4 === 1, poplar = v === 6 || v === 11, [hu, sa, li] = LEAF[v];
  g.strokeStyle = hsl(26, 22, 22); g.lineCap = 'round';
  g.lineWidth = 1.5 * s; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 0.2 * s, cy - (conifer ? 5 : 9) * s); g.stroke();
  if (!conifer) { g.lineWidth = 0.8 * s; g.beginPath(); for (const [bx, by] of [[-3.4, -12], [3.2, -12.5], [0.4, -15]]) { g.moveTo(cx, cy - 6.5 * s); g.lineTo(cx + bx * s, cy + by * s); } g.stroke(); }
  g.lineCap = 'butt';
  const leaf = [];
  if (conifer) {
    for (let k = 0; k < 420; k++) {
      const t = r(), tier = (t * 6) % 1, half = (1 - t) * 6.4 * (0.72 + 0.28 * (1 - tier)) + 0.4, a = r() * 2 - 1;
      leaf.push([a * half, -4 - t * 21 + Math.abs(a) * 1.6, 0.45 + r() * 0.5, 0.42 - a * 0.42 + (1 - tier) * 0.22 + (r() - 0.5) * 0.3]);
    }
  } else {
    const n = poplar ? 9 : 11;
    for (let k = 0; k < n; k++) {
      const a = r() * 6.283, d = Math.sqrt(r());
      const [x0, y0, rr] = poplar ? [Math.cos(a) * d * 2.2, -9 - (k / n) * 15, 2.3 + r()] : [Math.cos(a) * d * 5.6, -14 + Math.sin(a) * d * 4.6, 2.5 + r() * 1.5];
      for (let j = 0; j < 46; j++) {
        const b = r() * 6.283, e = Math.sqrt(r()) * rr, x = x0 + Math.cos(b) * e, y = y0 + Math.sin(b) * e * 0.85;
        // 밝기: 뭉치 안에서의 위치 + 나무 전체에서의 위치 (빛은 왼쪽 위)
        leaf.push([x, y, 0.42 + r() * 0.55, 0.5 - (x - x0) / rr * 0.24 - (y - y0) / rr * 0.36 - x / 16 - (y + 14) / 22 + (r() - 0.5) * 0.26]);
      }
    }
  }
  leaf.sort((a, b) => a[3] - b[3]);
  for (const [x, y, q, l] of leaf) {
    const t = Math.max(0, Math.min(1, l));
    g.fillStyle = hsl(hu - t * 14, sa + t * 8, li * 0.42 + t * li * 1.25);
    g.beginPath(); g.ellipse(cx + x * s, cy + y * s, q * 1.25 * s, q * 0.8 * s, x, 0, 6.283); g.fill();
  }
}

// ───────── 구역 건물 ─────────
// 용도마다 형태를 달리하고(주택·연립·아파트 / 상점·중층·고층 4형 / 창고·공장), 변형 번호로 색·층수·배치를 바꾼다
const WALL = {
  house: [[38, 18, 82], [30, 12, 76], [205, 10, 72], [22, 14, 66], [14, 34, 46], [45, 14, 86]],
  low: [[14, 36, 44], [28, 22, 64], [38, 14, 76], [210, 5, 66], [18, 28, 52], [40, 10, 82]],
  tower: [[40, 16, 82], [28, 30, 70], [205, 24, 74], [12, 34, 60], [96, 14, 72], [44, 10, 87], [218, 20, 66], [34, 38, 66]],
  glass: [[207, 46, 45], [174, 36, 40], [215, 38, 34], [34, 44, 50], [200, 16, 64], [192, 40, 48], [222, 30, 42], [158, 24, 40]],
  plant: [[210, 6, 66], [32, 12, 62], [205, 14, 52], [20, 14, 50], [150, 8, 54]],
};
const ROOF = [[14, 34, 36], [20, 18, 30], [215, 10, 34], [10, 22, 28], [28, 14, 40], [210, 6, 24]];
export const ZONE_MAXH = [0, 44, 84, 160]; // 레벨별 스프라이트 높이 여유 (낮은 건물은 작은 캔버스로)

export function ultraZone(K, g, P, zone, level, variant) {
  const { box, windows, roof, cyl, bits, lamp } = K, T = P.o ? [['#6b8798', '#1c2630'], ['#8fb0c4', '#26323e']] : [['#8fb0c4', '#26323e'], ['#6b8798', '#1c2630']]; // 앞 유리·옆 유리 색 (돌려 세운 건물은 앞이 그늘진 쪽) · bits: 그림자 계산에서 빼는 자잘한 부품, lamp(q): 밤에 켜질 창으로 기록
  const r = mulberry32(variant * 7919 + level * 131 + zone * 17), out = { emit: [] };
  const pick = (a) => a[(r() * a.length) | 0], lit = 'rgba(40,52,70,0.9)', litR = 'rgba(30,40,55,0.9)';
  const slab = (x0, y0, x1, y1, z, t, c) => bits(() => box(g, P, x0, y0, x1, y1, z, t, c));
  const wall = (pts, fill) => poly(g, pts.map((q) => P(...q)), fill);
  const line = (style, w, segs) => { g.strokeStyle = style; g.lineWidth = w; g.beginPath(); for (const [a, b] of segs) { g.moveTo(...P(...a)); g.lineTo(...P(...b)); } g.stroke(); };
  // 1층 유리 상가 (왼쪽 면 / 오른쪽 면)
  const shop = (x0, x1, y, z0, z1, n) => { for (let k = 0; k < n; k++) { const a = x0 + ((x1 - x0) * (k + 0.06)) / n, b = x0 + ((x1 - x0) * (k + 0.94)) / n, q = [P(a, y, z0), P(b, y, z0), P(b, y, z1), P(a, y, z1)]; poly(g, q, vgrad(g, q[2][1], q[0][1], ...T[0])); lamp(q); } };
  const shopR = (x, y0, y1, z0, z1, n) => { for (let k = 0; k < n; k++) { const a = y1 - ((y1 - y0) * (k + 0.06)) / n, b = y1 - ((y1 - y0) * (k + 0.94)) / n, q = [P(x, a, z0), P(x, b, z0), P(x, b, z1), P(x, a, z1)]; poly(g, q, vgrad(g, q[2][1], q[0][1], ...T[1])); lamp(q); } };
  // 벽을 두르는 얇은 띠(차양·층 구분). 앞쪽 두 면에만 붙인다 — 바닥 전체 크기의 판을 쓰면 윗면이 벽을 덮어 버린다
  const band = (x0, y0, x1, y1, z, t, d, c) => { slab(x0, y1, x1, y1 + d, z, t, c); slab(x1, y0, x1 + d, y1 + d, z, t, c); };
  const shrub = (x, y, q = 1) => { const [a, b] = P(x, y, 0); for (let k = 0; k < 14; k++) { const t = r(); g.fillStyle = hsl(100 + r() * 20, 30, 16 + t * 18); g.beginPath(); g.ellipse(a + (r() - 0.5) * 4 * q, b - 1 - t * 2.4 * q, 0.9 * q, 0.7 * q, 0, 0, 6.283); g.fill(); } };
  const pave = (c, n) => {
    const m = 0.02; wall([[m, m, 0], [1 - m, m, 0], [1 - m, 1 - m, 0], [m, 1 - m, 0]], c);
    if (n) { const s = []; for (let k = 1; k < n; k++) s.push([[k / n, m, 0], [k / n, 1 - m, 0]], [[m, k / n, 0], [1 - m, k / n, 0]]); line('rgba(0,0,0,0.14)', 0.25, s); }
  };
  // 발코니: 층마다 얇은 바닥판 + 유리 난간. face 0=왼쪽 면(y=edge) 1=오른쪽 면(x=edge)
  const balcony = (u0, u1, face, edge, h, n) => {
    for (let k = 1; k < n; k++) {
      const z = (h * k) / n, d = 0.045;
      if (face) slab(edge, u0, edge + d, u1, z - 0.6, 0.8, [0, 0, 76]); else slab(u0, edge, u1, edge + d, z - 0.6, 0.8, [0, 0, 84]);
      const F = face ? (u, q) => [edge + d, u, q] : (u, q) => [u, edge + d, q];
      wall([F(u0, z), F(u1, z), F(u1, z + 2.6), F(u0, z + 2.6)], face ? 'rgba(96,118,132,0.55)' : 'rgba(168,192,204,0.55)');
      line(face ? 'rgba(220,226,230,0.5)' : 'rgba(255,255,255,0.75)', 0.35, [[F(u0, z + 2.6), F(u1, z + 2.6)]]);
    }
  };
  const tank = (x, y, z) => bits(() => { box(g, P, x, y, x + 0.12, y + 0.12, z, 5, [30, 8, 58]); cyl(g, P, x + 0.24, y + 0.06, z, 2.6, 4.5, [205, 8, 72]); });
  const mast = (x, y, z, len) => { line('#8c8f94', 0.8, [[[x, y, z], [x, y, z + len]]]); const [a, b] = P(x, y, z + len); g.fillStyle = '#ff4a3a'; g.fillRect(a - 0.6, b - 0.6, 1.2, 1.2); };

  // 옥상 꾸밈: 0=헬기장 1=정원 2=태양광 3=수영장 (그림자 계산에서는 빠진다)
  const deck = (x0, y0, x1, y1, z, kind) => {
    const flat = (a, b, c, d, fill, dz = 0) => wall([[a, b, z + dz], [c, b, z + dz], [c, d, z + dz], [a, d, z + dz]], fill);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, sx = x1 - x0, sy = y1 - y0;
    if (K.up && kind < 2) K.up([P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)]); // 눈이 앉는 면 (태양광 판과 수영장은 드러나 있다)
    if (kind === 0) {
      flat(x0, y0, x1, y1, '#5d646b');
      const rad = Math.min(sx, sy) * 0.4, ring = [];
      for (let k = 0; k <= 20; k++) ring.push([[cx + Math.cos(k * 0.314) * rad, cy + Math.sin(k * 0.314) * rad, z], [cx + Math.cos((k + 1) * 0.314) * rad, cy + Math.sin((k + 1) * 0.314) * rad, z]]);
      line('#f2c84b', 0.8, ring);
      const u = rad * 0.45;
      line('#f4f6f8', 0.9, [[[cx - u, cy - u, z], [cx - u, cy + u, z]], [[cx + u, cy - u, z], [cx + u, cy + u, z]], [[cx - u, cy, z], [cx + u, cy, z]]]);
    } else if (kind === 1) {
      flat(x0, y0, x1, y1, '#b9ad99'); flat(x0 + sx * 0.08, y0 + sy * 0.08, x1 - sx * 0.08, y1 - sy * 0.08, '#5f8f45');
      for (let k = 0; k < 7; k++) {
        const [a, b] = P(x0 + sx * (0.18 + r() * 0.64), y0 + sy * (0.18 + r() * 0.64), z);
        g.fillStyle = hsl(96 + r() * 26, 42, 26 + r() * 14); g.beginPath(); g.ellipse(a, b - 1.6, 2.4, 1.9, 0, 0, 6.283); g.fill();
      }
    } else if (kind === 2) {
      for (let k = 0; k < 3; k++) {
        const a = y0 + sy * (0.1 + k * 0.3), b = a + sy * 0.19;
        wall([[x0 + sx * 0.08, b, z + 0.6], [x1 - sx * 0.08, b, z + 0.6], [x1 - sx * 0.08, a, z + 3], [x0 + sx * 0.08, a, z + 3]], '#25477d');
        line('rgba(190,214,255,0.7)', 0.35, [[[x0 + sx * 0.08, a, z + 3], [x1 - sx * 0.08, a, z + 3]], [[cx, b, z + 0.6], [cx, a, z + 3]]]);
      }
    } else {
      flat(x0, y0, x1, y1, '#d9d2c3'); flat(x0 + sx * 0.16, y0 + sy * 0.2, x1 - sx * 0.34, y1 - sy * 0.2, '#35b7d6');
      line('rgba(255,255,255,0.75)', 0.4, [[[x0 + sx * 0.24, cy, z], [x0 + sx * 0.5, cy, z]]]);
      for (let k = 0; k < 3; k++) { const [a, b] = P(x1 - sx * 0.18, y0 + sy * (0.22 + k * 0.28), z); g.fillStyle = ['#e2574c', '#f2b33d', '#3f8fd2'][k]; g.beginPath(); g.ellipse(a, b - 2.2, 2.3, 1.2, 0, 0, 6.283); g.fill(); }
    }
  };

  if (zone === 1 && level === 1) {
    const w = pick(WALL.house), rf = pick(ROOF), ax = r() < 0.5, m = 0.2, h = 9 + r() * 3;
    wall([[0.62, 0.8, 0], [0.78, 0.8, 0], [0.78, 1, 0], [0.62, 1, 0]], hsl(30, 5, 62)); // 진입로
    box(g, P, m, m, 0.8, 0.74, 0, h, w);
    windows(g, P, m, m, 0.8, 0.74, 1, h - 1, 3, 1, lit, litR, 0.5, 0.5);
    wall([[0.43, 0.742, 0], [0.53, 0.742, 0], [0.53, 0.742, h * 0.68], [0.43, 0.742, h * 0.68]], pick(['#5b3a28', '#2f4858', '#6e2f2a', '#39413a'])); // 현관문
    roof(g, P, m - 0.045, m - 0.045, 0.845, 0.785, h, 8 + r() * 4, rf, ax);
    slab(0.3, 0.3, 0.37, 0.37, h + 3, 9, [14, 24, 40]); // 굴뚝
    slab(0.38, 0.74, 0.58, 0.82, 0, 1, [30, 6, 70]);
    for (const [x, y] of [[0.14, 0.86], [0.26, 0.9], [0.9, 0.3], [0.9, 0.46], [0.88, 0.62]]) if (r() < 0.75) shrub(x, y, 0.9);
  } else if (zone === 1 && level === 2) {
    const w = pick(WALL.low), n = 3 + ((r() * 2) | 0), h = n * 9, m = 0.13;
    box(g, P, m, m, 0.87, 0.85, 0, h, w);
    windows(g, P, m, m, 0.87, 0.85, 0, h, 4, n, lit, litR, 0.46, 0.5);
    if (r() < 0.65) { balcony(0.2, 0.42, 0, 0.85, h, n); balcony(0.58, 0.8, 0, 0.85, h, n); }
    slab(m - 0.015, m - 0.015, 0.885, 0.865, h, 1.4, [w[0], w[1] * 0.6, w[2] + 8]);
    tank(0.3, 0.3, h + 1.4);
    slab(0.44, 0.85, 0.56, 0.95, 6, 0.8, [0, 0, 60]);
    for (let k = 0; k < 5; k++) shrub(0.1 + k * 0.17, 0.95, 0.8);
  } else if (zone === 1) {
    pave(hsl(95, 16, 42));
    const w = pick(WALL.tower), n = 8 + ((r() * 5) | 0), h = n * 8.4, m = 0.14;
    wall([[0.4, 0.86, 0], [0.6, 0.86, 0], [0.6, 1, 0], [0.4, 1, 0]], hsl(30, 5, 64));
    box(g, P, m, m, 0.86, 0.86, 0, h, w);
    windows(g, P, m, m, 0.86, 0.86, 0, h, 4, n, lit, litR, 0.56, 0.52);
    if (variant % 3 !== 2) { balcony(0.17, 0.4, 0, 0.86, h, n); balcony(0.6, 0.83, 0, 0.86, h, n); }
    balcony(0.3, 0.7, 1, 0.86, h, n);
    wall([[0.47, 0.861, 6], [0.53, 0.861, 6], [0.53, 0.861, h], [0.47, 0.861, h]], hsl(w[0] + 180, 12, w[2] - 26, 0.85)); // 세로 색 띠
    if (variant % 2) { deck(m + 0.03, m + 0.03, 0.83, 0.83, h, variant % 5 === 0 ? 3 : 1); tank(0.2, 0.2, h); }
    else { box(g, P, 0.3, 0.3, 0.66, 0.62, h, 6, [w[0], w[1], w[2] - 8]); tank(0.36, 0.36, h + 6); }
    slab(0.38, 0.86, 0.62, 0.97, 7, 1, [0, 0, 50]);
    for (const x of [0.1, 0.24, 0.76, 0.9]) shrub(x, 0.94, 1);
  } else if (zone === 2 && level === 1) {
    pave(hsl(32, 6, 62), 6);
    const hue = (r() * 360) | 0, m = 0.12, h = 13 + r() * 4, w = pick(WALL.low);
    box(g, P, m, m, 0.88, 0.86, 0, h, w);
    shop(0.16, 0.84, 0.861, 0.8, h * 0.58, 4); shopR(0.881, 0.16, 0.82, 0.8, h * 0.58, 4);
    wall([[m, 0.862, h * 0.64], [0.88, 0.862, h * 0.64], [0.88, 0.862, h * 0.86], [m, 0.862, h * 0.86]], hsl(hue, 32, 30));
    for (let k = 0; k < 9; k++) { const a = m + k * 0.0844, b = a + 0.0844; wall([[a, 0.862, h * 0.64], [b, 0.862, h * 0.64], [b, 0.95, h * 0.5], [a, 0.95, h * 0.5]], k & 1 ? hsl(38, 18, 86) : hsl(hue, 42, 40)); } // 줄무늬 차양
    const q = [P(0.34, 0.863, h * 0.69), P(0.66, 0.863, h * 0.69), P(0.66, 0.863, h * 0.81), P(0.34, 0.863, h * 0.81)];
    poly(g, q, hsl(hue, 20, 88)); lamp(q); // 간판
    slab(0.25, 0.28, 0.45, 0.46, h, 3.5, [210, 5, 66]); slab(0.55, 0.3, 0.68, 0.42, h, 2.6, [210, 5, 72]);
  } else if (zone === 2 && level === 2) {
    pave(hsl(30, 4, 58), 6);
    const n = 4 + ((r() * 3) | 0), h = 8 + n * 7.5, m = 0.1, brick = variant % 2 === 1;
    const w = brick ? pick([[14, 36, 42], [20, 26, 52], [26, 24, 60]]) : pick([[210, 5, 70], [205, 10, 58], [40, 8, 78]]);
    box(g, P, m, m, 0.9, 0.88, 0, h, w);
    if (brick) windows(g, P, m, m, 0.9, 0.88, 8, h - 8, 5, n, lit, litR, 0.56, 0.6);
    else windows(g, P, m, m, 0.9, 0.88, 8, h - 8, 3, n, lit, litR, 0.97, 0.56); // 띠창
    shop(0.14, 0.86, 0.881, 0.8, 6.4, 4); shopR(0.901, 0.14, 0.84, 0.8, 6.4, 4);
    band(m, m, 0.9, 0.88, 7, 1, 0.02, [w[0], w[1] * 0.5, w[2] - 14]);
    wall([[0.16, 0.902, 8.4], [0.42, 0.902, 8.4], [0.42, 0.902, 11], [0.16, 0.902, 11]], hsl((r() * 360) | 0, 46, 42));
    slab(m - 0.012, m - 0.012, 0.912, 0.892, h, 1.6, [w[0], w[1] * 0.5, w[2] + 6]);
    if (variant % 3 === 0) deck(0.16, 0.16, 0.84, 0.82, h + 1.6, 1);
    else if (variant % 3 === 1) deck(0.16, 0.16, 0.84, 0.82, h + 1.6, 2);
    else { slab(0.24, 0.24, 0.5, 0.42, h + 1, 5, [0, 0, 62]); slab(0.6, 0.28, 0.76, 0.4, h + 1, 3, [210, 5, 70]); slab(0.6, 0.52, 0.76, 0.64, h + 1, 3, [210, 5, 70]); }
  } else if (zone === 2) {
    pave(hsl(32, 5, 60), 8);
    const t = pick(WALL.glass), hh = 88 + r() * 44;
    const tower = (x0, y0, x1, y1, z, h, c, cols) => { box(g, P, x0, y0, x1, y1, z, h, c); windows(g, P, x0, y0, x1, y1, z, h, cols, Math.max(2, Math.round(h / 6.2)), lit, litR, 0.9, 0.74); };
    const fins = (x0, y0, x1, y1, z, h, n, col) => { const s = []; for (let k = 0; k <= n; k++) { const u = x0 + ((x1 - x0) * k) / n, v = y0 + ((y1 - y0) * k) / n; s.push([[u, y1, z], [u, y1, z + h]], [[x1, v, z], [x1, v, z + h]]); } line(col, 0.5, s); }; // 커튼월 세로 핀
    const lobby = (a, bx, by) => { shop(a + 0.03, bx - 0.03, by + 0.001, 0.6, 7.4, 5); shopR(bx + 0.001, a + 0.03, by - 0.03, 0.6, 7.4, 5); band(a, a, bx, by, 8, 1, 0.03, [210, 5, 48]); };
    const form = variant % 6;
    if (form === 0) { // 단이 지는 석재 고층
      const c = pick([[36, 14, 70], [28, 12, 62], [210, 5, 68]]);
      const stone = (a, b, z, h) => { box(g, P, a, a, b, b, z, h, c); windows(g, P, a, a, b, b, z, h, 5, Math.round(h / 7), lit, litR, 0.5, 0.62); slab(a - 0.012, a - 0.012, b + 0.012, b + 0.012, z + h, 1.4, [c[0], c[1], c[2] + 6]); };
      stone(0.1, 0.9, 0, hh * 0.48); lobby(0.1, 0.9, 0.9); slab(0.09, 0.09, 0.91, 0.91, hh * 0.48, 1.4, [c[0], c[1], c[2] + 6]);
      stone(0.19, 0.81, hh * 0.48, hh * 0.3); stone(0.3, 0.7, hh * 0.78, hh * 0.22);
      mast(0.5, 0.5, hh + 1, 18);
    } else if (form === 1) { // 매끈한 유리 판 + 빛나는 관
      tower(0.12, 0.12, 0.88, 0.88, 0, hh, t, 8); fins(0.12, 0.12, 0.88, 0.88, 8, hh - 8, 8, 'rgba(206,218,226,0.5)'); lobby(0.12, 0.88, 0.88);
      box(g, P, 0.14, 0.14, 0.86, 0.86, hh, 7, [t[0], t[1] * 0.6, t[2] + 12]); shop(0.15, 0.85, 0.861, hh + 1, hh + 6, 6); shopR(0.861, 0.15, 0.85, hh + 1, hh + 6, 6);
      if (variant === 1) deck(0.22, 0.22, 0.78, 0.78, hh + 7, 0);
      else slab(0.3, 0.3, 0.6, 0.6, hh + 7, 4, [210, 4, 58]);
    } else if (form === 2) { // 저층부 + 타워
      box(g, P, 0.07, 0.07, 0.93, 0.93, 0, 20, pick([[34, 10, 74], [210, 5, 72]])); windows(g, P, 0.07, 0.07, 0.93, 0.93, 8, 11, 7, 1, lit, litR, 0.86, 0.7); lobby(0.07, 0.93, 0.93);
      tower(0.14, 0.14, 0.74, 0.74, 20, hh - 20, t, 6); fins(0.14, 0.14, 0.74, 0.74, 20, hh - 20, 6, 'rgba(20,28,36,0.45)');
      for (let k = 0; k < 6; k++) { const [a, b] = P(0.14 + k * 0.14, 0.85, 20); g.fillStyle = hsl(108, 30, 22 + (k % 3) * 4); g.beginPath(); g.ellipse(a, b - 0.8, 2.2, 1.3, 0, 0, 6.283); g.fill(); } // 저층부 옥상 정원
      slab(0.22, 0.22, 0.6, 0.6, hh, 5, [210, 5, 52]); slab(0.3, 0.3, 0.42, 0.42, hh + 5, 3, [210, 5, 66]);
    } else if (form === 3) { // 높이가 다른 두 매스가 맞물린 타워
      tower(0.1, 0.1, 0.56, 0.86, 0, hh, t, 5); fins(0.1, 0.1, 0.56, 0.86, 8, hh - 8, 5, 'rgba(214,222,228,0.4)');
      tower(0.56, 0.16, 0.88, 0.86, 0, hh * 0.72, [t[0], t[1], t[2] + 10], 4); lobby(0.1, 0.88, 0.86);
      slab(0.2, 0.26, 0.44, 0.6, hh, 5, [210, 5, 56]); slab(0.64, 0.3, 0.8, 0.5, hh * 0.72, 3, [210, 5, 62]);
      mast(0.32, 0.4, hh + 5, 14);
    } else if (form === 4) { // 흰 수평 띠가 층마다 도는 따뜻한 색 타워 + 옥상 정원
      const c = pick([[16, 42, 54], [30, 46, 62], [354, 30, 50], [42, 34, 76]]);
      box(g, P, 0.13, 0.13, 0.85, 0.85, 0, hh, c); windows(g, P, 0.13, 0.13, 0.85, 0.85, 8, hh - 8, 4, Math.round(hh / 8), lit, litR, 0.6, 0.6);
      for (let z = 16; z < hh - 3; z += 8) band(0.13, 0.13, 0.85, 0.85, z, 0.9, 0.035, [40, 12, 90]);
      lobby(0.13, 0.85, 0.85); slab(0.12, 0.12, 0.86, 0.86, hh, 1.6, [40, 10, 88]);
      deck(0.18, 0.18, 0.8, 0.8, hh + 1.6, 1);
    } else { // 위로 갈수록 좁아지는 푸른 유리 타워 + 첨탑
      const c = pick(WALL.glass), up = (d) => [c[0], c[1], c[2] + d];
      tower(0.11, 0.11, 0.89, 0.89, 0, hh * 0.55, c, 7); lobby(0.11, 0.89, 0.89); slab(0.1, 0.1, 0.9, 0.9, hh * 0.55, 1.6, [210, 12, 86]);
      tower(0.19, 0.19, 0.81, 0.81, hh * 0.55, hh * 0.3, up(6), 5); slab(0.18, 0.18, 0.82, 0.82, hh * 0.85, 1.6, [210, 12, 86]);
      tower(0.29, 0.29, 0.71, 0.71, hh * 0.85, hh * 0.17, up(12), 3); slab(0.34, 0.34, 0.66, 0.66, hh * 1.02, 3, [210, 10, 80]);
      mast(0.5, 0.5, hh * 1.02 + 3, 24);
    }
  } else {
    // 산업: 골함석 벽·하역장·굴뚝
    pave(hsl(34, 5, 46), 4);
    const corr = (x0, y0, x1, y1, h) => { const s = []; for (let k = 1; k < 24; k++) { const u = x0 + ((x1 - x0) * k) / 24, v = y0 + ((y1 - y0) * k) / 24; s.push([[u, y1, 0], [u, y1, h]], [[x1, v, 0], [x1, v, h]]); } line('rgba(0,0,0,0.13)', 0.35, s); };
    const dock = (x0, x1, y, n) => { for (let k = 0; k < n; k++) { const a = x0 + ((x1 - x0) * (k + 0.14)) / n, b = x0 + ((x1 - x0) * (k + 0.86)) / n, s = []; wall([[a, y, 0.6], [b, y, 0.6], [b, y, 7], [a, y, 7]], hsl(210, 5, 44 + (k % 2) * 8)); for (let z = 2; z < 7; z += 1.2) s.push([[a, y, z], [b, y, z]]); line('rgba(0,0,0,0.25)', 0.3, s); wall([[a, y, 0.1], [b, y, 0.1], [b, y, 0.9], [a, y, 0.9]], '#c9a227'); } };
    const w = pick(WALL.plant);
    if (level === 1) {
      const m = 0.09, h = 12 + r() * 3;
      box(g, P, m, m, 0.91, 0.82, 0, h, w); corr(m, m, 0.91, 0.82, h); dock(0.16, 0.7, 0.822, 3);
      for (let k = 0; k < 3; k++) { // 톱니 지붕
        const a = m + k * 0.2733, b = a + 0.2733;
        wall([[a, m, h], [a, 0.82, h], [b, 0.82, h + 5], [b, m, h + 5]], hsl(210, 5, 50 + k * 2)); wall([[b, m, h], [b, 0.82, h], [b, 0.82, h + 5], [b, m, h + 5]], hsl(205, 16, 58)); wall([[a, 0.82, h], [b, 0.82, h], [b, 0.82, h + 5]], hsl(w[0], w[1], w[2] - 5));
      }
      slab(0.78, 0.86, 0.92, 0.95, 0, 4, pick([[12, 46, 38], [208, 40, 36], [140, 22, 34]])); // 컨테이너
    } else if (level === 2) {
      const m = 0.07, h = 20 + r() * 5;
      box(g, P, m, m, 0.93, 0.84, 0, h, w); corr(m, m, 0.93, 0.84, h); dock(0.12, 0.6, 0.842, 2);
      windows(g, P, m, m, 0.93, 0.84, h * 0.58, h * 0.32, 8, 1, lit, litR, 0.86, 0.7);
      cyl(g, P, 0.26, 0.28, h, 3, 27, [18, 12, 50], 1); cyl(g, P, 0.46, 0.28, h, 3, 21, [18, 12, 54]);
      bits(() => { for (let k = 0; k < 4; k++) cyl(g, P, 0.6 + (k % 2) * 0.16, 0.46 + (k >> 1) * 0.16, h, 2.2, 2.6, [210, 6, 64]); });
      out.emit.push([0.26, 0.28, h + 27], [0.46, 0.28, h + 21]);
    } else {
      const h = 26;
      box(g, P, 0.06, 0.06, 0.6, 0.94, 0, h, w); corr(0.06, 0.06, 0.6, 0.94, h); dock(0.12, 0.54, 0.942, 2);
      windows(g, P, 0.06, 0.06, 0.6, 0.94, h * 0.6, h * 0.28, 6, 1, lit, litR, 0.86, 0.7);
      for (const y of [0.28, 0.72]) {
        cyl(g, P, 0.8, y, 0, 7, 21, [210, 5, 74]);
        const [a, b] = P(0.8, y, 0); g.strokeStyle = 'rgba(0,0,0,0.2)'; g.lineWidth = 0.35;
        for (let z = 5; z < 21; z += 5) { g.beginPath(); g.ellipse(a, b - z, 7, 3.5, 0, 0, Math.PI); g.stroke(); }
      }
      line('#8d949a', 1, [[[0.8, 0.28, 17], [0.6, 0.28, 17]], [[0.8, 0.72, 17], [0.6, 0.72, 17]]]); // 배관
      cyl(g, P, 0.24, 0.26, h, 3.4, 44, [20, 8, 60], 2); cyl(g, P, 0.42, 0.26, h, 2.6, 34, [20, 8, 54]);
      out.emit.push([0.24, 0.26, h + 44], [0.42, 0.26, h + 34]);
    }
  }
  return out;
}
