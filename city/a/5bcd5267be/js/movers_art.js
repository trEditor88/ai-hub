// 상·최상·프로·울트라용 비행기와 배 그림. 벡터로 매 프레임 그리므로 단순한 도형만 쓰고 그라데이션은 만들지 않는다.
// proj(x, y, z) → 화면 좌표. 기지 스프라이트(sprites_military.js)도 자기 투영을 넘겨 같은 그림을 쓴다.
import { TW, TH } from './config.js';

const HW = TW / 2, HH = TH / 2, TAU = Math.PI * 2;
const iso = (x, y, z) => [(x - y) * HW, (x + y) * HH - z];

// 배 종류: 길이 L · 반폭 wd (타일), 선체 높이 hh (px), 색 [hue,sat,light]
export const SHIPS = {
  carrier:   { L: 2.0,  wd: 0.3,   hh: 8,   hull: [210, 8, 46],  deck: [215, 6, 34], k: 1.1 }, // k: 배 전체(함교·함재기 포함)를 10% 크게
  destroyer: { L: 1.45, wd: 0.15,  hh: 6,   hull: [210, 8, 50],  deck: [210, 6, 62] },
  frigate:   { L: 1.2,  wd: 0.14,  hh: 5.5, hull: [210, 8, 54],  deck: [210, 6, 64] },
  corvette:  { L: 0.95, wd: 0.12,  hh: 4.5, hull: [210, 8, 56],  deck: [210, 6, 66] },
  patrol:    { L: 0.65, wd: 0.1,   hh: 3.5, hull: [205, 10, 50], deck: [205, 8, 68] },
  amphib:    { L: 1.6,  wd: 0.24,  hh: 7,   hull: [210, 8, 48],  deck: [215, 6, 44] },
  sub:       { L: 1.1,  wd: 0.1,   hh: 2.5, hull: [220, 10, 18], deck: [220, 8, 25] },
  container: { L: 1.9,  wd: 0.24,  hh: 7,   hull: [355, 55, 34], deck: [0, 0, 40] },
  tanker:    { L: 1.7,  wd: 0.22,  hh: 6,   hull: [215, 40, 24], deck: [12, 45, 42] },
  cargo:     { L: 1.3,  wd: 0.18,  hh: 6,   hull: [150, 30, 28], deck: [30, 20, 46] },
  ferry:     { L: 1.05, wd: 0.17,  hh: 6,   hull: [0, 0, 90],    deck: [200, 10, 80] },
  fishing:   { L: 0.55, wd: 0.11,  hh: 4,   hull: [200, 60, 38], deck: [35, 30, 60] },
};

// 배·차량을 쌓아 만드는 도구. o: { x, y, z, hx, hy }, K: 크기, lf: 밝기(0~1)
export function kit(g, o, K, lf, proj = iso) {
  const { x, y, z: oz = 0, hx, hy } = o;
  const col = ([h, s, l], dl = 0) => `hsl(${h},${s}%,${Math.max(0, Math.min(100, (l + dl) * lf))}%)`;
  const at = (f, r, z = 0) => proj(x + (hx * f - hy * r) * K, y + (hy * f + hx * r) * K, z * K + oz); // f=앞뒤, r=오른쪽
  const poly = (pts, fill) => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0], pts[k][1]); g.closePath(); g.fillStyle = fill; g.fill(); };
  // 바닥 다각형(차례대로)을 z0~z1 로 세운 기둥: 뒤쪽 옆면부터 칠하고 윗면을 덮는다. top 다각형을 따로 주면 벽이 기운다
  const solid = (base, cap, z0, z1, side, top) => {
    const lo = base.map(([f, r]) => at(f, r, z0)), hi = cap.map(([f, r]) => at(f, r, z1));
    const faces = base.map((_, k) => { const j = (k + 1) % base.length; return [k, j, lo[k][1] + lo[j][1]]; }).sort((a, b) => a[2] - b[2]);
    for (const [k, j] of faces) poly([lo[k], lo[j], hi[j], hi[k]], col(side, lo[j][0] > lo[k][0] ? -12 : 2));
    poly(hi, col(top));
  };
  const lift = (c) => [c[0], c[1], c[2] + 10];
  const prism = (base, z0, z1, side, top) => solid(base, base, z0, z1, side, top || lift(side));
  const quad = (f0, f1, r) => [[f0, -r], [f1, -r], [f1, r], [f0, r]];
  const rect = (f0, f1, r, z0, z1, c, top) => prism(quad(f0, f1, r), z0, z1, c, top);
  // 위로 갈수록 좁아지는 구조물 (k: 윗면 비율)
  const taper = (base, k, z0, z1, c, top) => {
    let cf = 0, cr = 0; for (const q of base) { cf += q[0] / base.length; cr += q[1] / base.length; }
    solid(base, base.map(([f, r]) => [cf + (f - cf) * k, cr + (r - cr) * k]), z0, z1, c, top || lift(c));
  };
  const line = (a, b, w, style) => { const m = at(a[0], a[1], a[2]), n = at(b[0], b[1], b[2]); g.strokeStyle = style; g.lineWidth = w; g.beginPath(); g.moveTo(m[0], m[1]); g.lineTo(n[0], n[1]); g.stroke(); };
  const disc = (f, r, z, rad, style, k = 0.55) => { const q = at(f, r, z); g.fillStyle = style; g.beginPath(); g.ellipse(q[0], q[1], rad, rad * k, 0, 0, TAU); g.fill(); };
  // 원통: 그늘 → 본색 → 반사 세 겹
  const tube = (a, b, w, c) => { line(a, b, w, col(c, -16)); const u = w * 0.14; line([a[0], a[1], a[2] + u], [b[0], b[1], b[2] + u], w * 0.72, col(c)); line([a[0], a[1], a[2] + u * 2], [b[0], b[1], b[2] + u * 2], w * 0.24, col(c, 22)); };
  return { at, poly, solid, prism, rect, quad, taper, line, disc, tube, col, lf, near: hx - hy >= 0 ? 1 : -1 };
}

