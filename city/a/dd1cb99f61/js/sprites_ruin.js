// 무너진 건물 그림. 건물과 같은 도형 함수(box·windows·선)로만 그리므로 2D 스프라이트와 3D 모델이 한 코드에서 나온다.
// 뒤쪽 벽은 들쭉날쭉하게 높이 남고, 앞쪽 벽은 낮게 허물어지고, 안에는 부서진 바닥판·철근·돌무더기가 쌓인다.
import { BUILDINGS } from './config.js';
import { mulberry32 } from './world.js';
import { CAP } from './cap3d.js';

export const RUIN_KINDS = 5;
// 벽 색 [색조, 채도, 밝기]: 주거 = 벽돌·미장, 상업 = 콘크리트, 산업 = 붉은 벽돌·철판, 시설 = 콘크리트
const WALL = [[[34, 7, 58], [210, 6, 56], [22, 14, 54]], [[16, 34, 42], [36, 18, 62], [24, 24, 52]], [[210, 6, 56], [205, 10, 48], [34, 8, 62]], [[12, 30, 38], [205, 8, 46], [28, 20, 44]]];
const FLAT = new Set(['park', 'plaza', 'playground', 'golf', 'lakepark', 'arboretum', 'cemetery', 'solar', 'rainwater', 'botanic']); // 원래 높은 건물이 없던 곳

const RUIN_COUNT = (r) => (r.w * r.h > 4 ? 2 : RUIN_KINDS); // 큰 잔해는 그림이 크므로 가짓수를 줄인다
export const ruinKey = (r) => `r${r.type || 'z' + r.zone}-${r.w}${r.h}-${r.level}-${r.lean}${r.burnt}-${r.seed % RUIN_COUNT(r)}`;


// 남은 벽의 높이(px)
function heightOf(r) {
  if (r.lean || FLAT.has(r.type)) return 0;
  const def = BUILDINGS[r.type];
  if (!def) return [0, 11, 24, 44][r.level] || 11;
  return Math.min(46, 16 + 5 * Math.min(def.w, def.h) + ((def.art && def.art.h) || 20) * 0.25);
}
export const ruinHeight = (r) => heightOf(r) * 1.25 + 14;