// ───────── 비행기 ─────────
// p: { x, y, z, hx, hy, s, type, pitch, gear, thrust, radome }
export function drawPlaneHD(g, p, lf, t, fine, proj = iso) {
  const { x, y, z, hx, hy, s } = p;
  const c = (h, sa, l) => `hsl(${h},${sa}%,${Math.min(100, l * lf)}%)`;
  // f=앞뒤, r=오른쪽 (타일), u=위 (px)
  const at = (f, r, u = 0) => {
    const wx = x + (hx * f - hy * r) * s, wy = y + (hy * f + hx * r) * s;
    return proj(wx, wy, z + (u + f * p.pitch) * s);
  };
  const poly = (pts, fill) => {
    g.beginPath();
    for (let k = 0; k < pts.length; k++) { const q = at(pts[k][0], pts[k][1], pts[k][2] || 0); if (k) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }
    g.closePath(); g.fillStyle = fill; g.fill();
  };
  const line = (a, b, w, col) => {
    const m = at(a[0], a[1], a[2] || 0), n = at(b[0], b[1], b[2] || 0);
    g.strokeStyle = col; g.lineWidth = w * s; g.beginPath(); g.moveTo(m[0], m[1]); g.lineTo(n[0], n[1]); g.stroke();
  };
  const dot = (f, r, u, rad, col) => { const q = at(f, r, u); g.fillStyle = col; g.beginPath(); g.arc(q[0], q[1], rad * s, 0, TAU); g.fill(); };
  const near = hx - hy >= 0 ? 1 : -1; // 화면 앞쪽 날개의 방향
  g.lineCap = 'round'; g.lineJoin = 'round';

  if (p.gear && fine) { // 착륙 바퀴
    for (const [f, r] of [[0.28, 0], [-0.04, -0.07], [-0.04, 0.07]]) {
      line([f, r, 0], [f, r, -3.4], 0.8, c(215, 8, 34));
      dot(f, r, -3.6, 1.1, '#15171b');
    }
  }
  const T = { c, at, poly, line, dot, near, t, fine };
  if (p.model === 'b2') return bomber(g, p, T);
  if (p.type === 'jet' || p.type === 'vtol') return fighter(g, p, T);

  const heavy = p.type === 'heavy';
  const body = heavy ? [212, 10, 62] : [210, 25, 95], tail = heavy ? [212, 12, 42] : p.livery;
  const wing = (side) => {
    const w = [[0.14, 0.04 * side], [-0.1, 0.42 * side], [-0.18, 0.42 * side], [-0.08, 0.04 * side]];
    poly(w.map(([f, r]) => [f, r, -1.6]), c(body[0], body[1], body[2] - 34));       // 두께
    poly(w.map(([f, r]) => [f, r, -0.4]), c(body[0], 9, side === near ? 80 : 70));
    line([0.14, 0.04 * side, -0.3], [-0.1, 0.42 * side, -0.3], 0.9, c(0, 0, 97));   // 앞전 반사
    if (fine) line([-0.075, 0.1 * side, -0.3], [-0.16, 0.38 * side, -0.3], 0.5, c(215, 10, 50)); // 플랩 선
    line([-0.12, 0.42 * side, 0], [-0.19, 0.44 * side, 4.2], 1.4, c(tail[0], tail[1], tail[2]));  // 윙렛
    for (const r of heavy ? [0.15, 0.28] : [0.17]) { // 엔진
      const f0 = 0.07 - r * 0.5;
      line([f0 - 0.08, r * side, -3], [f0 + 0.08, r * side, -3], 3.6, c(215, 10, 44));
      line([f0 - 0.07, r * side, -2.4], [f0 + 0.07, r * side, -2.4], 1.6, c(210, 14, 82));
      dot(f0 + 0.095, r * side, -3, 1.3, '#10141c');
    }
    line([-0.34, 0.02 * side, 0.6], [-0.47, 0.17 * side, 0.6], 2.2, c(body[0], 9, side === near ? 82 : 72)); // 수평 꼬리날개
  };
  wing(-near);
  // 동체: 배 그늘 → 본체 → 윗면 반사의 세 겹 원통
  line([-0.42, 0, -0.9], [0.34, 0, -0.9], 5.6, c(body[0], 14, body[2] - 36));
  line([-0.4, 0, 0], [0.36, 0, 0], 5, c(body[0], body[1], body[2] - 6));
  line([-0.34, 0, 1.3], [0.34, 0, 1.3], 2, c(body[0], 30, 100));
  line([0.34, 0, -0.1], [0.45, 0, -0.5], 3.6, c(body[0], body[1], body[2] - 8));   // 기수
  line([-0.42, 0, 0.3], [-0.52, 0, 1.6], 2.4, c(body[0], 14, body[2] - 22));       // 꼬리 원뿔
  line([0.36, 0.034 * near, 1.2], [0.42, 0.012 * near, 0.7], 1.5, '#1c2b44');      // 조종석 창
  if (fine) {
    line([-0.4, 0.045 * near, -1], [0.38, 0.045 * near, -1], 0.8, c(tail[0], tail[1], tail[2])); // 도장 띠
    g.setLineDash([0.9 * s, 1.7 * s]);
    line([-0.26, 0.046 * near, 0.5], [0.3, 0.046 * near, 0.5], 1.1, '#24405f');    // 객실 창
    g.setLineDash([]);
  }
  wing(near);
  // 수직 꼬리날개
  poly([[-0.28, 0, 1.8], [-0.46, 0, 13], [-0.54, 0, 13], [-0.48, 0, 1.8]], c(tail[0], tail[1], tail[2]));
  line([-0.28, 0, 1.8], [-0.46, 0, 13], 0.9, c(tail[0], tail[1], Math.min(92, tail[2] + 30)));
  if (fine && !heavy) dot(-0.43, 0, 8, 1.5, c(0, 0, 96));
  if (p.radome) { // 조기경보기 원반
    line([-0.1, 0, 2], [-0.1, 0, 7], 1.2, c(212, 10, 40));
    const q = at(-0.1, 0, 7.5);
    g.fillStyle = c(212, 10, 36); g.beginPath(); g.ellipse(q[0], q[1] + 0.8 * s, 9 * s, 3.6 * s, 0, 0, TAU); g.fill();
    g.fillStyle = c(212, 8, 74); g.beginPath(); g.ellipse(q[0], q[1], 9 * s, 3.3 * s, 0, 0, TAU); g.fill();
    g.strokeStyle = c(215, 30, 30); g.lineWidth = s; const a = t * 2;
    g.beginPath(); g.moveTo(q[0] - Math.cos(a) * 8 * s, q[1] - Math.sin(a) * 2.8 * s); g.lineTo(q[0] + Math.cos(a) * 8 * s, q[1] + Math.sin(a) * 2.8 * s); g.stroke();
  }
}

// ── 군용기 6종 ──
// 좌표는 [앞뒤, 옆] (기체 길이 ≈ 1). wing·stab: 한쪽 날개, fin: 수직 꼬리날개, eng: 엔진 위치, can: 조종석 [앞, 뒤]
export const JETS = {
  f22: { tone: [214, 9, 50], nose: 0.5, bw: 0.088, tail: -0.35, gold: true, can: [0.32, 0.1], eng: [0.036], square: true,
    wing: [[0.12, 0.07], [-0.11, 0.31], [-0.19, 0.31], [-0.25, 0.08]], stab: [[-0.24, 0.085], [-0.34, 0.2], [-0.41, 0.2], [-0.44, 0.1]],
    fin: { f: [-0.1, -0.31, -0.35, -0.24], r: [0.08, 0.15], h: 8.5 } },
  f35: { tone: [215, 8, 41], nose: 0.43, bw: 0.085, tail: -0.31, gold: true, can: [0.28, 0.1], eng: [0], hump: true,
    wing: [[0.09, 0.075], [-0.09, 0.26], [-0.165, 0.26], [-0.2, 0.08]], stab: [[-0.21, 0.08], [-0.31, 0.19], [-0.37, 0.19], [-0.38, 0.09]],
    fin: { f: [-0.09, -0.27, -0.32, -0.23], r: [0.075, 0.13], h: 8 } },
  f14: { tone: [208, 7, 72], nose: 0.55, bw: 0.1, tail: -0.36, can: [0.38, 0.1], eng: [0.066], accent: [222, 14, 17], bar: [2, 72, 48],
    glove: [[0.2, 0.04], [0.02, 0.15], [-0.16, 0.16], [-0.26, 0.08]], stab: [[-0.28, 0.11], [-0.39, 0.24], [-0.45, 0.24], [-0.45, 0.11]],
    fin: { f: [-0.18, -0.34, -0.42, -0.38], r: [0.068, 0.08], h: 9.5 }, stores: [[0.05, 'aam'], [0.11, 'aam']] },
  f18: { tone: [206, 10, 71], nose: 0.49, bw: 0.07, tail: -0.38, can: [0.33, 0.11], eng: [0.034], accent: [46, 88, 54], bar: [215, 65, 34], tip: true,
    lex: [[0.28, 0.02], [0.13, 0.075], [0.02, 0.085], [0.02, 0.03]],
    wing: [[0.06, 0.07], [-0.03, 0.26], [-0.13, 0.26], [-0.16, 0.07]], stab: [[-0.28, 0.07], [-0.38, 0.19], [-0.44, 0.19], [-0.42, 0.07]],
    fin: { f: [-0.13, -0.26, -0.33, -0.28], r: [0.065, 0.125], h: 9 }, stores: [[0.16, 'aam']] },
  a18: { tone: [214, 10, 55], nose: 0.53, bw: 0.08, tail: -0.4, can: [0.36, 0.08], eng: [0.038], accent: [216, 55, 24], bar: [46, 88, 58], tip: true, box: true,
    lex: [[0.3, 0.02], [0.18, 0.1], [0.03, 0.11], [0.02, 0.03]],
    wing: [[0.07, 0.08], [-0.02, 0.2], [0, 0.205], [-0.05, 0.32], [-0.16, 0.32], [-0.2, 0.08]], stab: [[-0.29, 0.08], [-0.4, 0.22], [-0.47, 0.22], [-0.45, 0.08]],
    fin: { f: [-0.13, -0.27, -0.35, -0.3], r: [0.07, 0.14], h: 9.5 }, stores: [[0.13, 'tank'], [0.2, 'bomb'], [0.26, 'bomb']] },
  // 해리어: 높은 위치의 작은 후퇴익, 큰 반원형 흡입구, 외꼬리날개, 방향이 바뀌는 분사구 넷 (vtol)
  harrier: { tone: [204, 11, 57], nose: 0.45, bw: 0.082, tail: -0.36, can: [0.34, 0.15], eng: [0], accent: [204, 12, 48], bar: [354, 68, 46], box: true, hump: true, vtol: true,
    lex: [[0.17, 0.05], [0.1, 0.1], [0.0, 0.1], [0.0, 0.04]],
    wing: [[0.09, 0.07], [-0.09, 0.25], [-0.15, 0.25], [-0.17, 0.07]], stab: [[-0.31, 0.04], [-0.41, 0.15], [-0.45, 0.15], [-0.43, 0.04]],
    fin: { f: [-0.2, -0.38, -0.45, -0.38], r: [0, 0], h: 9.5, single: true }, stores: [[0.12, 'tank'], [0.17, 'bomb'], [0.215, 'aam']] },
  b2: { tone: [222, 10, 27], span: 0.56,
    half: [[0.24, 0], [-0.17, 0.56], [-0.24, 0.52], [-0.1, 0.35], [-0.25, 0.17], [-0.16, 0.085], [-0.26, 0]] },
};
export const JET_KINDS = Object.keys(JETS);

// F-14 가변익: 낮게 날면 펴고, 높이 오르면 접는다
function wingOf(M, z) {
  if (M.wing) return M.wing;
  const k = Math.max(0, Math.min(1, (z - 25) / 70)), m = (a, b) => a + (b - a) * k;
  return [[0.06, 0.13], [m(-0.03, -0.2), m(0.42, 0.27)], [m(-0.09, -0.28), m(0.42, 0.25)], [-0.15, 0.13]];
}

// 위에서 본 윤곽 (그림자·먼 거리용). 도는 방향을 맞춰 한 번에 칠해야 겹친 곳이 두 번 어두워지지 않는다
export function jetOutline(g, p, x, y, z, fill) {
  const M = JETS[p.model], { hx, hy, s } = p, parts = [];
  if (M.half) parts.push(M.half.concat(M.half.slice(1, -1).reverse().map(([f, r]) => [f, -r])));
  else {
    parts.push([[M.nose, 0], [0.2, 0.045], [0.02, M.bw], [M.tail, M.bw * 0.8], [M.tail, -M.bw * 0.8], [0.02, -M.bw], [0.2, -0.045]]);
    for (const w of [wingOf(M, p.z), M.stab, M.glove, M.lex]) if (w) for (const r of [-1, 1]) parts.push(w.map(([f, v]) => [f, v * r]));
  }
  g.beginPath();
  for (const q of parts) {
    let area = 0; for (let k = 0; k < q.length; k++) { const n = q[(k + 1) % q.length]; area += q[k][0] * n[1] - n[0] * q[k][1]; }
    (area < 0 ? q.slice().reverse() : q).forEach(([f, r], k) => { const u = iso(x + (hx * f - hy * r) * s, y + (hy * f + hx * r) * s, z); if (k) g.lineTo(u[0], u[1]); else g.moveTo(u[0], u[1]); });
    g.closePath();
  }
  g.fillStyle = fill; g.fill();
}