export function drawRuin(K, g, P, r) {
  const { box, windows } = K, rnd = mulberry32((r.seed % RUIN_COUNT(r)) * 7919 + r.level * 131 + r.zone * 17 + r.w * 977 + r.h * 53 + 3);
  const H = heightOf(r), W = r.w, D = r.h, pal = WALL[r.zone] || WALL[0], [hu, sa, li] = pal[(rnd() * pal.length) | 0];
  const char = r.burnt ? 1 : 0, wall = [hu, sa * (char ? 0.62 : 0.8), li - char * 13], soot = [22, 9, char ? 15 : 34], slab = [30, 5, char ? 33 : 46];
  const R = (a, b) => a + rnd() * (b - a);
  // 바닥에 번진 그을음과 흙 (3D 에서는 땅 셰이더가 칠한다)
  if (!CAP.on) {
    const [cx, cy] = P(W / 2, D / 2), [ex] = P(W + 0.06, -0.06 + 0), rx = ex - cx, q = g.createRadialGradient(0, 0, rx * 0.2, 0, 0, rx);
    const c = char ? '26,21,17' : '96,84,66';
    q.addColorStop(0, `rgba(${c},0.92)`); q.addColorStop(0.62, `rgba(${c},0.72)`); q.addColorStop(0.86, `rgba(${c},0.3)`); q.addColorStop(1, `rgba(${c},0)`);
    g.save(); g.translate(cx, cy); g.scale(1, 0.5); g.fillStyle = q; g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill(); g.restore();
  }
  const m = 0.09, items = []; // [깊이, 그리기]: 뒤(왼쪽 위)부터 앞으로
  const put = (x0, y0, x1, y1, z0, h, c, top = 8, f) => { if (x1 - x0 > 0.005 && y1 - y0 > 0.005 && h > 0.2) items.push([x0 + x1 + y0 + y1 + z0 * 0.01, () => { box(g, P, x0, y0, x1, y1, z0, h, c, top); if (f) f(); }]); };
  // 기초 바닥판
  box(g, P, m * 0.7, m * 0.7, W - m * 0.7, D - m * 0.7, 0, 1.1, slab, 5);
  if (H > 0) {
    // 벽 네 면을 토막으로 세운다. 모서리는 높고 가운데가 허물어진다. 앞쪽 두 면은 거의 무너졌다
    const step = 0.17, t = 0.055;
    const side = (len, back, at, lean) => {
      const n = Math.max(3, Math.round((len - 2 * m) / step)), s = (len - 2 * m) / n; let v = R(0.5, 1);
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n, near = back ? (lean ? 1 - u : u) : 0; // 뒤 모서리 쪽이 가장 높다
        v = v * 0.45 + R(0.1, 1) * 0.55;
        let h = back ? H * (0.34 + 0.66 * (1 - near) ** 0.8) * (0.62 + 0.5 * v) : H * 0.3 * (v - 0.28);
        if (!back && (k === 0 || k === n - 1)) h = H * R(0.25, 0.5);
        if (h < 1.6) continue;
        at(m + k * s, m + (k + 1) * s, h, k);
      }
    };
    const seg = (x0, y0, x1, y1, h, back) => {
      const burnt = Math.min(h * 0.45, 9), hole = h > 9 && x1 - x0 + (y1 - y0) > 0.12;
      put(x0, y0, x1, y1, 0, h - burnt, wall, 6, hole ? () => { const rows = Math.max(1, Math.round(h / 11)); windows(g, P, x0, y0, x1, y1, 1, h - burnt - 1, 1, rows, 'rgba(14,12,12,0.95)', 'rgba(9,8,8,0.95)', 0.62, 0.55); } : null);
      items.push([x0 + x1 + y0 + y1 + 0.005, () => box(g, P, x0, y0, x1, y1, h - burnt, burnt, [hu, sa * 0.35, (li - 14) * (char ? 0.52 : 0.85)], 4)]);
      if (back && h > 12 && rnd() < 0.55) rebar(x0 + (x1 - x0) * R(0.2, 0.8), y0 + (y1 - y0) * R(0.2, 0.8), h);
    };
    const rebar = (x, y, z) => { const a = R(3, 8), dx = R(-0.05, 0.05), dy = R(-0.05, 0.05); items.push([2 * (x + y) + 0.01, () => line(x, y, z - 1, x + dx, y + dy, z + a, 1)]); };
    side(W, 1, (a, b, h) => seg(a, m, b, m + t, h, 1), 0);
    side(D, 1, (a, b, h) => seg(m, a, m + t, b, h, 1), 0);
    side(W, 0, (a, b, h) => seg(a, D - m - t, b, D - m, h, 0), 0);
    side(D, 0, (a, b, h) => seg(W - m - t, a, W - m, b, h, 0), 0);
    // 뒤 모서리에 매달린 부서진 바닥판 (층마다 조금씩 짧다)
    for (let z = 11, k = 0; z < H * 0.8; z += 11, k++) {
      const e = Math.max(0.16, Math.min(W, D) * 0.55 - k * 0.1) * R(0.75, 1.1);
      const e2 = e * R(0.55, 0.9);
      items.push([m * 4 + e * 0.6 + k * 0.02, () => { box(g, P, m + t, m + t, m + t + e, m + t + e2, z, 1.3, [slab[0], slab[1], slab[2] + 5], 7); box(g, P, m + t, m + t + e2, m + t + e2, m + t + e, z, 1.3, [slab[0], slab[1], slab[2] + 5], 7); }]);
    }
    // 큰 건물: 홀로 남은 기둥들
    if (W * D > 1) for (let y = 0.7; y < D - 0.4; y += 0.75) for (let x = 0.7; x < W - 0.4; x += 0.75) if (rnd() < 0.62) { const h = H * R(0.2, 0.75), c = 0.045; put(x - c, y - c, x + c, y + c, 0, h, wall, 5); if (h > 10) rebar(x, y, h); }
  }
  function line(x0, y0, z0, x1, y1, z1, w) { const a = P(x0, y0, z0), b = P(x1, y1, z1); g.strokeStyle = char ? 'rgb(74,52,40)' : 'rgb(120,84,62)'; g.lineWidth = w; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
  // 돌무더기: 가운데가 높은 더미 + 흩어진 조각. 그림자·불빛 목록에는 넣지 않는다
  const n = Math.round((r.lean ? 9 : 15) * (W * D) ** 0.85), hMax = r.lean ? 4 : H ? 5 + H * 0.16 : 3;
  for (let k = 0; k < n; k++) {
    const x = R(0.14, W - 0.24), y = R(0.14, D - 0.24), s = R(0.035, 0.12), s2 = R(0.035, 0.12), c = 1 - Math.min(1, Math.hypot(x / W - 0.5, y / D - 0.5) * 1.9);
    const h = R(1, 2.4) + hMax * c * R(0.4, 1), q = rnd(), col = q < 0.42 ? [hu, sa * 0.6, li - char * 10 + R(-8, 6)] : q < 0.78 ? [slab[0], slab[1], slab[2] + R(-6, 12)] : soot;
    items.push([2 * (x + y) + s + s2 + 0.02, () => K.bits(() => box(g, P, x, y, x + s, y + s2, 1, h, col, 9))]);
  }
  // 쓰러진 들보
  for (let k = 0, q = Math.round((r.lean ? 1 : 2) * Math.sqrt(W * D)); k < q; k++) {
    const x = R(0.2, W - 0.5), y = R(0.2, D - 0.5), a = R(0, 1.57), L = R(0.22, 0.42), z = R(4, 6 + H * 0.3), up = rnd() < 0.5;
    items.push([2 * (x + y) + 0.35, () => line(x, y, up ? z : 2, x + Math.cos(a) * L, y + Math.sin(a) * L, up ? 2 : z, r.lean ? 1.4 : 2.1)]);
  }
  items.sort((a, b) => a[0] - b[0]);
  for (const it of items) it[1]();
  return { emit: [] };
}