function fighter(g, p, { c, poly, line, dot, near, t, fine }) {
  const M = JETS[p.model] || JETS.f18, [h, sa, l] = M.tone, B = M.bw, T = M.tail;
  const tone = (d) => c(h, sa, l + d), wing = wingOf(M, p.z);
  const both = (pts, u) => pts.map(([f, r]) => [f, r, u]).concat(pts.slice().reverse().filter((q) => q[1]).map(([f, r]) => [f, -r, u]));
  if (M.vtol) { // 분사구 넷: 순항 때는 뒤로, 제자리비행 때는 아래로 향한다
    const h0 = p.hover || 0;
    for (const f of [0.05, -0.12]) for (const r of [-near, near]) {
      const tip = [f - 0.055 * (1 - h0), B * 1.28 * r, -1 - 3 * h0];
      line([f, B * 1.15 * r, -0.6], tip, 2.1, c(214, 8, 24)); line([f, B * 1.15 * r, -0.2], [tip[0], tip[1], tip[2] + 0.4], 0.7, c(214, 8, 46));
      if (h0 > 0.05) poly([[tip[0] - 0.02, tip[1], tip[2]], [tip[0] - 0.045, tip[1] * 1.15, tip[2] - 13 * h0], [tip[0] + 0.045, tip[1] * 1.15, tip[2] - 13 * h0], [tip[0] + 0.02, tip[1], tip[2]]], `rgba(225,238,250,${0.3 * h0})`);
    }
  }
  if (p.thrust && !M.vtol) { // 후연소 불꽃
    const len = 0.22 + 0.07 * Math.sin(t * 37 + p.x * 5), w = M.eng[0] ? 0.03 : 0.04;
    for (const r of M.eng[0] ? [-M.eng[0], M.eng[0]] : [0]) {
      poly([[T - 0.03, r - w, 0.4], [T - len, r, 0.4], [T - 0.03, r + w, 0.4]], 'rgba(255,140,50,0.8)');
      poly([[T - 0.03, r - w / 2, 0.6], [T - len * 0.6, r, 0.6], [T - 0.03, r + w / 2, 0.6]], 'rgba(190,225,255,0.95)');
    }
  }
  for (const r of [-near, near]) {
    const k = (f, v, u = 0) => [f, v * r, u], lit = r === near ? 6 : -7, sheet = (pts, u, fill) => poly(pts.map(([f, v]) => k(f, v, u)), fill);
    if (fine && M.stores) for (const [v, kind] of M.stores) { // 날개 밑 무장·연료 탱크
      const [f0, f1, w, sh] = kind === 'aam' ? [-0.2, 0.06, 1, [0, 0, 90]] : kind === 'tank' ? [-0.2, 0.12, 2.6, [h, sa, l + 12]] : [-0.15, 0.03, 1.9, [84, 20, 34]];
      line(k(f0, v, -2.6), k(f1, v, -2.6), w, c(...sh)); line(k(f0, v, -2.1), k(f1, v, -2.1), w * 0.35, c(sh[0], sh[1], sh[2] + 22));
      if (kind !== 'tank') dot(f1, v * r, -2.6, w * 0.45, kind === 'aam' ? c(5, 70, 50) : c(46, 85, 55));
    }
    // 수평 꼬리날개 → 주익 (아랫면 두께 → 윗면 → 앞전 반사)
    sheet(M.stab, -0.8, tone(-28)); sheet(M.stab, 0, tone(lit));
    sheet(wing, -1.2, tone(-30)); sheet(wing, 0, tone(lit));
    if (M.glove) { sheet(M.glove, 0.1, tone(lit - 3)); }
    if (M.lex) sheet(M.lex, 0.4, tone(lit + 3));
    line(k(...wing[0], 0.3), k(...wing[1], 0.3), 0.6, tone(28));
    const n = wing.length, a = wing[n - 1], b = wing[n - 2], q = wing[0], e = wing[1];
    if (fine) { // 플랩 경계와 패널 선
      const mix = (u, v, w) => k(u[0] + (v[0] - u[0]) * w, u[1] + (v[1] - u[1]) * w, 0.2);
      const i0 = mix(a, q, 0.2), i1 = mix(b, e, 0.24); line(i0, i1, 0.35, tone(-22));
      line(mix(a, b, 0.5), mix(q, e, 0.5), 0.3, tone(-16));
      dot((a[0] + q[0]) / 2 - 0.05, (a[1] * 0.45 + b[1] * 0.55) * r, 0.2, 0.9, c(215, 45, l > 60 ? 38 : 24)); // 둥근 표식
    }
    if (M.tip) { line(k(b[0] - 0.05, b[1] + 0.008, -0.2), k(e[0] + 0.07, b[1] + 0.008, -0.2), 1.1, c(0, 0, 92)); dot(e[0] + 0.07, (b[1] + 0.008) * r, -0.2, 0.55, c(5, 70, 50)); }
    // 흡입구: 동체 옆 어두운 입
    const f0 = M.box ? 0.17 : 0.13;
    poly([k(f0, B * 0.55, 0.9), k(f0 - 0.02, B * 1.12, -0.2), k(T, B, -0.6), k(T, B * 0.4, 0.8)], tone(r === near ? -10 : -20));
    poly([k(f0 + 0.005, B * 0.5, 1), k(f0 - 0.015, B * 1.1, -0.2), k(f0 - 0.045, B * 1.05, -0.4), k(f0 - 0.03, B * 0.5, 0.8)], '#11161d');
  }
  // 분사구
  if (!M.vtol) for (const r of M.eng[0] ? [-near * M.eng[0], near * M.eng[0]] : [0]) {
    line([T + 0.02, r, 0.4], [T - 0.035, r, 0.4], M.eng[0] ? 3 : 4, c(220, 9, 25));
    if (M.square) poly([[T - 0.02, r - 0.026, 1.4], [T - 0.07, r - 0.02, 0.6], [T - 0.07, r + 0.02, 0.6], [T - 0.02, r + 0.026, 1.4]], tone(-14)); else dot(T - 0.035, r, 0.4, M.eng[0] ? 1 : 1.4, '#0f1217');
  }
  // 동체: 배 그늘 → 윗면 → 빛 받는 쪽 → 등줄기
  const top = [[M.nose, 0], [M.nose - 0.12, 0.024], [0.22, 0.042], [0.06, B * 0.85], [T, B * 0.72]];
  poly(both(top, -0.7), tone(-26)); poly(both(top, 1), tone(1));
  poly(top.map(([f, r]) => [f, r * near, 1]).concat([[T, B * 0.2 * near, 1.2], [0.2, 0.01 * near, 1.5]]), tone(10));
  if (M.hump) line([0.06, 0, 1.6], [T + 0.06, 0, 1.6], 3, tone(5));
  line([0.08, 0, 1.9], [T + 0.05, 0, 1.6], 0.8, tone(18));
  if (fine) { line([M.nose, 0, 0.6], [M.nose + 0.05, 0, 0.5], 0.4, tone(20)); poly(both([[M.nose, 0], [M.nose - 0.09, 0.02]], 1.05), tone(-10)); for (const f of [0.02, -0.12, -0.24]) line([f, -B * 0.7, 1.2], [f, B * 0.7, 1.2], 0.3, tone(-14)); }
  // 조종석 덮개
  const [c0, c1] = M.can, cm = c0 - (c0 - c1) * 0.45;
  poly([[c0, 0, 1.4], [cm, 0.03, 2], [c1, 0.018, 2], [c1 - 0.02, 0, 1.8], [c1, -0.018, 2], [cm, -0.03, 2]], M.gold ? c(38, 48, 30) : '#1a2c46');
  line([c0 - 0.04, 0, 2.4], [c1 + 0.03, 0, 3], 1.5, M.gold ? c(42, 62, 46) : c(212, 42, 34));
  line([c0 - 0.06, -0.008, 3], [cm, -0.012, 3.4], 0.8, M.gold ? 'rgba(255,236,180,0.95)' : 'rgba(200,230,255,0.95)');
  if (fine) line([cm, -0.026, 2.4], [cm, 0.026, 2.4], 0.45, tone(-18));
  // 쌍수직 꼬리날개
  const F = M.fin, fc = M.accent || [h, sa, l - 4];
  for (const r of F.single ? [near] : [-near, near]) {
    const q = [[F.f[0], F.r[0] * r, 1], [F.f[1], F.r[1] * r, F.h], [F.f[2], F.r[1] * r, F.h], [F.f[3] - 0.06, F.r[0] * r, 1]], up = (u) => { const m = (a, b) => a.map((v, i) => v + (b[i] - v) * u); return [m(q[0], q[1]), m(q[3], q[2])]; };
    poly(q, c(fc[0], fc[1], fc[2] - (r === near ? 0 : 9)));
    if (M.bar) { const [a0, b0] = up(0.62), [a1, b1] = up(0.82); poly([a0, a1, b1, b0], c(...M.bar)); }
    line(q[0], q[1], 0.6, c(fc[0], 10, Math.min(92, fc[2] + 32)));
  }
}

// B-2: 꼬리 없는 전익기
function bomber(g, p, { c, poly, line, near, fine }) {
  const M = JETS.b2, [h, sa, l] = M.tone, tone = (d) => c(h, sa, l + d), side = (r, u, k = 1) => M.half.map(([f, v]) => [f * k, v * k * r, u]);
  for (const r of [-near, near]) poly(side(r, -2), tone(-15));
  for (const r of [-near, near]) {
    poly(side(r, 0), tone(r === near ? 7 : 1));
    line([0.24, 0, 0.2], [-0.17, 0.56 * r, 0.2], 0.9, tone(32));                                     // 앞전 반사
    if (fine) { for (const [a, b] of [[[0.12, 0.13], [-0.18, 0.13]], [[0.02, 0.27], [-0.15, 0.27]], [[-0.07, 0.4], [-0.14, 0.4]]]) line([a[0], a[1] * r, 0.2], [b[0], b[1] * r, 0.2], 0.3, tone(16)); line([-0.2, 0.5 * r, 0.2], [-0.08, 0.35 * r, 0.2], 0.4, tone(16)); }
  }
  for (const r of [-near, near]) { // 엔진 덮개와 톱니 흡입구
    poly([[0.09, 0.09 * r, 1], [0.07, 0.16 * r, 1], [-0.1, 0.17 * r, 1.6], [-0.14, 0.1 * r, 1.6]], tone(r === near ? 15 : 7));
    poly([[0.1, 0.09 * r, 1.2], [0.075, 0.115 * r, 1.2], [0.085, 0.13 * r, 1.2], [0.06, 0.165 * r, 1.2], [0.04, 0.16 * r, 1.4], [0.06, 0.09 * r, 1.4]], '#07090c');
    poly([[-0.12, 0.1 * r, 1.4], [-0.115, 0.16 * r, 1.4], [-0.17, 0.145 * r, 0.8], [-0.165, 0.11 * r, 0.8]], '#0c0e12');
  }
  poly([[0.21, 0, 1], [0.12, 0.05, 3], [-0.06, 0.06, 3.6], [-0.2, 0, 1.4], [-0.06, -0.06, 3.6], [0.12, -0.05, 3]], tone(6)); // 가운데 동체
  poly([[0.21, 0, 1], [0.12, 0.05 * near, 3], [-0.06, 0.06 * near, 3.6], [-0.2, 0, 1.4], [0.1, 0, 4]], tone(15));
  poly([[0.165, 0, 2.6], [0.135, 0.036, 3], [0.105, 0.04, 3.7], [0.125, 0, 3.9], [0.105, -0.04, 3.7], [0.135, -0.036, 3]], '#0a1220'); // 조종석 창
  line([0.15, 0.008 * near, 3.1], [0.122, 0.03 * near, 3.5], 0.6, 'rgba(190,220,255,0.85)');
}

// ───────── 헬리콥터 ─────────
// o: { x, y, z, hx, hy, s }, spin: 날개 각도
export function drawHeli(g, o, lf, spin, proj = iso, c = [84, 20, 32], armed = false) {
  const k = kit(g, o, o.s, lf, proj), { at, line, disc, taper, poly, col, near } = k;
  line([-0.1, 0, 5], [-0.42, 0, 6.4], 1.9 * o.s, col(c, -4)); line([-0.1, 0, 5.8], [-0.42, 0, 6.8], 0.6 * o.s, col(c, 16));
  poly([at(-0.38, 0, 6), at(-0.46, 0, 11), at(-0.5, 0, 11), at(-0.45, 0, 6)], col(c, -2));
  for (const r of [-0.07, 0.07]) { line([-0.12, r, 0.6], [0.16, r, 0.6], 0.7 * o.s, col([210, 5, 22])); for (const f of [-0.06, 0.1]) line([f, r, 0.6], [f, r * 0.5, 2.6], 0.5 * o.s, col([210, 5, 22])); }
  if (armed) for (const r of [-near, near]) { line([0, 0.02 * r, 3.8], [0, 0.13 * r, 3.8], 1.2 * o.s, col(c, -8)); line([-0.05, 0.12 * r, 2.8], [0.08, 0.12 * r, 2.8], 2 * o.s, col([80, 8, 48])); }
  taper([[-0.16, -0.045], [0.12, -0.055], [0.24, -0.02], [0.24, 0.02], [0.12, 0.055], [-0.16, 0.045]], 0.8, 2, 7, c, [c[0], c[1], c[2] + 9]);
  poly([at(0.235, 0.018 * near, 3.4), at(0.115, 0.054 * near, 3.4), at(0.1, 0.045 * near, 6.6), at(0.19, 0.012 * near, 6.6)], '#22394e');
  taper([[-0.12, -0.03], [0.06, -0.03], [0.06, 0.03], [-0.12, 0.03]], 0.7, 7, 9, c); line([-0.02, 0, 9], [-0.02, 0, 11], 1.1 * o.s, col([210, 5, 30]));
  g.strokeStyle = lf > 0.5 ? 'rgba(28,32,36,0.9)' : 'rgba(120,130,140,0.8)'; g.lineWidth = 0.9 * o.s; g.beginPath();
  for (let n = 0; n < 4; n++) { const a = spin + n * TAU / 4, q = at(-0.02 + Math.cos(a) * 0.32, Math.sin(a) * 0.32, 11), m = at(-0.02, 0, 11); g.moveTo(m[0], m[1]); g.lineTo(q[0], q[1]); }
  g.stroke(); disc(-0.02, 0, 11.3, 1.2 * o.s, col([210, 5, 40]));
}

// ───────── 배 ─────────
// sh: { kind, x, y, hx, hy, moving }, k: kit(), K: 배 크기, bob: 물결에 따른 높이
export function drawShipHD(g, sh, S, k, rich, t, K, bob = 0, proj = iso) {
  const { at, poly, prism, rect, quad, taper, line, disc, tube, col, lf, near } = k;
  const L = S.L, wd = S.wd, h = S.hh, kind = sh.kind;
  const gray = [210, 8, 68], white = [40, 10, 94], dark = [215, 14, 24];
  // 선체 옆면의 창 줄
  const windows = (f0, f1, r, z, gap = 1.8) => {
    g.setLineDash([1.1, gap]);
    line([f0, r * near, z], [f1, r * near, z], 1.2, lf > 0.55 ? 'rgba(30,55,85,0.95)' : 'rgba(255,224,150,0.95)');
    g.setLineDash([]);
  };
  const mast = (f, z0, z1) => {
    line([f, 0, z0], [f, 0, z1], 1.1, col(dark, 14));
    line([f, -wd * 0.45, z1 - 3], [f, wd * 0.45, z1 - 3], 0.8, col(dark, 14));
  };
  const radar = (f, z, size) => { // 도는 레이더
    const a = t * 3 + sh.x, q = at(f, 0, z);
    g.strokeStyle = col([0, 0, 96]); g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(q[0] - Math.cos(a) * size, q[1] - Math.sin(a) * size * 0.5); g.lineTo(q[0] + Math.cos(a) * size, q[1] + Math.sin(a) * size * 0.5); g.stroke();
  };
  const turret = (f, z) => {
    rect(f - 0.05, f + 0.05, wd * 0.34, z, z + 2.6, gray);
    line([f + 0.03, 0, z + 2], [f + 0.2, 0, z + 2.6], 1.3, col(dark, 8));
  };
  const funnel = (f, z, height, band) => {
    rect(f - 0.055, f + 0.055, wd * 0.28, z, z + height, gray);
    rect(f - 0.062, f + 0.062, wd * 0.31, z + height, z + height + 2.4, band || dark);
  };

  // 사각 위상배열 레이더 판
  const panel = (f, r, z, w) => poly([at(f - w, r * near, z - 2), at(f + w, r * near, z - 2), at(f + w * 0.8, r * near, z + 2), at(f - w * 0.8, r * near, z + 2)], col([212, 12, 34]));
  // 수직 발사관 뚜껑 격자
  const vls = (f, n, z) => { poly([at(f, -wd * 0.5, z), at(f + n * 0.045, -wd * 0.5, z), at(f + n * 0.045, wd * 0.5, z), at(f, wd * 0.5, z)], col([212, 7, 46])); for (let i = 0; i < n; i++) for (const r of rich ? [-0.33, 0, 0.33] : [-0.25, 0.25]) disc(f + 0.022 + i * 0.045, wd * r, z + 0.3, 1.1, col([212, 9, 26])); };
  const helipad = (f, size) => { const q = at(f, 0, h); g.strokeStyle = col([0, 0, 92]); g.lineWidth = 0.8; g.beginPath(); g.ellipse(q[0], q[1], size, size * 0.52, 0, 0, TAU); g.stroke(); };
  const aft = (f0, f1) => poly([at(f0, -wd * 0.78, h), at(f1, -wd * 0.78, h), at(f1, wd * 0.78, h), at(f0, wd * 0.78, h)], col([215, 8, 40]));
  const ciws = (f, z) => { rect(f - 0.03, f + 0.03, 0.03, z, z + 2, gray); disc(f, 0, z + 3.6, 1.5, col([0, 0, 95]), 1); line([f, 0, z + 2.2], [f + 0.09, 0, z + 2.6], 0.8, col(dark)); };
  const ensign = () => { line([-L * 0.48, 0, h], [-L * 0.48, 0, h + 8], 0.7, col(dark, 14)); poly([at(-L * 0.48, 0, h + 8), at(-L * 0.55, 0, h + 7), at(-L * 0.48, 0, h + 5.5)], col([215, 65, 52])); };
  const boxy = (f0, f1, r, k, z0, z1, c) => taper(quad(f0, f1, r), k, z0, z1, c || gray);
  // 갑판의 함재기·헬기는 활주로에서 쓰는 그림 그대로
  const parked = (f, r, model, a = 0.5) => { const c = Math.cos(a), s = Math.sin(a), q = { x: sh.x + (sh.hx * f - sh.hy * r) * K, y: sh.y + (sh.hy * f + sh.hx * r) * K, z: (h + 1.6) * K + bob, hx: sh.hx * c - sh.hy * s, hy: sh.hy * c + sh.hx * s, s: 0.36 * K, type: 'jet', model, pitch: 0 }; drawPlaneHD(g, q, lf, t, false, proj); g.lineCap = 'butt'; };
  const helo = (f, r, a = 0) => drawHeli(g, { x: sh.x + (sh.hx * f - sh.hy * r) * K, y: sh.y + (sh.hy * f + sh.hx * r) * K, z: h * K + bob, hx: sh.hx, hy: sh.hy, s: 0.5 * K }, lf, t * a + f * 5, proj, [210, 9, 62]);

  if (kind === 'sub') { // 잠수함: 둥근 등, 함교, X자 꼬리
    const ring = (w) => { const q = []; for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, c = Math.cos(a); q.push([c * L * 0.5 * (c > 0 ? 1 : 1.04), Math.sin(a) * wd * w * (c > 0 ? 1 : 1 - c * c * 0.45)]); } return q; };
    prism(ring(1.15), 0, h * 0.5, [220, 12, 13], [220, 10, 18]); prism(ring(0.86), h * 0.5, h, [220, 10, 18], [220, 9, 24]);
    line([-L * 0.4, 0, h + 0.4], [L * 0.4, 0, h + 0.4], 1.5, col([215, 10, 38]));
    if (rich) for (let i = 0; i < 6; i++) for (const r of [-0.3, 0.3]) disc(-L * 0.3 + i * 0.045, wd * r, h + 0.2, 0.9, col([220, 8, 36])); // 미사일 덮개
    line([-L * 0.44, 0, h * 0.6], [-L * 0.5, 0, h + 6], 2.2, col([220, 10, 20])); for (const r of [-1, 1]) line([-L * 0.44, 0, h * 0.6], [-L * 0.49, wd * r * 1.3, h + 1], 1.8, col([220, 10, 22]));
    taper([[-L * 0.02, -wd * 0.42], [L * 0.15, -wd * 0.36], [L * 0.2, 0], [L * 0.15, wd * 0.36], [-L * 0.02, wd * 0.42], [-L * 0.06, 0]], 0.88, h, h + 7.5, [220, 10, 21], [220, 9, 30]);
    poly([at(L * 0.07, -wd * 1.4, h + 4.6), at(L * 0.12, -wd * 1.3, h + 4.6), at(L * 0.12, wd * 1.3, h + 4.6), at(L * 0.07, wd * 1.4, h + 4.6)], col([220, 10, 26]));
    line([L * 0.07, 0, h + 7], [L * 0.07, 0, h + 14], 1, col([215, 8, 44])); line([L * 0.03, 0, h + 7], [L * 0.03, 0, h + 11], 0.8, col([215, 8, 36]));
    if (sh.moving) { g.strokeStyle = `rgba(235,248,255,${0.25 + lf * 0.35})`; g.lineWidth = 1; { const a = at(L * 0.52, 0), b = at(L * 0.4, near * wd * 1.5), e = at(L * 0.1, near * wd * 1.7); g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(b[0], b[1], e[0], e[1]); g.stroke(); } }
    return;
  }
  // 선체: 흘수선(붉은 띠), 현측 반사선, 갑판 난간
  const bow = [[L * 0.22, -wd], [L * 0.38, -wd * 0.66], [L / 2, 0], [L * 0.38, wd * 0.66], [L * 0.22, wd]];
  const hull = [[-L / 2, -wd * 0.82], [-L * 0.42, -wd], ...bow, [-L * 0.42, wd], [-L / 2, wd * 0.82]];
  prism(hull, 0, h * 0.3, [4, 58, 36], [4, 40, 30]);
  prism(hull, h * 0.3, h, S.hull, S.deck);
  const side = near > 0 ? hull.slice(1, 7) : hull.slice(4).concat([hull[0]]);
  const trace = (z, w, style) => {
    g.strokeStyle = style; g.lineWidth = w; g.beginPath();
    side.forEach(([f, r], i) => { const q = at(f, r, z); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); });
    g.stroke();
  };
  trace(h * 0.34, 0.9, `rgba(245,248,250,${0.75 * lf})`);
  trace(h, 0.8, col(S.deck, 24));
  if (rich) {
    trace(h + 2.2, 0.5, col([210, 8, 86]));
    for (let f = -L * 0.4; f <= L * 0.36; f += 0.16) {
      const r = (f <= L * 0.22 ? wd : wd * (1 - (f - L * 0.22) / (L * 0.28))) * near;
      line([f, r, h], [f, r, h + 2.2], 0.5, col([210, 8, 86]));
    }
  }
  if (sh.moving) { // 뱃머리에 부서지는 물
    g.strokeStyle = `rgba(235,248,255,${0.22 + lf * 0.3})`; g.lineWidth = 0.9;
    for (const r of [near]) { // 반대쪽은 선체에 가린다
      const a = at(L / 2, 0, 0), b = at(L * 0.34, r * (wd + 0.03), 0), e = at(L * 0.2, r * (wd + 0.06), 0);
      g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(b[0], b[1], e[0], e[1]); g.stroke();
    }
  }

  switch (kind) {
    case 'carrier': { // 항공모함: 선체 밖으로 벌어진 경사 비행갑판, 함교, 함재기
      const D = h + 3, over = [[-L * 0.5, -wd * 0.8], [-L * 0.36, -wd * 1.22], [L * 0.1, -wd * 1.22], [L * 0.26, -wd * 0.8], [L * 0.49, -wd * 0.55], [L * 0.49, wd * 0.5], [L * 0.3, wd * 1.08], [-L * 0.4, wd * 1.08], [-L * 0.5, wd * 0.85]];
      taper(over, 1.03, h - 1.5, D, [212, 8, 42], [215, 6, 30]);
      const on = (pts, c) => poly(pts.map(([f, r]) => at(f, r, D)), c), ln = (a, b, w, c) => line([a[0], a[1], D], [b[0], b[1], D], w, c);
      on([[-L * 0.48, -wd * 0.28], [-L * 0.48, wd * 0.22], [L * 0.12, -wd * 0.78], [L * 0.09, -wd * 1.16]], col([215, 6, 23]));             // 경사 착함 구역
      ln([-L * 0.48, -wd * 0.28], [L * 0.09, -wd * 1.16], 0.8, col([0, 0, 90])); ln([-L * 0.48, wd * 0.22], [L * 0.12, -wd * 0.78], 0.8, col([0, 0, 90]));
      g.setLineDash([4, 3]); ln([-L * 0.47, -wd * 0.03], [L * 0.1, -wd * 0.96], 0.9, col([45, 90, 62])); g.setLineDash([]);
      if (rich) for (let i = 0; i < 4; i++) { const f = -L * (0.36 - i * 0.05), m = -wd * (0.28 + i * 0.075); ln([f, m - wd * 0.24], [f, m + wd * 0.34], 0.4, col([0, 0, 66])); }      // 착함 제동줄
      for (const r of [-0.22, 0.24]) ln([L * 0.16, wd * r], [L * 0.48, wd * r * 0.8], 0.9, col([0, 0, 76]));                              // 사출기
      for (const f of [-0.3, 0.13]) on([[L * f, wd * 0.62], [L * (f + 0.11), wd * 0.62], [L * (f + 0.11), wd * 1.06], [L * f, wd * 1.06]], col([215, 5, 42])); // 승강기
      const y0 = wd * 0.72;
      const isle = () => {
        prism([[-0.16, y0], [0.2, y0], [0.2, y0 + 0.09], [-0.16, y0 + 0.09]], D, D + 7, gray, [210, 8, 78]);
        taper([[-0.1, y0], [0.16, y0], [0.16, y0 + 0.085], [-0.1, y0 + 0.085]], 0.86, D + 7, D + 12, gray);
        const rr = near > 0 ? y0 + 0.09 : y0; g.setLineDash([1.1, 0.9]); line([-0.08, rr, D + 9.6], [0.14, rr, D + 9.6], 1.5, lf > 0.55 ? 'rgba(24,44,70,0.95)' : 'rgba(255,224,150,0.95)'); g.setLineDash([]);
        taper([[-0.05, y0 + 0.01], [0.05, y0 + 0.01], [0.05, y0 + 0.075], [-0.05, y0 + 0.075]], 0.6, D + 12, D + 18, gray);
        const q = at(0, y0 + 0.04, D + 24), a = t * 3; line([0, y0 + 0.04, D + 18], [0, y0 + 0.04, D + 26], 1.1, col(dark, 14));
        g.strokeStyle = col([0, 0, 96]); g.lineWidth = 1.6; g.beginPath(); g.moveTo(q[0] - Math.cos(a) * 5, q[1] - Math.sin(a) * 2.5); g.lineTo(q[0] + Math.cos(a) * 5, q[1] + Math.sin(a) * 2.5); g.stroke();
        disc(0.12, y0 + 0.04, D + 14, 2.1, col(white), 1);
      };
      if (near < 0) isle();
      const deck = [[-0.8, 0.42, 'f18', 2.6], [-0.6, 0.72, 'f35', 2.4], [-0.38, 0.62, 'a18', 2.6], [0.42, 0.5, 'f14', 0.25], [0.68, 0.34, 'f18', 0.1], [0.5, -0.3, 'f35', -0.08], [-0.1, 0.46, 'harrier', 0.3], [0.2, 0.34, 'harrier', 0.3]];
      deck.sort((a, b) => at(a[0], wd * a[1])[1] - at(b[0], wd * b[1])[1]); for (const [f, r, m, a] of deck) parked(f, wd * r, m, a);
      if (near > 0) isle();
      break;
    }
    case 'destroyer': // 이지스 구축함: 기울인 큰 상부 구조물, 레이더 판, 굴뚝 둘, 앞뒤 수직 발사관
      aft(-L * 0.47, -L * 0.31); helipad(-L * 0.39, 5);
      boxy(-L * 0.3, -L * 0.18, wd * 0.8, 0.9, h, h + 5.5); vls(-L * 0.28, 3, h + 5.6); ciws(-L * 0.19, h + 5.5);
      boxy(-L * 0.17, L * 0.02, wd * 0.74, 0.92, h, h + 4.5);
      funnel(-L * 0.13, h + 4.5, 5); for (const r of [-0.25, 0.25]) tube([-L * 0.08, wd * r - 0.03, h + 6], [-L * 0.02, wd * r + 0.03, h + 7.4], 1.8, gray); // 대함 미사일
      boxy(-L * 0.0, L * 0.2, wd * 0.95, 0.84, h, h + 8); funnel(L * 0.02, h + 8, 3.6);
      panel(L * 0.15, wd * 0.88, h + 4.6, 0.055); panel(L * 0.03, wd * 0.88, h + 4.6, 0.055);
      boxy(L * 0.05, L * 0.17, wd * 0.72, 0.84, h + 8, h + 12.5); windows(L * 0.06, L * 0.16, wd * 0.66, h + 10.6, 0.9);
      for (const r of [-0.4, 0.4]) line([L * 0.05, wd * r, h + 12], [L * 0.09, 0, h + 22], 0.9, col(dark, 18)); mast(L * 0.09, h + 12.5, h + 25); radar(L * 0.09, h + 20, 4.5);
      disc(L * 0.14, 0, h + 14, 1.7, col(white), 1);
      vls(L * 0.23, 3, h + 0.2); turret(L * 0.36, h); if (rich) ensign();
      break;
    case 'frigate': // 호위함: 큰 헬기 격납고, 가운데 굴뚝 하나, 둥근 레이더를 얹은 탑 마스트
      aft(-L * 0.48, -L * 0.24); helipad(-L * 0.36, 5.4); helo(-L * 0.37, 0, 0);
      rect(-L * 0.23, -L * 0.07, wd * 0.82, h, h + 7, [205, 9, 72]); ciws(-L * 0.18, h + 7);
      if (rich) for (const u of [2, 4]) line([-L * 0.22, wd * 0.83 * near, h + u], [-L * 0.08, wd * 0.83 * near, h + u], 0.35, col(gray, -18));
      boxy(-L * 0.07, L * 0.03, wd * 0.6, 0.9, h, h + 4.5); funnel(-L * 0.03, h + 4.5, 5.6, [214, 45, 30]);
      rect(L * 0.03, L * 0.2, wd * 0.84, h, h + 5.6, [205, 9, 72]); windows(L * 0.04, L * 0.19, wd * 0.85, h + 2.8, 2.4);
      boxy(L * 0.05, L * 0.18, wd * 0.76, 0.88, h + 5.6, h + 10, [205, 9, 74]); windows(L * 0.06, L * 0.17, wd * 0.71, h + 8.4, 0.9);
      boxy(L * 0.05, L * 0.11, wd * 0.36, 0.5, h + 10, h + 19, [205, 9, 66]); disc(L * 0.08, 0, h + 21, 3, col([0, 0, 94]), 1); disc(L * 0.08 - 0.01, -0.01, h + 22, 1.2, col([0, 0, 100]), 1);
      line([L * 0.08, -wd * 0.7, h + 15], [L * 0.08, wd * 0.7, h + 15], 0.8, col(dark, 14));
      for (const r of [-0.45, 0.45]) tube([L * 0.22, wd * r, h + 1.5], [L * 0.27, wd * r, h + 3], 2, [205, 8, 62]);
      turret(L * 0.33, h); if (rich) ensign();
      break;
    case 'corvette': { // 초계함: 각진 스텔스 선형, 창 없는 피라미드 마스트
      const st = [214, 12, 46], dz = [[-L * 0.47, -wd * 0.72], [L * 0.24, -wd * 0.72], [L * 0.4, 0], [L * 0.24, wd * 0.72], [-L * 0.47, wd * 0.72]];
      poly(dz.map(([f, r]) => at(f, r, h + 0.1)), col([214, 10, 40])); helipad(-L * 0.34, 4);
      taper([[-L * 0.2, -wd * 0.9], [L * 0.12, -wd * 0.9], [L * 0.26, 0], [L * 0.12, wd * 0.9], [-L * 0.2, wd * 0.9]], 0.74, h, h + 6, st, [214, 11, 58]);
      taper([[-L * 0.06, -wd * 0.5], [L * 0.09, -wd * 0.5], [L * 0.16, 0], [L * 0.09, wd * 0.5], [-L * 0.06, wd * 0.5]], 0.8, h + 6, h + 9, [214, 12, 50]);
      line([L * 0.0, wd * 0.47 * near, h + 7.8], [L * 0.09, wd * 0.45 * near, h + 7.8], 1.3, lf > 0.55 ? 'rgba(24,44,70,0.95)' : 'rgba(255,224,150,0.95)');
      taper([[-L * 0.04, -wd * 0.3], [L * 0.05, -wd * 0.3], [L * 0.05, wd * 0.3], [-L * 0.04, wd * 0.3]], 0.35, h + 9, h + 18, [214, 12, 42]);
      line([0, 0, h + 18], [0, 0, h + 23], 0.8, col(dark, 14));
      if (rich) { line([-L * 0.19, wd * 0.86 * near, h + 1.4], [L * 0.11, wd * 0.86 * near, h + 1.4], 0.4, col(st, 22)); ensign(); }
      taper(quad(L * 0.27, L * 0.34, wd * 0.24), 0.5, h, h + 2.8, st); line([L * 0.32, 0, h + 2], [L * 0.44, 0, h + 2.6], 1, col(dark, 8));
      break;
    }
    case 'patrol': // 고속정: 흰 선실, 주황 띠, 뒤쪽 미사일 상자
      rect(-L * 0.18, L * 0.14, wd * 0.68, h, h + 4.5, white);
      windows(-L * 0.14, L * 0.13, wd * 0.69, h + 3, 1.2);
      boxy(-L * 0.08, L * 0.06, wd * 0.5, 0.86, h + 4.5, h + 7, white);
      line([-L * 0.17, wd * 0.69 * near, h + 0.9], [L * 0.13, wd * 0.69 * near, h + 0.9], 1, col([20, 85, 52]));
      mast(-L * 0.04, h + 7, h + 14); radar(-L * 0.04, h + 14, 3);
      turret(L * 0.26, h);
      for (const r of [-0.45, 0.45]) tube([-L * 0.42, wd * r, h + 1.2], [-L * 0.24, wd * r, h + 3.2], 2.2, [205, 8, 58]);
      break;
    case 'amphib': { // 대형 상륙함: 평갑판에 헬기 다섯, 함미 도크 문
      const D = h + 2.4, deck = [[-L * 0.5, -wd], [L * 0.34, -wd], [L * 0.48, -wd * 0.4], [L * 0.48, wd * 0.4], [L * 0.34, wd], [-L * 0.5, wd]];
      prism(deck, h - 1, D, [210, 8, 50], [212, 7, 38]);
      poly([at(-L * 0.502, -wd * 0.6, 1), at(-L * 0.502, wd * 0.6, 1), at(-L * 0.502, wd * 0.6, h - 1.4), at(-L * 0.502, -wd * 0.6, h - 1.4)], col([212, 8, 24]));
      line([-L * 0.48, -wd * 0.88, D], [L * 0.33, -wd * 0.88, D], 0.7, col([0, 0, 88])); g.setLineDash([3, 3]); line([-L * 0.48, -wd * 0.25, D], [L * 0.44, -wd * 0.25, D], 0.7, col([46, 85, 60])); g.setLineDash([]);
      const spots = [-0.38, -0.2, -0.02, 0.17, 0.34];
      const isle = () => {
        const q = (f0, f1, a, b) => [[L * f0, wd * a], [L * f1, wd * a], [L * f1, wd * b], [L * f0, wd * b]];
        prism(q(-0.14, 0.18, 0.48, 0.96), D, D + 6.5, gray); taper(q(-0.02, 0.14, 0.5, 0.94), 0.86, D + 6.5, D + 11, gray);
        const rr = near > 0 ? wd * 0.93 : wd * 0.52; g.setLineDash([1.1, 0.9]); line([L * 0.0, rr, D + 9.2], [L * 0.13, rr, D + 9.2], 1.3, lf > 0.55 ? 'rgba(24,44,70,0.95)' : 'rgba(255,224,150,0.95)'); g.setLineDash([]);
        prism(q(-0.1, -0.05, 0.58, 0.86), D + 6.5, D + 12, [212, 8, 40]); line([L * 0.05, wd * 0.72, D + 11], [L * 0.05, wd * 0.72, D + 21], 1.1, col(dark, 14));
        const m = at(L * 0.05, wd * 0.72, D + 19), a = t * 3; g.strokeStyle = col([0, 0, 96]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(m[0] - Math.cos(a) * 4, m[1] - Math.sin(a) * 2); g.lineTo(m[0] + Math.cos(a) * 4, m[1] + Math.sin(a) * 2); g.stroke();
      };
      if (near < 0) isle();
      if (sh.hx + sh.hy < 0) spots.reverse();
      spots.forEach((f, i) => { disc(L * f, -wd * 0.35, D, 5.2, col([212, 7, 47])); const o = { x: sh.x + (sh.hx * L * f + sh.hy * wd * 0.35) * K, y: sh.y + (sh.hy * L * f - sh.hx * wd * 0.35) * K, z: D * K + bob, hx: sh.hx, hy: sh.hy, s: 0.46 * K }; if (i !== 2) drawHeli(g, o, lf, i === 4 ? t * 14 : i, proj, [i & 1 ? 84 : 210, 14, 40]); });
      if (near > 0) isle();
      ciws(L * 0.42, D);
      break;
    }
    case 'container': {
      for (let i = 0; i < 6; i++) {
        const f0 = -L * 0.25 + i * L * 0.105;
        for (const [s, c] of [[-near, i % 4], [near, (i + 2) % 4]]) {
          const tiers = 2 + ((i * 3 + (s > 0 ? 1 : 0)) % 3);
          const base = [[f0, s * wd * 0.04], [f0 + L * 0.094, s * wd * 0.04], [f0 + L * 0.094, s * wd * 0.84], [f0, s * wd * 0.84]];
          for (let n = 0; n < tiers; n++) {
            const hue = [8, 205, 42, 140, 275][(c + n * 2 + i) % 5];
            prism(base, h + n * 3, h + n * 3 + 2.8, [hue, 62, 42], [hue, 62, 58]);
          }
          if (rich) for (const u of [0.33, 0.66]) line([f0 + L * 0.094 * u, s * wd * 0.84, h], [f0 + L * 0.094 * u, s * wd * 0.84, h + tiers * 3 - 0.3], 0.5, 'rgba(0,0,0,0.28)');
        }
      }
      rect(-L * 0.45, -L * 0.3, wd * 0.76, h, h + 14, white);
      for (const z of [4, 7.5, 11]) windows(-L * 0.44, -L * 0.31, wd * 0.77, h + z, 1.2);
      rect(-L * 0.42, -L * 0.33, wd * 0.95, h + 14, h + 16.5, white);
      funnel(-L * 0.47, h, 17, [355, 60, 42]);
      mast(-L * 0.37, h + 16.5, h + 24); radar(-L * 0.37, h + 24, 4);
      mast(L * 0.39, h, h + 9);
      break;
    }
    case 'tanker':
      for (let i = 0; i < 5; i++) { const f = -L * 0.16 + i * L * 0.12; disc(f, 0, h + 1.6, 4.6, col([14, 42, 34])); disc(f, 0, h + 3, 4, col([14, 46, 50])); disc(f - 0.02, -0.02, h + 4.2, 1.6, col([14, 40, 70])); }
      for (const r of [-0.4, 0.4]) line([-L * 0.24, wd * r, h + 2.4], [L * 0.38, wd * r, h + 2.4], 1.3, col([0, 0, 76]));
      for (let i = 0; i < 4; i++) line([-L * 0.1 + i * L * 0.12, -wd * 0.4, h + 3], [-L * 0.1 + i * L * 0.12, wd * 0.4, h + 3], 1, col([0, 0, 66]));
      rect(-L * 0.45, -L * 0.28, wd * 0.76, h, h + 11, white);
      for (const z of [4, 8]) windows(-L * 0.44, -L * 0.29, wd * 0.77, h + z, 1.2);
      funnel(-L * 0.46, h, 14, [215, 60, 32]);
      mast(-L * 0.34, h + 11, h + 19); radar(-L * 0.34, h + 19, 3.5);
      mast(L * 0.38, h, h + 8);
      break;
    case 'cargo':
      rect(-L * 0.45, -L * 0.24, wd * 0.72, h, h + 9.5, white);
      windows(-L * 0.43, -L * 0.26, wd * 0.73, h + 6.8, 1.2);
      funnel(-L * 0.4, h + 9.5, 4, [30, 75, 50]);
      for (const [f, c] of [[-0.14, [30, 50, 48]], [0.1, [205, 45, 46]]]) {
        rect(L * f, L * (f + 0.2), wd * 0.68, h, h + 3.4, c);
        line([L * (f + 0.1), -wd * 0.68, h + 3.6], [L * (f + 0.1), wd * 0.68, h + 3.6], 0.8, col(c, -14));
      }
      for (const f of [0.075, 0.33]) { // 하역 크레인
        line([L * f, 0, h], [L * f, 0, h + 15], 1.8, col([42, 85, 50]));
        line([L * f, 0, h + 14], [L * (f - 0.17), 0, h + 10], 1.2, col([42, 85, 56]));
      }
      break;
    case 'ferry':
      rect(-L * 0.42, L * 0.24, wd * 0.84, h, h + 5.4, white);
      windows(-L * 0.4, L * 0.22, wd * 0.85, h + 2.8, 1.2);
      rect(-L * 0.32, L * 0.14, wd * 0.66, h + 5.4, h + 10, white);
      windows(-L * 0.3, L * 0.12, wd * 0.67, h + 7.8, 1.2);
      line([-L * 0.42, wd * 0.85 * near, h + 0.8], [L * 0.24, wd * 0.85 * near, h + 0.8], 1.2, col([205, 70, 40]));
      funnel(-L * 0.17, h + 10, 4.4, [4, 70, 46]);
      mast(L * 0.07, h + 10, h + 17);
      if (rich) for (const r of [-0.62, 0.62]) for (let i = 0; i < 3; i++) disc(-L * 0.2 + i * L * 0.11, wd * r, h + 10.6, 2, col([22, 90, 52])); // 구명정
      break;
    case 'fishing':
      rect(-L * 0.3, L * 0.02, wd * 0.64, h, h + 6, white);
      windows(-L * 0.27, 0, wd * 0.65, h + 4, 1.2);
      rect(-L * 0.33, L * 0.05, wd * 0.72, h + 6, h + 7.4, [4, 60, 44]);
      mast(L * 0.16, h, h + 15);
      line([L * 0.16, 0, h + 14], [-L * 0.46, 0, h + 5], 0.6, col(dark, 24));
      line([L * 0.16, 0, h + 14], [L * 0.46, 0, h + 1], 0.6, col(dark, 24));
      disc(-L * 0.4, 0, h + 1, 3.4, col([150, 30, 30]));
      break;
  }
}
